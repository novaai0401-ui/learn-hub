---
title: The top 20 LLM-internals questions
description: The twenty questions that come up most in LLM and AI-engineering interviews, each answered the way a strong senior candidate would, with the follow-up the interviewer will ask next.
minutes: 30
objectives:
  - Answer each core question in under a minute with the key mechanism
  - Anticipate and handle the standard follow-up
  - Back answers with numbers you can compute on the spot
---

## Explain it like I'm 10

This lesson is a revision sheet: the twenty questions about how language models work that interviewers ask most, each with a strong short answer and the follow-up question that usually comes next.

Think of it like practising for a spelling bee with the list of most common words. You do not just memorise the word; you also practise what to say if the judge asks for the definition or a sentence.

Every answer follows one simple pattern:
- First say **how it works** (the mechanism).
- Then give **a number or a trade-off** that shows you really understand it.
- Then add **a real-world detail** from how it is used in practice.

Tiny example: "Why divide attention scores by the square root of the size?" Mechanism: scores get bigger as lists get longer. Number: with lists of 128, the scores' variance is 128 instead of 1, so they spread about 11 times wider before the fix. Detail: some models normalise queries and keys instead.

Each answer names the lesson to revisit.

Words to know:
- **Mechanism**: the step-by-step reason something works.
- **Follow-up**: the next, deeper question an interviewer asks after your first answer.
- **Trade-off**: what you gain and what you give up with a choice.
- **Back-of-envelope number**: a quick estimate you can work out on the spot.

Answer pattern for every question: **mechanism first, then a number or trade-off, then a production detail.**
Each answer below names the follow-up to expect and the lesson that covers it in depth.

## 1. What does a language model actually learn?

A conditional distribution P(next token | previous tokens), trained by minimising cross-entropy on text; the
chain rule makes that a full distribution over sequences. *Follow-up: what is the loss at init?* ln V, 10.8 nats for
a 50k vocabulary. (01/01)

## 2. Explain self-attention step by step.

Project each token to q, k, v; scores = QK^T / sqrt(dk); causal mask with -inf; row softmax; weighted sum of
values; heads concatenated and projected by Wo. *Follow-up: complexity?* O(T^2 d) time, O(T^2) memory per head
for the scores unless fused. (04/01-03)

## 3. Why divide by sqrt(dk)?

With unit-variance components, q.k has variance dk; large scores saturate softmax and kill gradients. Scaling
restores unit variance. *Follow-up: alternatives?* QK-norm, learned temperature. (04/02)

## 4. Why multi-head?

Each head has its own softmax and can attend to different positions for different reasons, at the same parameter
count (4d^2 per layer whatever H is). *Follow-up: what are induction heads?* (04/03)

## 5. What is the role of positional encoding? Explain RoPE.

Attention is permutation-equivariant. RoPE rotates q and k pairs by position-proportional angles so q_m.k_n
depends only on n - m; applied to Q and K, not V. *Follow-up: how to extend context?* PI, NTK, YaRN. (03/02)

## 6. Walk me through a transformer block. Pre-norm or post-norm?

x + Attn(Norm(x)), then x + MLP(Norm(x)); pre-norm keeps the residual path clean and trains stably; final norm
before the head. *Follow-up: LayerNorm vs RMSNorm?* (05/01)

## 7. What does the MLP do and what is SwiGLU?

Per-token nonlinear transform holding about two thirds of parameters; SwiGLU = down(SiLU(gate x) * up x) with
hidden 8d/3 to match parameters. (05/02)

## 8. How many parameters does a model with L layers and width d have? How many FLOPs to train it?

About 12 L d^2 + V d; training about 6ND FLOPs. *Follow-up: compute GPT-2 small exactly* (124.4M). (05/03)

## 9. BERT vs GPT vs T5?

Encoder with MLM and bidirectional attention; decoder with causal LM; encoder-decoder with span corruption and
cross-attention. *Follow-up: why did decoder-only win?* (05/04)

## 10. How does BPE work? Why subwords?

Merge most frequent adjacent pairs from bytes up; encode by replaying merges by rank. Subwords bound the
vocabulary and never produce UNK (byte-level). *Follow-up: why can't LLMs count letters?* (02/02, 02/04)

## 11. How do you train an LLM from scratch? Name the hyperparameters that matter.

Packed token windows, AdamW (0.9, 0.95, wd 0.1), warmup then cosine/WSD, clip at 1.0, bf16 with fp32 master
weights, batch in millions of tokens, eval loss and grad-norm monitoring. *Follow-up: loss spikes?* (06/03-04)

## 12. Explain the KV cache. How big is it?

Store each layer's K and V for past tokens so each decode step is O(T) not O(T^2). Size = 2 x L x n_kv x hd x
bytes x T x batch; Llama 2 7B: 512 KiB/token. *Follow-up: how to shrink it?* GQA, quantized cache, paging. (08)

