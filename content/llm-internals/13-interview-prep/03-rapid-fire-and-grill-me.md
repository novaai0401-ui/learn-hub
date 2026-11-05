---
title: Rapid-fire drill and a grill-me mock round
description: Forty one-line questions to answer in five seconds each, then a mock interview that follows one thread (the KV cache) down five levels of follow-ups.
minutes: 25
objectives:
  - Answer core facts instantly and precisely
  - Survive a chain of follow-ups without hand-waving
  - Recognise and correct the common wrong answers
---

## Explain it like I'm 10

This lesson has two drills. First, forty quick-fire facts you should be able to answer in about five seconds each, like times tables. Second, a "grill me" round where the interviewer keeps asking one more "why?" about a single topic, the KV cache, until you reach the edge of what you know.

Think of a sports coach. One drill is fast passing practice: quick, simple, repeated until automatic. The other is a full game situation where each move leads to a harder one.

Tiny example: quick-fire question "What is perplexity in terms of loss?" Answer: e raised to the loss. A grill-me chain starts with "What is the KV cache?", then "Why not cache the queries?", then "How big is it for this model?", then "Where does the time go?", and keeps going deeper.

The lesson also lists common wrong answers so you can avoid them, for example "more heads means more parameters" (it does not).

Words to know:
- **Rapid fire**: short questions with one-line answers.
- **Grill-me round**: a chain of deeper and deeper follow-up questions on one topic.
- **Memory-bound**: limited by how fast data can be read, not by maths speed.
- **Common wrong answer**: a popular but incorrect explanation interviewers watch for.

## Rapid fire

Cover the answers, say yours aloud, then check.

| # | Question | Answer |
|---|---|---|
| 1 | Loss of a uniform model over V tokens | ln V |
| 2 | Perplexity in terms of loss | exp(loss) |
| 3 | Gradient of softmax-CE w.r.t. logits | softmax - onehot |
| 4 | Why subtract the max in softmax | avoid overflow; softmax is shift-invariant |
| 5 | GPT-2 vocabulary size | 50,257 |
| 6 | Base alphabet of byte-level BPE | 256 bytes |
| 7 | BERT tokenizer | WordPiece, 30,522 |
| 8 | SentencePiece's space symbol | ▁ (U+2581) |
| 9 | Variance of q.k for unit components | dk |
| 10 | Masked score value | -inf (or large negative) before softmax |
| 11 | Attention parameters per layer | 4 d^2 |
| 12 | MLP parameters per layer (4x, GELU) | 8 d^2 |
| 13 | Parameters per layer total | about 12 d^2 |
| 14 | Training FLOPs | about 6 N D |
| 15 | Inference FLOPs per token | about 2 N |
| 16 | GPT-2 small parameters | 124M |
| 17 | RoPE applied to | Q and K |
| 18 | RMSNorm vs LayerNorm | no mean subtraction, no bias |
| 19 | Pre-norm formula | x + f(Norm(x)) |
| 20 | SwiGLU hidden size | about 8d/3 |
| 21 | AdamW betas for LLMs | 0.9, 0.95 |
| 22 | Typical gradient clip | global norm 1.0 |
| 23 | Adam training bytes per parameter (mixed precision) | about 16 |
| 24 | bf16 exponent bits | 8 (same as fp32) |
| 25 | fp16 max value | 65,504 |
| 26 | ZeRO-3 shards | params, grads and optimizer state |
| 27 | Chinchilla tokens per parameter | about 20 |
| 28 | KV cache bytes per token | 2 L n_kv hd bytes |
| 29 | Llama 2 7B KV per token (bf16) | 512 KiB |
| 30 | GQA in Llama 3 70B | 64 query heads, 8 KV heads |
| 31 | Decode bottleneck | memory bandwidth |
| 32 | Prefill bottleneck | compute |
| 33 | vLLM default block size | 16 tokens |
| 34 | Speculative acceptance probability | min(1, p/q) |
| 35 | Mixtral 8x7B active parameters | about 12.9B of 46.7B |
| 36 | FlashAttention memory in T | O(T) |
| 37 | int4 group size, common | 128 (also 32/64) |
| 38 | top-p keeps | smallest set with cumulative prob >= p |
| 39 | pass@k unbiased | 1 - C(n-c,k)/C(n,k) |
| 40 | Bits per byte | total NLL / ln 2 / bytes |

```python run
import math
answers = {"ln V for V=32000": round(math.log(32000), 3), "exp(2.0)": round(math.exp(2.0), 3),
           "Llama 2 7B KV KiB/token": 2 * 32 * 32 * 128 * 2 // 1024,
           "SwiGLU hidden d=4096": math.ceil(8 * 4096 / 3 / 256) * 256,
           "Chinchilla N at 6e23": f"{math.sqrt(6e23 / 120) / 1e9:.1f}B"}
for k, v in answers.items():
    print(f"{k:26} {v}")
```

