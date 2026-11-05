---
title: "Research today (1): reasoning, long context, efficient inference, MoE, small models"
description: The capability and efficiency frontier as of November 2026, each direction with what is established, what is claimed, and a small calculation that shows why it matters.
minutes: 16
objectives:
  - Summarise five active research directions with evidence levels
  - Compute the memory and compute effects of MoE and long context
  - Cite dated sources for current claims
---

## Explain it like I'm 10

Right now researchers are mostly trying to make AI do two things: **think better** and **cost less**.

- **Thinking better**: training models to work through hard problems step by step (reasoning) and to read whole books at
  once (**long context**: how much text the model can look at in one go).
- **Costing less**: a **mixture of experts** (MoE) is like a school with many specialist teachers where each question only
  goes to two of them, so most teachers rest and you save energy. **Small models** are pocket-size versions that run on a
  phone. **Efficient inference** means answering questions using fewer chips and less electricity.

**Example:** an MoE model might have 600 billion numbers in total but use only 37 billion for each word, so it runs about as
fast as a much smaller model while knowing as much as a big one.

Now the full adult version, **as of 5 November 2026**. Levels as defined in [lesson 01/02](/learn/ai-history-research/01-orientation/02-established-vs-claimed).

## 1. Reasoning and RL from verifiable rewards

- **Established:** RL post-training on checkable tasks plus test-time thinking improves maths, code and science
  benchmarks; every major lab ships a reasoning mode (module 09).
- **Active:** extending RL beyond verifiable domains (rubric-based and model-graded rewards), process rewards, RL for
  long agentic tasks, and reducing wasted "overthinking" tokens with adaptive budgets.
- **Open question:** how much RL adds new capability versus sharpening the base model (Yue et al., 2025).

## 2. Agents and long-horizon tasks

METR measures the length of software tasks (in human-expert time) that agents finish with 50% success. Its March 2025
paper (Kwa et al., arXiv 2503.14499) reported this "time horizon" doubling about every 7 months since 2019. Its
**Time Horizon 1.1** update (METR blog, 29 January 2026) grew the suite from 170 to 228 tasks and re-fitted the trend:
about 196 days per doubling over 2019 to 2025 (almost unchanged), but about **131 days** for models since 2023 and about
**89 days** since 2024. METR's own caveats: the new tasks have a slightly different difficulty mix, the confidence
intervals of the two versions overlap heavily, and only 5 of the 31 tasks estimated at 8+ hours have real human baseline
times, so the longest horizons are the least certain. Individual model figures quoted in the press (for example horizons
above 10 hours in early 2026) are **unconfirmed here**: read them off METR's own chart, with its intervals.
**Level: strong** for the trend existing, **emerging** for the exact rate.

## 3. Long context

Context windows grew from 2K tokens (GPT-3, 2020) to 128K to 1M+ in 2024 to 2026 production models. Two caveats every
interviewer likes: **effective** context is shorter than advertised (models miss facts in the middle and degrade on
multi-hop retrieval, see RULER, 2024, and "lost in the middle", 2023), and cost grows with length. The KV cache is the
memory bottleneck:

```python run
def kv_cache_gb(layers, kv_heads, head_dim, tokens, bytes_per=2):
    return 2 * layers * kv_heads * head_dim * tokens * bytes_per / 1e9   # 2 = keys and values

# A Llama-3-70B-like shape: 80 layers, 8 KV heads (grouped-query attention), head dim 128, bf16
for tokens in [8_000, 128_000, 1_000_000]:
    print(f"{tokens:>9,} tokens -> {kv_cache_gb(80, 8, 128, tokens):7.1f} GB per sequence")
print("same at 1M tokens with 64 KV heads (no GQA):", round(kv_cache_gb(80, 64, 128, 1_000_000), 1), "GB")
```

That is why grouped-query and multi-head latent attention (DeepSeek-V2, 2024), KV-cache quantisation, sliding-window and
hybrid attention/state-space layers (Mamba, 2023; several 2025 to 2026 hybrid models) are active work. Deeper:
[KV sizing and GQA](/learn/llm-internals/08-kv-cache/02-kv-sizing-memory-bound-gqa),
[FlashAttention and long context](/learn/llm-internals/10-moe-and-long-context/02-flashattention-and-long-context).

