---
title: GPU memory estimation
description: Calculate training memory from first principles, weights, gradients, Adam states, activations with and without checkpointing, for full fine-tuning, LoRA and QLoRA, plus inference memory with the KV cache.
minutes: 18
objectives:
  - Compute bytes per parameter for each training setup
  - Estimate activation memory and the effect of gradient checkpointing
  - Estimate inference memory including the KV cache
---

## Explain it like I'm 10

Before training, you want to know if it will even fit on your graphics card. GPU memory holds the model's numbers, their gradients, the optimizer's notes, and the in-between results from each step. Adding them up tells you whether you need a bigger GPU, more GPUs, or a cheaper method like LoRA.

Think of packing a suitcase for a trip. Clothes (the weights), a copy of your packing list with corrections (the gradients), notes on what you wore and how often (the optimizer state), and souvenirs you pick up along the way (activations). For a big trip the notes alone can outweigh the clothes.

Tiny example: full training with the usual setup costs about 16 bytes per number. A 7 billion number model needs about 7 times 16, which is 112 GB, more than one 80 GB GPU. With LoRA the frozen base needs only 2 bytes per number, about 14 GB.

Words to know:
- **GPU memory (VRAM)**: the fast memory on the graphics card.
- **Mixed precision**: computing in 16-bit while keeping a 32-bit master copy.
- **Activations**: in-between results saved for the backward pass.
- **Gradient checkpointing**: storing fewer activations and recomputing them, about 30% more compute.
- **ZeRO / FSDP**: methods that split weights, gradients and optimizer state across GPUs.
- **Sharding**: splitting something into pieces held by different GPUs.
- **KV cache**: stored keys and values of past tokens used when generating text.

## The four buckets

```
training memory ≈ weights + gradients + optimizer states + activations  (+ CUDA context, fragmentation, buffers)
```

**Mixed-precision full fine-tuning with AdamW** (the classic ZeRO-paper accounting), per parameter:

| Item | Bytes |
|---|---|
| bf16 weights (used in forward/backward) | 2 |
| bf16 gradients | 2 |
| fp32 master weights | 4 |
| Adam first moment m (fp32) | 4 |
| Adam second moment v (fp32) | 4 |
| **Total** | **16** |

So a 7B model needs about 112 GB before activations: it does not fit on one 80 GB GPU without sharding (ZeRO/FSDP),
8-bit optimizers (m and v at 1 byte each: 16 → 10 bytes) or offloading. Some setups keep pure bf16 weights and
optimizer states (8 bytes per parameter) at some cost in stability.

**LoRA**: the frozen base needs only its weights (2 bytes in bf16); the adapter's parameters (often 0.1 to 1 % of the
model) carry the 16 bytes. **QLoRA**: base at about 0.52 bytes per parameter (NF4 + double-quantized constants).

## Activations

For each layer the backward pass needs intermediate tensors from the forward pass. Korthikanti et al. (2022) give, for a
standard transformer layer without recomputation and in 16-bit:

```
activation bytes per layer ≈ s · b · h · (34 + 5 · a · s / h)
s = sequence length, b = micro-batch size, h = hidden size, a = attention heads
```

The `5·a·s/h` term is the attention score matrices (quadratic in s). **FlashAttention** never materialises them, which
removes most of that term. **Gradient checkpointing** stores only each layer's input (`2·s·b·h` bytes per layer) and
recomputes the rest during backward, at the cost of roughly one extra forward pass (about 30 % more compute).
Add the logits: `s · b · vocab` values (in fp32 for the loss, 4 bytes each), which is large for 128k–150k vocabularies.

```python run
GB = 1e9

def act_per_layer(s, b, h, a, flash=False):
    attn = 0 if flash else 5 * a * s / h
    return s * b * h * (34 + attn)

def training_memory(n_params, layers, h, a, vocab, s, b, method="full", lora_frac=0.005,
                    checkpointing=False, flash=True):
    if method == "full":
        static = 16 * n_params
    elif method == "lora":
        static = 2 * n_params + 16 * lora_frac * n_params
    elif method == "qlora":
        static = 0.516 * n_params + 16 * lora_frac * n_params
    acts = layers * (2 * s * b * h if checkpointing else act_per_layer(s, b, h, a, flash))
    logits = 4 * s * b * vocab
    return static / GB, (acts + logits) / GB

# Llama-3-8B-like: 8.0e9 params, 32 layers, h=4096, 32 heads, vocab 128256; seq 2048, micro-batch 4
cfg = dict(n_params=8.0e9, layers=32, h=4096, a=32, vocab=128256, s=2048, b=4)
for method in ["full", "lora", "qlora"]:
    for ckpt in [False, True]:
        st, ac = training_memory(**cfg, method=method, checkpointing=ckpt)
        print(f"{method:5s} checkpointing={str(ckpt):5s}  static {st:6.1f} GB  activations+logits {ac:6.1f} GB  total {st + ac:6.1f} GB")
```

