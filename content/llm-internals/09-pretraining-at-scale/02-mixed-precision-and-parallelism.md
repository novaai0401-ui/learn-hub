---
title: Mixed precision, parallelism, ZeRO and FSDP
description: fp32 vs fp16 vs bf16 with underflow and loss scaling shown in numpy, then data, tensor, pipeline and sequence parallelism and the per-GPU memory maths of ZeRO stages 1 to 3 and FSDP.
minutes: 20
objectives:
  - Explain fp16 vs bf16 ranges and why fp16 needs loss scaling
  - Compute per-GPU memory for DDP and ZeRO stages
  - Describe data, tensor, pipeline parallelism and the pipeline bubble
---

## Explain it like I'm 10

Training a giant model needs two tricks: storing numbers more compactly, and splitting the work across many chips.

**Smaller numbers.** A number can be stored with lots of detail (32 bits) or less (16 bits); smaller formats calculate much faster. bf16 keeps the same range of sizes as the 32-bit format but with fewer decimal places; fp16 is more detailed but cannot hold very tiny or very big numbers, so tiny gradients turn into zero unless you scale them up first. Fast maths runs in 16 bits, with a careful 32-bit master copy.

**Splitting the work.** Even then, training needs about 16 bytes per model number, far more than one chip holds. So:
- **Data parallel**: each chip has the whole model and practises on different pages.
- **ZeRO / FSDP**: chips share the storage so each holds only a slice.
- **Tensor parallel**: one big multiplication is split across chips.
- **Pipeline parallel**: different layers live on different chips, like stations on an assembly line, with some idle "bubble" time at the start and end.

Tiny example: a 7-billion-number model at 16 bytes each needs 112 GB; shared fully across 8 chips, that is 14 GB each.

Words to know:
- **fp32 / fp16 / bf16**: number formats of 32 or 16 bits.
- **Underflow**: a number too small to store, so it becomes zero.
- **Loss scaling**: multiplying the loss so small gradients stay above zero.
- **All-reduce**: chips averaging their results with each other.
- **Shard**: one slice of something split across chips.

## Number formats

| Format | Exponent bits | Mantissa bits | Max | Smallest normal | Notes |
|---|---|---|---|---|---|
| fp32 | 8 | 23 | 3.4e38 | 1.2e-38 | master weights, optimizer state |
| fp16 | 5 | 10 | 65504 | 6.1e-5 | small range: needs loss scaling |
| bf16 | 8 | 7 | 3.4e38 | 1.2e-38 | fp32's range, less precision: default for training |
| fp8 (E4M3 / E5M2) | 4 / 5 | 3 / 2 | 448 / 57344 | | H100+ training and inference with per-tensor scales |

**Mixed precision**: run matmuls in bf16 (tensor cores are 10x+ faster than fp32), keep an fp32 master copy of the
weights and the optimizer state, accumulate in fp32 inside the kernels. In fp16, small gradients underflow to zero,
so you multiply the loss by a scale (e.g. 2^16) before backward and divide gradients after, adjusting the scale
dynamically when infs appear (`torch.cuda.amp.GradScaler`). bf16 has fp32's exponent range and usually needs no
scaling.

```python run
import numpy as np
g = np.array([1e-3, 1e-5, 1e-7, 1e-8], dtype=np.float32)
print("fp16 grads        :", g.astype(np.float16))
scale = np.float32(2 ** 16)
print("scaled then fp16  :", (g * scale).astype(np.float16), "-> unscaled:", ((g * scale).astype(np.float16).astype(np.float32) / scale))
with np.errstate(over="ignore"):
    print("fp16 max:", float(np.finfo(np.float16).max), "| 70000 in fp16:", np.array([70000.0]).astype(np.float16))
w = np.float16(1.0); print("1 + 1e-4 in fp16:", w + np.float16(1e-4), "(update lost: why master weights are fp32)")
```

numpy has no bf16; in PyTorch, `torch.autocast("cuda", dtype=torch.bfloat16)` does the casting per op.

## Memory per parameter

Training with Adam in mixed precision needs about **16 bytes per parameter**: bf16 weights (2) + bf16 grads (2) +
fp32 master weights (4) + Adam m (4) + Adam v (4). A 70B model needs 1.1 TB before activations: it cannot fit on
one 80 GB GPU, which is why we shard.

## Parallelism

* **Data parallel (DDP)**: every GPU holds a full replica, processes different batches, gradients are averaged with
  all-reduce. Scales throughput, not model size.
