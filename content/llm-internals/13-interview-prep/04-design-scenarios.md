---
title: Design and debugging scenarios
description: Two system-design questions (serve a 70B model at a target load, plan a small pretraining run) and two debugging scenarios (loss spikes, slow inference), with capacity maths you can run.
minutes: 25
objectives:
  - Structure an LLM serving design from requirements to GPU count
  - Plan a compute-optimal training run with a FLOP and GPU-hour budget
  - Debug training instabilities and inference latency systematically
---

## Explain it like I'm 10

Senior interviews often give an open problem instead of a fact question: "Design a service that runs a big chat model for lots of users" or "Plan a training run with this many chips" or "Training suddenly broke, what do you do?" This lesson walks through four, with the maths behind each answer.

It is like planning a school trip. Start from what is needed (how many students, how far), work out how many buses, then plan for problems like a breakdown. A good answer is organised, uses numbers, and explains choices.

The four scenarios:
- **Serving a big model**: work out how many tokens per second are needed, how much memory the weights and caches take, and how many machines that means.
- **Planning a training run**: turn chips and days into a compute budget, then pick model size and data amount.
- **Loss spikes**: check the logs, roll back, find the cause, prevent it next time.
- **Slow inference**: compare the speed you get with the speed memory allows, then find the missing trick, such as no KV cache.

Tiny example: 200 requests per second, each producing 300 tokens, means 60,000 output tokens per second to serve.

Words to know:
- **System design**: planning how parts of a large service fit together.
- **Throughput**: how much work is done per second.
- **MFU**: the fraction of a chip's top speed that training actually uses.
- **Loss spike**: a sudden jump in training error.
- **Capacity planning**: working out how many machines are needed.

## Scenario 1: serve a 70B chat model

> "Design inference for a 70B model: 200 requests per second peak, 1,500 input and 300 output tokens on average,
> p95 TTFT under 1 s, at least 30 tokens/s per user."

A strong answer walks through:

1. **Requirements**: tokens/s needed = 200 x 300 = 60k output tokens/s plus 300k prompt tokens/s of prefill.
2. **Model footprint**: bf16 140 GB, FP8 70 GB, AWQ int4 ~38 GB. Pick FP8 on H100s for quality and speed.
3. **KV budget**: 320 KiB per token in bf16 (160 in FP8). Concurrency = 200 rps x (TTFT + 300 tokens / 30 tok/s)
   = about 2,200 active sequences x 1,800 tokens.
4. **Per-replica throughput**: a TP=4 or TP=8 replica sustains some thousands of output tokens/s at the target
   TPOT; measure it with a benchmark, then replicas = demand / per-replica throughput with headroom.
5. **Engine**: vLLM or SGLang with continuous batching, PagedAttention, prefix caching (shared system prompt),
   chunked prefill; consider disaggregated prefill and decode pools at this scale; speculative decoding for
   latency at low load.
6. **Operations**: autoscale on queue depth and KV usage, not CPU; route by prefix for cache hits; rate limits
   per tenant; track TTFT/TPOT p50/p95, tokens/s, KV utilisation, preemptions; canary new quantizations against a
   quality eval.

```python run
import math
rps, tin, tout = 200, 1500, 300
kv_per_tok = 2 * 80 * 8 * 128 * 1                 # FP8 KV cache: bytes per token
ttft, tps_user = 1.0, 30
active = rps * (ttft + tout / tps_user)           # Little's law: arrival rate x time in system
tokens_resident = active * (tin + tout)
kv_total_gib = tokens_resident * kv_per_tok / 1024 ** 3
weights_gb = 70                                   # FP8
print("active sequences:", round(active), "| KV needed:", round(kv_total_gib, 1), "GiB")
per_node_kv = 8 * 80 - weights_gb - 8 * 8         # 8 x 80 GB GPUs, minus weights, minus ~8 GB/GPU activations and overhead
print("KV room per 8-GPU node:", per_node_kv, "GB -> nodes for KV:", math.ceil(kv_total_gib * 1.074 / per_node_kv))
```

The KV cache, not the weights, sets the node count. Then check output throughput per node in a benchmark and take
the larger requirement.

## Scenario 2: plan a pretraining run

> "You have 512 H100s for 30 days. What size model, how many tokens?"

Compute: 512 x 989e12 FLOP/s x 40% MFU x 30 days. Chinchilla-optimal N = sqrt(C / 120); but if the model will be
served widely, choose a smaller N and more tokens (data permitting). Then: data (15T tokens deduplicated is the
frontier scale; do you have enough unique tokens?), tokenizer, parallelism plan (FSDP within DP, TP 8 in-node),
checkpointing every few hours, evaluation suite, loss-spike playbook.

## Exercise: size the training run