## Grill me: the KV-cache thread

A real interviewer keeps drilling until you hit the edge of your knowledge. Practise answering each level before
reading the model answer.

**Level 1. What is the KV cache?**
> During autoregressive decoding, each layer stores the keys and values of every past token so each new token only computes its own q, k, v and attends over the stored ones. Exact, not an approximation.

**Level 2. Why not cache queries? Why not cache attention outputs?**
> Past queries are never used again: only the new token's query attends. Past outputs are already consumed by later layers; what the next token needs from the past is their keys and values in every layer, since its attention at layer l reads K and V of all previous tokens at layer l.

**Level 3. Size it for Llama 3 8B at 32k context, batch 8. Is that a problem?**
> 2 x 32 x 8 x 128 x 2 = 128 KiB per token; x 32,768 x 8 = 32 GiB, about twice the 16 GB of weights. Yes: on an 80 GB GPU it caps concurrency, so you use paging, FP8 KV, and admission control.

**Level 4. Where does the time go in a decode step at batch 1, and what changes at batch 64?**
> At batch 1 it is reading 16 GB of weights (~5 ms on an H100) plus the KV for one sequence. At batch 64 weights are read once for 64 tokens, but each sequence's KV must be read separately: at long context KV reads start to dominate, which is why GQA, MLA and KV quantization matter for throughput, not just capacity.

**Level 5. Two requests share a 4,000-token system prompt. What can you do?**
> Prefix caching: hash the prompt's token blocks, reuse the KV blocks already computed (ref-counted in PagedAttention, or a radix tree in SGLang), so the second request skips 4,000 tokens of prefill. It needs exact token-prefix matches, so put dynamic content after the static prefix.

**Level 6 (staff). The cache no longer fits even with paging. Options, with trade-offs?**
> Quantize KV to fp8 or int4 (small quality cost); offload cold blocks to CPU memory or SSD tiers (latency on reload); evict tokens with attention-sink or heavy-hitter policies (quality risk for long-range recall); sliding-window layers (architecture change); preempt and recompute low-priority requests; disaggregate prefill and decode and scale decode nodes; or choose a model with GQA/MLA.

## Common wrong answers to avoid

* "The KV cache stores previous outputs/text." It stores per-layer key and value tensors.
* "Dividing by sqrt(d) normalises the output." It normalises score *variance* before softmax.
* "More heads means more parameters." Parameters are 4d^2 regardless of H.
* "Quantization speeds up inference because int math is faster." For decode it is mostly fewer bytes read.
* "Temperature 0 is always deterministic." Batched GPU numerics can still vary.
* "Chinchilla says always train at 20 tokens per parameter." Only for minimum training compute; deployed models
  are over-trained on purpose.
* "MoE reduces memory." It reduces FLOPs per token; all experts must be in memory.

## Exercise: grill yourself with numbers

For Llama 3 8B (32 layers, 8 KV heads, head_dim 128, 16 GB of bf16 weights) on a 3.35 TB/s GPU, at context 32,768
and batch 8, print: KV GiB (1 dp), bytes read per decode step in GB (weights + full KV for all sequences, 1e9, 1 dp),
and the step time lower bound in ms (2 dp).

```python exercise id=grill
# TODO
kv_gib = read_gb = ms = 0.0
print(kv_gib, read_gb, ms)
```

```text expect id=grill
32.0 50.4 15.03
```

```python solution id=grill
per_tok = 2 * 32 * 8 * 128 * 2
kv = per_tok * 32768 * 8
kv_gib = round(kv / 1024 ** 3, 1)
read = 16e9 + kv
read_gb = round(read / 1e9, 1)
ms = round(read / 3.35e12 * 1000, 2)
print(kv_gib, read_gb, ms)
```

At this context the KV cache accounts for more of the bytes read than the weights do: long-context decode is KV-bandwidth bound.

## Interview check

**Q: Give the shortest correct definition of perplexity.**
> The exponential of the average per-token negative log-likelihood on held-out text; the effective branching factor.

**Q: What is the single biggest lever on decode throughput?**
> Batch size (via continuous batching and enough KV memory), because one weight read serves every sequence in the batch until the compute ridge point.

**Q: A candidate says MoE models need less GPU memory. Correct them.**
> MoE reduces active parameters and FLOPs per token, but every expert must be resident, so memory follows total parameters, and expert parallelism adds communication.

**Q: What is prefix caching's main requirement?**
> An exact token-level prefix match, so static content (system prompt, tools, few-shot examples) must come first and be byte-identical across requests.

**Q: Why might two GPUs produce different outputs at temperature 0?**
> Different kernels, batch compositions or reduction orders change floating-point rounding; near-tied logits can flip the argmax, and the divergence then propagates.
