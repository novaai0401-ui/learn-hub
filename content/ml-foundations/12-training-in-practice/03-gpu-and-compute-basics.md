---
title: GPU and compute basics
description: Why GPUs win for deep learning, FLOPs and memory arithmetic for training, precision formats (fp32, fp16, bf16, fp8), mixed precision, memory budgets, and data vs model parallelism.
minutes: 17
objectives:
  - Estimate FLOPs and memory for training a model
  - Explain mixed precision and the trade-offs of fp16, bf16 and int8
  - Describe data, tensor and pipeline parallelism and when each is needed
---

## Explain it like I'm 10

Training big models takes enormous arithmetic and memory. This lesson covers why GPUs are used, how to estimate cost, and how to spread work over many chips.

Story: a CPU is a few brilliant chefs; a GPU is a stadium of cooks who can each only chop. For "chop a million carrots", the stadium wins. Training is mostly that kind of chopping: huge multiplications of number tables.

Memory is the other limit. Training stores the model plus its gradients and the optimizer's notes, about 16 bytes per parameter, so a 7-billion-parameter model needs about 112 gigabytes, more than one big GPU holds.

Storing numbers with fewer digits saves space, like 3.14 instead of 3.14159. **bf16** keeps the range of big and small numbers but less precision, usually fine for training.

When one GPU is not enough: give each GPU a copy and a share of the data (**data parallel**), share out the memory-hungry parts (**FSDP / ZeRO**), split each multiplication (**tensor parallel**), or give GPUs different layers like an assembly line (**pipeline parallel**).

Tiny example: 6.7 billion parameters times 16 bytes is 107.2 gigabytes: at least 5 GPUs of 24 gigabytes.

Words to know:

- **FLOP**: one add or multiply; training costs about 6 x parameters x tokens.
- **Memory-bound**: limited by moving data, not arithmetic.
- **Mixed precision / loss scaling**: 16-bit maths, with gradients scaled so fp16 keeps them.
- **All-reduce**: GPUs combining gradients.
- **MFU**: share of peak speed actually used.

## Why GPUs

Training is dominated by large matrix multiplies, which are embarrassingly parallel. A CPU has tens of
powerful cores; a GPU has thousands of simple ones plus **tensor cores** that do small matrix multiplies
in one instruction, and very high memory bandwidth (HBM, terabytes per second). An H100 does on the order
of 1,000 TFLOP/s of dense bf16 matrix math versus a few TFLOP/s for a CPU. Libraries: CUDA, cuBLAS,
cuDNN, NCCL for multi-GPU communication. PyTorch hides most of it behind `.to("cuda")`.

**Compute-bound vs memory-bound**: a big matmul reuses each loaded number many times (high arithmetic
intensity) and saturates the compute units. Element-wise ops (activations, norms) load and store each
number once and are limited by memory bandwidth, which is why **kernel fusion** (`torch.compile`,
FlashAttention) matters.

## FLOPs arithmetic

A matmul `(m x k) @ (k x n)` costs `2mkn` FLOPs (a multiply and an add). For a dense network with N
parameters processing D tokens or examples, training costs about **6·N·D** FLOPs: 2ND forward and about
4ND backward (gradients for both activations and weights).

```python run
def matmul_flops(m, k, n): return 2 * m * k * n
print("1024x1024 @ 1024x1024:", f"{matmul_flops(1024, 1024, 1024):.2e}", "FLOPs")

N, D = 125e6, 300e9                       # a GPT-2-small-sized model on 300B tokens
flops = 6 * N * D
for name, peak in [("1 GPU at 300 TFLOP/s", 300e12), ("8 GPUs", 8 * 300e12)]:
    hours = flops / (peak * 0.4) / 3600   # assume 40% model FLOPs utilization (MFU)
    print(f"{name}: {flops:.2e} FLOPs -> about {hours:,.0f} hours at 40% MFU")
```

## Memory arithmetic

Training memory for N parameters with Adam in mixed precision, per parameter:

| Item | Bytes |
|---|---|
| bf16/fp16 weights | 2 |
| bf16/fp16 gradients | 2 |
| fp32 master weights | 4 |
| Adam m and v (fp32) | 8 |
| **total (before activations)** | **16** |