Takeaways: for full fine-tuning the 16 bytes per parameter dominate; for LoRA and QLoRA **activations dominate**, so
gradient checkpointing, smaller micro-batches (with accumulation), shorter sequences and chunked loss computation
(Liger kernels, TRL's chunked NLL) are the knobs. These are estimates: real usage adds CUDA context (about 0.5 to 1 GB),
allocator fragmentation and temporary buffers, so leave 10 to 20 % headroom.

## Sharding across GPUs: ZeRO stages and FSDP

When the 16 bytes per parameter do not fit on one GPU, plain data parallelism (DDP) does not help: every GPU holds a
**full replica** of weights, gradients and optimizer state. ZeRO (Rajbhandari et al., 2020, DeepSpeed) removes that
redundancy in three stages, splitting state across the `N` data-parallel GPUs (Ψ = number of parameters; 2 + 2 + 12
bytes for bf16 weights, bf16 grads and fp32 master + Adam m, v):

| Stage | What is sharded | Static bytes per GPU | Extra communication vs DDP |
|---|---|---|---|
| DDP | nothing | `16 Ψ` | all-reduce of grads |
| **ZeRO-1** | optimizer state (fp32 master, m, v) | `2Ψ + 2Ψ + 12Ψ / N` | none (reduce-scatter + all-gather replaces all-reduce) |
| **ZeRO-2** | + gradients | `2Ψ + 14Ψ / N` | none |
| **ZeRO-3** | + parameters | `16Ψ / N` | about 1.5x: parameters are all-gathered layer by layer in forward and backward, then freed |

PyTorch **FSDP** is the native equivalent: `FULL_SHARD` ≈ ZeRO-3, `SHARD_GRAD_OP` ≈ ZeRO-2, `NO_SHARD` ≈ DDP, and
`HYBRID_SHARD` shards inside a node and replicates across nodes (cheap intra-node NVLink traffic, less inter-node
traffic). FSDP2 (`fully_shard`) shards each parameter as a DTensor and is what recent accelerate/TRL versions use. Both
add **CPU offload** (ZeRO-Offload / ZeRO-Infinity, FSDP `cpu_offload`) when even sharded state does not fit, at a large
speed cost. Activations are *not* sharded by ZeRO; checkpointing, sequence/context parallelism (for example Ulysses) or
tensor parallelism handle those.

```yaml
# accelerate config for FSDP (accelerate launch --config_file fsdp.yaml train.py)
distributed_type: FSDP
fsdp_config:
  fsdp_version: 2
  fsdp_reshard_after_forward: true        # FULL_SHARD behaviour (ZeRO-3-like); false ~ ZeRO-2
  fsdp_auto_wrap_policy: TRANSFORMER_BASED_WRAP
  fsdp_state_dict_type: SHARDED_STATE_DICT
  fsdp_cpu_ram_efficient_loading: true
mixed_precision: bf16
num_processes: 8
```

The DeepSpeed equivalent is a JSON file passed as `deepspeed="ds_z3.json"` in the TRL/transformers config:

```json
{"zero_optimization": {"stage": 3, "overlap_comm": true, "stage3_gather_16bit_weights_on_model_save": true,
                       "offload_optimizer": {"device": "none"}},
 "bf16": {"enabled": true}, "train_micro_batch_size_per_gpu": "auto", "gradient_accumulation_steps": "auto"}
```

```python run
GB = 1e9
def per_gpu_static(n_params, n_gpus, stage):
    P = n_params
    return {"ddp": 16 * P, "zero1": 4 * P + 12 * P / n_gpus,
            "zero2": 2 * P + 14 * P / n_gpus, "zero3": 16 * P / n_gpus}[stage] / GB

# The ZeRO paper's own example: 7.5B parameters on 64 GPUs -> 120, 31.4, 16.6, 1.9 GB
for stage in ["ddp", "zero1", "zero2", "zero3"]:
    print(f"7.5B on 64 GPUs  {stage:5s} {per_gpu_static(7.5e9, 64, stage):7.2f} GB")
# A realistic question: full fine-tuning of a 70B model on 80 GB GPUs
for n_gpus in [8, 16, 32]:
    gb = per_gpu_static(70e9, n_gpus, "zero3")
    print(f"70B, ZeRO-3 on {n_gpus:2d} GPUs: {gb:6.2f} GB static per GPU, fits in 80 GB before activations: {gb < 80}")
```

The last lines are the interview point. Full fine-tuning of a 70B model needs `16 × 70e9 = 1.12 TB` of state. Even
fully sharded over one 8 × 80 GB node that is 140 GB per GPU, so it does not fit. Two nodes (16 GPUs) bring it to
70 GB, which leaves almost nothing for activations. You need four nodes, or CPU/NVMe offload, or 8-bit optimizer
state. LoRA or QLoRA does the same job on one node, which is why most teams use them.

## Exercise: which ZeRO stage?

Using `per_gpu_static` from above (copy it), print for a 13B model on 8 GPUs the static GB per GPU for each stage
(2 decimals) and then the **lowest** stage (in the order ddp, zero1, zero2, zero3) whose static memory leaves at least
20 GB free on an 80 GB GPU.

```python exercise id=zero
GB = 1e9
def per_gpu_static(n_params, n_gpus, stage):
    # TODO
    return 0.0

stages = ["ddp", "zero1", "zero2", "zero3"]
print([round(per_gpu_static(13e9, 8, s), 2) for s in stages])
print("?")
```

```text expect id=zero
[208.0, 71.5, 48.75, 26.0]
zero2
```

```python solution id=zero
GB = 1e9
def per_gpu_static(n_params, n_gpus, stage):
    P = n_params
    return {"ddp": 16 * P, "zero1": 4 * P + 12 * P / n_gpus,
            "zero2": 2 * P + 14 * P / n_gpus, "zero3": 16 * P / n_gpus}[stage] / GB

stages = ["ddp", "zero1", "zero2", "zero3"]
print([round(per_gpu_static(13e9, 8, s), 2) for s in stages])
print(next(s for s in stages if 80 - per_gpu_static(13e9, 8, s) >= 20))
```

By hand: ZeRO-1 is `4·13 + 12·13/8 = 52 + 19.5 = 71.5` GB (only 8.5 GB free); ZeRO-2 is `26 + 182/8 = 48.75` GB (31.25 GB
free), so ZeRO-2 is the first that leaves room for activations; ZeRO-3 would also fit at 26 GB but pays extra
parameter all-gathers.

## Inference memory and the KV cache

```
weights:  n_params · bytes_per_param
KV cache: 2 (K and V) · layers · kv_heads · head_dim · seq_len · batch · bytes
```

Grouped-query attention (8 KV heads instead of 32) cuts the KV cache by 4x. Serving many concurrent long requests is often
KV-cache bound, not weight bound; vLLM's PagedAttention manages this cache in blocks.

## Exercise: full fine-tuning memory

Print the static memory in GB (1e9 bytes) for full mixed-precision AdamW fine-tuning (16 B/param), the same with an 8-bit
Adam (10 B/param), and LoRA on a bf16 base with 0.5 % trainable parameters (2 B/param + 16 B per trainable param), for a
13e9-parameter model, each rounded to 1 decimal.

```python exercise id=mem-full
n = 13e9
# TODO
print(0.0, 0.0, 0.0)
```

```text expect id=mem-full
208.0 130.0 27.0
```

```python solution id=mem-full
n = 13e9
full = 16 * n / 1e9
adam8 = 10 * n / 1e9
lora = (2 * n + 16 * 0.005 * n) / 1e9
print(round(full, 1), round(adam8, 1), round(lora, 1))
```

## Exercise: KV cache

Llama-3-8B-like: 32 layers, 8 KV heads, head_dim 128, bf16. Print the KV cache in GB (1e9 bytes, 2 decimals) for one
8,192-token sequence, and for 32 concurrent sequences of 4,096 tokens.

```python exercise id=kv
layers, kv_heads, head_dim, bytes_ = 32, 8, 128, 2
# TODO
print(0.0, 0.0)
```

```text expect id=kv
1.07 17.18
```

```python solution id=kv
layers, kv_heads, head_dim, bytes_ = 32, 8, 128, 2

def kv_gb(seq, batch):
    return 2 * layers * kv_heads * head_dim * seq * batch * bytes_ / 1e9

print(round(kv_gb(8192, 1), 2), round(kv_gb(4096, 32), 2))
```

By hand: per token `2 · 32 · 8 · 128 · 2 = 131,072` bytes (128 KiB); 8,192 tokens is about 1.07 GB.

## Interview check

**Q: How much GPU memory to fully fine-tune a 7B model with AdamW?**
> About 16 bytes per parameter in mixed precision (2 bf16 weights, 2 grads, 4 fp32 master, 8 Adam moments), so about 112 GB plus activations. Needs ZeRO-3/FSDP across GPUs, 8-bit optimizers, or offloading; or use LoRA/QLoRA.

**Q: Why does gradient checkpointing save memory and what does it cost?**
> It keeps only layer inputs (or a subset of checkpoints) and recomputes intermediate activations during backward, cutting activation memory from O(layers × per-layer activations) to O(layers × s·b·h) plus one layer's worth. It costs about one extra forward pass, roughly 20 to 30 % more compute.

**Q: With QLoRA on an 8B model, what dominates memory?**
> Activations and logits (and the KV of long sequences), not the 4 to 5 GB of quantized weights. Sequence length and micro-batch size are the levers, along with checkpointing and chunked cross-entropy over large vocabularies.

**Q: Estimate the KV cache for a 70B model with 80 layers, 8 KV heads of dim 128, 32k context, bf16.**
> 2 × 80 × 8 × 128 × 2 bytes = 327,680 bytes per token; × 32,768 tokens ≈ 10.7 GB per sequence. That is why long-context serving needs GQA, paged KV management and sometimes KV quantization.

**Q: Why are logits a memory problem in fine-tuning?**
> They are s × b × vocab values, often in fp32 for the softmax: with a 150k vocabulary, 4k tokens and batch 8, that is about 20 GB. Chunked or fused cross-entropy kernels (Liger, Unsloth) avoid materialising the full logits tensor.