* **ZeRO** (DeepSpeed) / **FSDP** (PyTorch): data parallel, but shard the redundant state across the N_d ranks.
  Stage 1 shards optimizer state, stage 2 also gradients, stage 3 also the parameters themselves (gathered
  layer by layer just in time for forward and backward). FSDP is ZeRO-3 in PyTorch (FSDP2: `fully_shard`).
* **Tensor parallel** (Megatron-LM): split individual matmuls across GPUs, e.g. column-split the MLP up
  projection and row-split the down projection so each block needs one all-reduce. Needs very fast links
  (NVLink), so it stays inside a node (TP = 8).
* **Pipeline parallel**: put different layers on different GPUs and stream micro-batches through. Idle "bubble"
  fraction is about `(p - 1) / (m + p - 1)` for p stages and m micro-batches (GPipe/1F1B).
* **Sequence / context parallel**: split the sequence dimension for long-context training (ring attention).
* **Expert parallel**: put MoE experts on different GPUs (module 10).

Large runs combine them (3D/4D parallelism): e.g. Llama 3 405B used TP 8 x PP 16 x CP x DP across 16k H100s.

```python
# PyTorch FSDP2 (static)
from torch.distributed.fsdp import fully_shard, MixedPrecisionPolicy
mp = MixedPrecisionPolicy(param_dtype=torch.bfloat16, reduce_dtype=torch.float32)
for block in model.layers:
    fully_shard(block, mp_policy=mp)
fully_shard(model, mp_policy=mp)
# DeepSpeed: {"zero_optimization": {"stage": 3}, "bf16": {"enabled": true}}
# launch: torchrun --nproc_per_node=8 train.py
```

## Exercise: per-GPU memory under ZeRO

For a 7B-parameter model on 8 GPUs (2 bytes weights, 2 bytes grads, 12 bytes fp32 master + Adam), print GB per GPU
(1 GB = 1e9 bytes, 1 dp) for DDP, ZeRO-1, ZeRO-2 and ZeRO-3.

```python exercise id=zero
N, gpus = 7e9, 8
# TODO
ddp = z1 = z2 = z3 = 0.0
print(round(ddp / 1e9, 1), round(z1 / 1e9, 1), round(z2 / 1e9, 1), round(z3 / 1e9, 1))
```

```text expect id=zero
112.0 38.5 26.2 14.0
```

```python solution id=zero
N, gpus = 7e9, 8
w, g, o = 2 * N, 2 * N, 12 * N
ddp = w + g + o
z1 = w + g + o / gpus
z2 = w + g / gpus + o / gpus
z3 = (w + g + o) / gpus
print(round(ddp / 1e9, 1), round(z1 / 1e9, 1), round(z2 / 1e9, 1), round(z3 / 1e9, 1))
```

## Exercise: pipeline bubble

Print the bubble fraction `(p - 1) / (m + p - 1)` (3 dp) for p = 8 stages with m = 8, 32 and 128 micro-batches.

```python exercise id=bubble
p = 8
for m in (8, 32, 128):
    print(m, 0.0)  # TODO
```

```text expect id=bubble
8 0.467
32 0.179
128 0.052
```

```python solution id=bubble
p = 8
for m in (8, 32, 128):
    print(m, round((p - 1) / (m + p - 1), 3))
```

## Interview check

**Q: bf16 vs fp16 for training?**
> Both use 16 bits; bf16 keeps fp32's 8-bit exponent (same range, less precision), fp16 has more mantissa but max 65504 and underflows small gradients. bf16 trains without loss scaling, so it is the default on A100/H100.

**Q: Why keep fp32 master weights?**
> Updates (lr x grad) are often smaller than bf16's precision relative to the weight, so adding them in low precision rounds them away. Accumulating in fp32 preserves small updates.

**Q: Explain ZeRO stages.**
> Data parallelism replicates weights, grads and optimizer state. ZeRO-1 shards optimizer state across ranks, ZeRO-2 also gradients (reduce-scatter instead of all-reduce), ZeRO-3 also parameters, all-gathering each layer when needed. Memory per GPU drops roughly N-fold at the cost of more communication.

**Q: Tensor vs pipeline parallelism?**
> Tensor parallelism splits each layer's matrices across GPUs and needs an all-reduce per block, so it requires NVLink-class bandwidth and stays within a node. Pipeline parallelism splits layers into stages across nodes, communicates only activations at stage boundaries, but has a bubble that micro-batching reduces.

**Q: How much memory to train a 70B model with Adam, and how would you fit it?**
> About 16 bytes per parameter, roughly 1.1 TB plus activations. Shard with ZeRO-3/FSDP over many GPUs, add tensor parallelism within nodes and pipeline parallelism across them, use activation checkpointing to trade compute for activation memory.