Print the total FLOPs (`.2e`), the Chinchilla-optimal N (billions, 1 dp) and D (trillions, 2 dp), and the tokens a
fixed 8B model could see in the same budget (trillions, 1 dp).

```python exercise id=plan
import math
gpus, peak, mfu, days = 512, 989e12, 0.40, 30
# TODO
C = N = D = D8 = 0.0
print(f"{C:.2e}", round(N / 1e9, 1), round(D / 1e12, 2), round(D8 / 1e12, 1))
```

```text expect id=plan
5.25e+23 66.1 1.32 10.9
```

```python solution id=plan
import math
gpus, peak, mfu, days = 512, 989e12, 0.40, 30
C = gpus * peak * mfu * days * 86400
N = math.sqrt(C / 120); D = 20 * N
D8 = C / (6 * 8e9)
print(f"{C:.2e}", round(N / 1e9, 1), round(D / 1e12, 2), round(D8 / 1e12, 1))
```

## Scenario 3: the loss spikes

> "Loss was smooth for 40k steps, then spiked and diverged to NaN."

Systematic answer:

1. **Look at the logs** before the spike: pre-clip grad norm creeping up, attention logit or output logit growth,
   a specific data shard.
2. **Immediate recovery**: roll back to the last good checkpoint, skip the offending batches (PaLM's approach),
   lower lr slightly, resume.
3. **Root causes and fixes**: lr too high for the batch size; no or short warmup; fp16 overflow (switch to bf16,
   or fix loss scaling); attention logit growth (QK-norm, softcapping as in Gemma 2); output logit drift (z-loss);
   Adam epsilon too small with tiny second moments; bad data (long runs of repeated tokens).
4. **Prevent**: monitor grad norm and max logits, keep checkpoints frequent, test changes on small proxies.

## Scenario 4: inference is slow

> "Users report 2 tokens/s from our self-hosted 13B model on an A100."

Expected is ~2 TB/s / 26 GB = 75 tokens/s floor at batch 1. Check: is it actually on the GPU (not CPU offload)?
Is the KV cache being used (`use_cache=True`, or a custom loop re-running the full prompt)? Is it fp32 (double
the bytes)? Is generation one request at a time via plain `generate()` instead of a serving engine with continuous
batching? Is a huge prompt being re-prefilled every turn (no prefix caching)? Are you streaming tokens or waiting
for completion? Fix with a serving engine, bf16 or int4 weights, and streaming.

## Exercise: diagnose by arithmetic

A 13B model runs in fp32 on a 2.0 TB/s GPU, and a custom loop re-runs the full forward over the whole sequence
for every new token (no KV cache), with a 2,000-token prompt. Assume prefill speed of 4,000 tokens/s for full
forwards. Print the weights-read floor in ms per token for fp32 and for bf16 (1 dp), and the seconds per token
spent recomputing the prompt without a cache (2 dp).

```python exercise id=diagnose
N, bw = 13e9, 2.0e12
# TODO
print(0.0, 0.0, 0.0)
```

```text expect id=diagnose
26.0 13.0 0.5
```

```python solution id=diagnose
N, bw = 13e9, 2.0e12
fp32_ms = round(N * 4 / bw * 1000, 1)
bf16_ms = round(N * 2 / bw * 1000, 1)
recompute_s = round(2000 / 4000, 2)
print(fp32_ms, bf16_ms, recompute_s)
```

Half a second per token of recomputation alone caps the loop at 2 tokens/s: the missing KV cache is the bug.

## Interview check

**Q: What sets the number of GPUs for an LLM serving deployment?**
> The maximum of: memory for weights plus KV cache at the target concurrency (Little's law: arrival rate x time in system x tokens per sequence), and throughput needed for prefill and decode at the latency SLOs, measured per replica in a benchmark.

**Q: How do you choose model size for a fixed training budget?**
> Compute C from GPUs x peak x MFU x time; Chinchilla gives N = sqrt(C/120), D = 20N for minimum loss per FLOP. If inference volume is large, choose smaller N and more tokens; check you have enough unique high-quality tokens.

**Q: How do you handle loss spikes in a large run?**
> Roll back to a checkpoint before the spike, skip the batches around it, possibly lower the learning rate, and resume; investigate grad-norm and logit growth; add stabilisers such as QK-norm, z-loss or logit soft-capping; use bf16 instead of fp16.

**Q: What metrics do you autoscale an LLM server on?**
> Queue length and waiting time, KV-cache utilisation and preemption rate, TTFT and TPOT percentiles; not CPU utilisation, which says little about GPU-bound inference.

**Q: Your self-hosted model is far slower than the bandwidth floor. First three checks?**
> Is the KV cache used (not re-running the full sequence per token), is it running in low precision on the GPU (not fp32 or CPU offload), and is it served by a batching engine with streaming rather than sequential generate() calls.