Plus **activations**, which scale with batch size × sequence length × width × layers and often dominate.
Inference needs only the weights (2 bytes per parameter in bf16, 1 in int8, 0.5 in 4-bit) plus caches.

```python run
def train_mem_gb(n_params, bytes_per_param=16): return n_params * bytes_per_param / 1e9
def infer_mem_gb(n_params, bits): return n_params * bits / 8 / 1e9
for n in [125e6, 7e9, 70e9]:
    print(f"{n/1e9:>6.3f}B params: train states {train_mem_gb(n):7.1f} GB   "
          f"inference bf16 {infer_mem_gb(n, 16):6.1f} GB  int8 {infer_mem_gb(n, 8):6.1f} GB  4-bit {infer_mem_gb(n, 4):5.1f} GB")
```

A 7B model needs about 112 GB just for training state: more than one 80 GB GPU, hence sharding
(ZeRO/FSDP) or parameter-efficient fine-tuning (LoRA, covered in the fine-tuning track).

## Precision

| Format | Bits (exp/mantissa) | Range | Use |
|---|---|---|---|
| fp32 | 8/23 | huge | master weights, reductions |
| fp16 | 5/10 | max 65504, small values underflow | needs **loss scaling** |
| **bf16** | 8/7 | same range as fp32, less precision | default for training on modern GPUs, no loss scaling |
| fp8 (E4M3/E5M2) | 4/3, 5/2 | E4M3 max ±448; E5M2 max ±57344 (about fp16 range) | newest GPUs, with per-tensor scaling |
| int8 / int4 | | | inference quantization |

```python run
import numpy as np
print("fp16 max:", np.finfo(np.float16).max, " smallest normal:", np.finfo(np.float16).tiny)
with np.errstate(over="ignore"):
    print("fp16 overflow: 70000 ->", np.float16(70000.0))
print("fp16 underflow: 1e-8 ->", np.float16(1e-8))
print("fp16 precision: 2048 + 1 =", np.float16(2048) + np.float16(1))
g = np.float32(3e-8)                     # a small gradient
print("gradient 3e-8 stored in fp16:", f"{float(np.float16(g)):.3e}", "(a subnormal: off by 2x)")
print("scaled by 1024, stored in fp16, unscaled:", f"{float(np.float16(g * 1024)) / 1024:.3e}")
```

Mixed precision (static):

```python
import torch
scaler = torch.amp.GradScaler("cuda")                          # only needed for fp16
for xb, yb in loader:
    with torch.autocast(device_type="cuda", dtype=torch.bfloat16):   # matmuls in bf16, sensitive ops in fp32
        loss = loss_fn(model(xb), yb)
    opt.zero_grad(); loss.backward(); opt.step()               # with fp16: scaler.scale(loss).backward(); scaler.step(opt); scaler.update()
model = torch.compile(model)                                   # fuse kernels, often 1.3-2x faster
```

## Parallelism

* **Data parallel (DDP)**: each GPU has a full model copy and a slice of the batch; gradients are averaged with all-reduce every step. The default when the model fits on one GPU.
* **FSDP / ZeRO**: data parallel but shards parameters, gradients and optimizer state across GPUs, gathering them layer by layer when needed. Trains models bigger than one GPU's memory.
* **Tensor parallel**: split individual matmuls across GPUs (needs fast NVLink inside a node).
* **Pipeline parallel**: different layers on different GPUs, micro-batches flow through like an assembly line.
* Large LLM training combines all of them ("3D parallelism").

The details an interviewer pushes on:

* **All-reduce cost.** Ring all-reduce sends about `2 · (N-1)/N · P` bytes per GPU per step for P bytes
  of gradients. That is nearly constant in the number of GPUs N, so DDP scales well until the network
  is the bottleneck. DDP hides it by bucketing gradients and all-reducing them **during** the backward
  pass.