## 13. Why is inference memory-bound?

Decode reads all weights to produce one token per sequence: arithmetic intensity about batch size, versus a ridge
point near 300 FLOPs/byte on H100. *Follow-up: so how do you speed it up?* Batch, quantize, speculate. (08/02)

## 14. Greedy vs beam vs sampling? Top-k vs top-p?

Greedy loops, beam maximises likelihood (good for translation, bland for chat), sampling with truncation (top-p
adapts to confidence). *Follow-up: is temperature 0 deterministic?* Not exactly on batched GPUs. (07)

## 15. What are scaling laws? What did Chinchilla show?

Loss is a power law in N, D, C; compute-optimal is about 20 tokens per parameter with N and D scaled equally.
*Follow-up: why over-train small models?* Inference cost. (09/03)

## 16. What is Mixture of Experts?

Router sends each token to top-k of E expert MLPs: capacity grows with E, FLOPs with k; needs load balancing.
*Follow-up: Mixtral total vs active?* 46.7B vs 12.9B. (10/01)

## 17. What is FlashAttention?

Exact attention tiled in SRAM with online softmax, never writing T x T scores to HBM; faster because attention
is memory-bound, O(T) memory. *Follow-up: write online softmax.* (10/02)

## 18. How does quantization work and why does it speed things up?

Map weights to int8/int4 with per-channel or per-group scales; decode reads fewer bytes. GPTQ compensates
rounding error, AWQ protects activation-salient channels. *Follow-up: activation outliers?* (11/01-02)

## 19. How do vLLM and speculative decoding make serving faster?

Continuous batching plus PagedAttention (block tables, no fragmentation, prefix sharing); speculative decoding
verifies k drafted tokens in one pass with lossless rejection sampling. (11/03-04)

## 20. Why do LLMs hallucinate and how do you reduce it?

Plausibility objective, rare facts, guessing-rewarding evals, sampling errors, post-training overconfidence.
Ground with retrieval and tools, reward abstention, verify. (12/03)

## Self-test: quick numbers

```python run
import math
print("init loss, V=50257          :", round(math.log(50257), 2))
print("GPT-2 small params          :", f"{50257*768 + 1024*768 + 12*(4*768 + 768*2304 + 2304 + 768*768 + 768 + 768*3072 + 3072 + 3072*768 + 768) + 2*768:,}")
print("Llama 2 7B KV per token KiB :", 2 * 32 * 32 * 128 * 2 // 1024)
print("train FLOPs 7B x 2T tokens  :", f"{6 * 7e9 * 2e12:.1e}")
print("Chinchilla N for 1e24 FLOPs :", f"{math.sqrt(1e24 / 120) / 1e9:.1f}B")
print("H100 ridge point FLOPs/byte :", round(989e12 / 3.35e12))
```

## Exercise: the numbers drill

Compute and print, one per line: (a) the attention-score variance for dk = 128 before scaling (int), (b) the
SwiGLU hidden size for d = 5120 rounded up to a multiple of 256, (c) Mixtral-style active parameter fraction for
top-2 of 8 experts when experts are 96% of the 46.7B total (3 dp), (d) expected tokens per target call for
acceptance 0.7 and k = 3 (3 dp).

```python exercise id=drill
import math
# TODO
print(0); print(0); print(0.0); print(0.0)
```

```text expect id=drill
128
13824
0.28
2.533
```

```python solution id=drill
import math
print(128)
print(math.ceil(8 * 5120 / 3 / 256) * 256)
total = 46.7; expert = 0.96 * total; shared = total - expert
print(round((shared + expert * 2 / 8) / total, 3))
a, k = 0.7, 3
print(round((1 - a ** (k + 1)) / (1 - a), 3))
```

13824 is Llama 2 13B's intermediate size. (The 96% expert share is an assumption for the drill; it lands near
Mixtral's real 12.9 / 46.7 = 0.276.)

## Interview check

**Q: Give the one-line answer for why decoder-only models dominate.**
> One simple objective that uses every token, native generation, in-context learning from prompts, efficient KV-cached decoding, and clean scaling behaviour.

**Q: What single number tells you a training run is healthy at step 0?**
> Loss near ln(vocab size). Then that a tiny batch can be overfit, and that gradient norms are finite and stable.

**Q: What are the two phases of inference and their bottlenecks?**
> Prefill (compute-bound, sets TTFT) and decode (memory-bandwidth-bound, sets per-token latency).

**Q: Name three ways to shrink KV-cache memory.**
> GQA/MQA/MLA (fewer KV heads or a latent), KV quantization to fp8/int4, and sliding-window or eviction policies; plus paging to avoid waste.

**Q: What is the difference between parameters and active parameters?**
> Total parameters must be stored; active parameters are those used per token. They differ in MoE models, where only k experts' MLPs run for each token.