## 4. Efficient inference

**Established** techniques now standard in serving: continuous batching and PagedAttention (vLLM, 2023), FlashAttention,
quantisation to 8 and 4 bits, speculative decoding, prefix caching. Prices per token for a given capability level have
fallen very fast: Epoch AI and the Stanford AI Index 2026 (April 2026) both report steep year-on-year declines, though
the exact rate depends on the capability threshold chosen. **Level: strong** for the direction, treat specific "halving
every N months" figures as **claims** unless you check the method. Deeper:
[batching and PagedAttention](/learn/llm-internals/11-quantization-and-serving/03-batching-and-pagedattention),
[speculative decoding](/learn/llm-internals/11-quantization-and-serving/04-speculative-decoding).

## 5. Mixture of experts and small models

Most frontier open-weight models released in 2025 to 2026 are sparse MoE (DeepSeek-V3: 671B total, 37B active per token;
Qwen3 and Llama 4 MoE variants; gpt-oss). Compute per token follows **active** parameters; memory follows **total**.

```python run
total, active = 671e9, 37e9
print("compute per token vs dense 671B:", round(active / total, 3))
print("weights in memory at 8-bit (GB):", round(total * 1 / 1e9))
print("forward FLOPs per token (2 x active):", f"{2 * active:.2e}")
```

**Small models** (1B to 15B) trained far past Chinchilla-optimal and distilled from larger ones now run on laptops and
phones and handle many product tasks. **Level: established** that small models have improved fast; claims that a given
small model "matches" a frontier one usually hold on a few benchmarks only.

## Exercise: when does MoE save money?

A dense model of size `N` and an MoE with `total` parameters and `active` per token. Print the ratio of FLOPs per token
(MoE over dense) and of weight memory, rounded to 3, for (dense 70B vs MoE 400B total / 17B active) and (dense 7B vs MoE
47B total / 13B active).

```python exercise id=moe-ratio
cases = [(70e9, 400e9, 17e9), (7e9, 47e9, 13e9)]
for dense, total, active in cases:
    flops_ratio = 0.0   # TODO: active / dense
    mem_ratio = 0.0     # TODO: total / dense
    print(round(flops_ratio, 3), round(mem_ratio, 3))
```

```python solution id=moe-ratio
cases = [(70e9, 400e9, 17e9), (7e9, 47e9, 13e9)]
for dense, total, active in cases:
    flops_ratio = active / dense
    mem_ratio = total / dense
    print(round(flops_ratio, 3), round(mem_ratio, 3))
```

```text expect id=moe-ratio
0.243 5.714
1.857 6.714
```

The first MoE does a quarter of the compute of the dense 70B but needs almost 6 times the memory. MoE trades memory for
compute, which suits big multi-GPU serving and hurts on a single consumer GPU.
The second (a Mixtral-8x7B-like shape against a 7B dense model) uses 1.9 times the compute and 6.7 times the memory: MoE
is not cheaper than a small dense model, it is cheaper than a dense model of **similar quality**, which for Mixtral was
roughly a 40B to 70B dense model.

## Interview check

**Q: What are the main capability research directions in late 2026?**
> RL post-training and test-time reasoning, beyond verifiable domains; long-horizon agents; effective long context; multimodal and world models. I would label the agent time-horizon trend strong evidence and its exact rate emerging.

**Q: Why is long context hard even when the window is 1M tokens?**
> Effective use lags the window: retrieval and multi-hop reasoning degrade with length, and the KV cache grows linearly with tokens, so cost and memory explode. GQA, MLA, cache quantisation and hybrid architectures attack the memory side.

**Q: Why are most big open models MoE?**
> Compute per token scales with active parameters, so a sparse model gets the knowledge capacity of its total size at the speed of a smaller one. The costs are memory for all experts, routing and load-balancing complexity, and communication across GPUs.

**Q: How fast are inference prices falling?**
> Steeply: Epoch AI and the 2026 AI Index report large yearly declines at fixed capability. Exact rates depend on the threshold and method, so I quote the direction and the source, not one number.

**Q: Are small models catching up?**
> On many product tasks yes, through overtraining and distillation; on the hardest reasoning and long-horizon agent tasks the frontier still leads. Check claims on your own task.