* **ZeRO stages** (DeepSpeed; FSDP is PyTorch's version). The 16 bytes/param are 2 (bf16 weights) +
  2 (grads) + 12 (fp32 master weights and two Adam moments). Stage 1 shards the optimizer state, the
  12 bytes, across N GPUs. Stage 2 also shards gradients. Stage 3 (= FSDP `FULL_SHARD`) also shards the
  weights, all-gathering each layer just before it is used. Per-GPU memory goes from 16P to about
  16P/N, at the price of roughly 1.5x the communication of DDP for stage 3.
* **Pipeline bubble.** With p pipeline stages and m micro-batches, GPUs sit idle for about
  `(p - 1)/(m + p - 1)` of the time in the GPipe/1F1B schedule. 4 stages and 4 micro-batches waste 43%;
  32 micro-batches waste 9%. So you use many micro-batches, or interleaved schedules.
* **Tensor parallel** splits each matmul (Megatron: column-split the first MLP matmul, row-split the
  second, one all-reduce per block). It communicates every layer, so it stays inside a node on
  NVLink, while pipeline and data parallelism go across nodes.

```python
# Static: DDP, launched with  torchrun --nproc_per_node=8 train.py
import torch.distributed as dist
from torch.nn.parallel import DistributedDataParallel as DDP
dist.init_process_group("nccl")
model = DDP(model.to(local_rank), device_ids=[local_rank])
sampler = torch.utils.data.distributed.DistributedSampler(ds)   # each rank gets a different shard
# call sampler.set_epoch(epoch) every epoch so shuffling differs across epochs
```

## Exercise: training memory budget

Print the GB of training state (16 bytes per parameter) for a 6.7B-parameter model, and how many 24 GB
GPUs are needed at minimum to shard just that state with FSDP (ceil), on one line.

```python exercise id=membudget
import math
n = 6.7e9
# TODO
print(0.0, 0)
```

```text expect id=membudget
107.2 5
```
```python solution id=membudget
import math
n = 6.7e9
gb = n * 16 / 1e9
print(round(gb, 1), math.ceil(gb / 24))
```

## Exercise: FLOPs of a forward pass

An MLP layer `(batch 64, 1024) @ (1024, 4096)` then `(64, 4096) @ (4096, 1024)`. Print the forward FLOPs and
the approximate training FLOPs for one step (3x forward), in scientific notation with 3 significant digits.

```python exercise id=flops
# TODO
fwd = 0
print(f"{fwd:.3g} {3 * fwd:.3g}")
```

```text expect id=flops
1.07e+09 3.22e+09
```
```python solution id=flops
fwd = 2 * 64 * 1024 * 4096 + 2 * 64 * 4096 * 1024
print(f"{fwd:.3g} {3 * fwd:.3g}")
```

## Interview check

**Q: Why are GPUs so much faster than CPUs for deep learning?**
> Deep learning is dominated by dense matrix multiplies, which parallelize across thousands of GPU cores and specialized tensor cores, fed by very high-bandwidth memory. CPUs optimize for low-latency serial work with few cores.

**Q: How much memory does training a 7B model with Adam need?**
> About 16 bytes per parameter for bf16 weights and gradients, fp32 master weights and two fp32 Adam moments: roughly 112 GB, plus activations. Hence FSDP/ZeRO sharding across GPUs, activation checkpointing, or LoRA-style fine-tuning that trains a tiny fraction of parameters.

**Q: fp16 vs bf16?**
> Both are 16-bit. fp16 has more mantissa bits but a narrow exponent range, so gradients underflow and need dynamic loss scaling. bf16 keeps fp32's exponent range with less precision, so it trains without loss scaling and is the default on A100/H100-class hardware.

**Q: Data parallel vs model parallel?**
> Data parallel replicates the model and splits the batch, synchronizing gradients with all-reduce; it needs the model to fit on one device (or FSDP sharding). Model parallelism splits the model itself, within layers (tensor parallel) or across layers (pipeline parallel), when it does not fit.

**Q: What is MFU and why is it rarely above 50%?**
> Model FLOPs utilization: achieved useful FLOP/s divided by hardware peak. It is lost to memory-bound ops, communication between GPUs, pipeline bubbles, data loading stalls and kernel launch overhead. 40 to 60% is good for large-scale training.
