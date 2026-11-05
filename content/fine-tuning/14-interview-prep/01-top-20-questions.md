---
title: The top 20 fine-tuning questions
description: Twenty questions interviewers ask most about fine-tuning and alignment, each answered at senior depth with the follow-up you should expect.
minutes: 25
objectives:
  - Answer the twenty most common fine-tuning questions crisply
  - Anticipate the follow-up behind each one
  - Back answers with numbers you can compute on the spot
---

## Explain it like I'm 10

This lesson is a review: the twenty fine-tuning questions interviewers ask most, with crisp answers and the follow-up you should expect. It pulls the whole track together, from deciding whether to fine-tune, to SFT, LoRA, preference tuning, evaluation, cost and safety.

Think of the night before a big exam, going through a sheet of the most likely questions with a friend. You already learned the chapters; now you practise saying each answer clearly, in a minute, and you guess what the examiner will ask next.

Tiny example: "What is LoRA in one line?" Answer: freeze the original weights and train two thin matrices whose product is the change. Expected follow-up: "Why does one of them start at zero?" Because then the model starts exactly as the base.

Words to know:
- **SFT**: training on example question and answer pairs.
- **Preference tuning**: training on better versus worse answer pairs, such as DPO.
- **LoRA**: a small low-rank add-on trained instead of the full model.
- **DPO**: a method that learns from preference pairs without a reward model.
- **GRPO advantage**: an answer's score minus its group's average, divided by the spread.
- **Follow-up**: the deeper question an interviewer asks after your first answer.

Each answer is the version you would give out loud: a direct answer first, then the mechanism, then the trade-off.
The *follow-up* line is what a good interviewer asks next.

## Decision and pipeline

**1. When should you fine-tune instead of prompting or using RAG?**
RAG is for knowledge (fresh, private, citable facts); fine-tuning is for behaviour (format, style, domain conventions, tool
syntax) and for cost/latency (a small tuned model replacing a large prompted one). Climb the ladder prompt → few-shot →
RAG → LoRA SFT → preference tuning only when the lower rung measurably fails on an eval.
*Follow-up: "We have 50k internal docs."* RAG first; fine-tune later to make the model use retrieved context well.

**2. Walk through the post-training pipeline of a modern chat model.**
Pretrained base → SFT on instruction/chat data with the chat template and assistant-only loss → preference tuning
(reward model + PPO, or DPO-family) → RL with verifiable rewards for reasoning (GRPO) → safety tuning and evals.
*Follow-up: what does each stage add?* Format and instruction following; negative signal and preferences; long reliable reasoning.

**3. What is catastrophic forgetting and how do you prevent it?**
Fine-tuning moves shared weights to fit the new data with no term protecting old behaviour. Measure with a general
regression suite; mitigate with replay of general data, lower learning rate and fewer epochs, LoRA, L2-SP/EWC-style
regularisation, and merging back toward the base (WiSE-FT).
*Follow-up: does LoRA prevent it?* The base is preserved; the adapted model can still forget, usually less.

## SFT mechanics

**4. Why mask prompt tokens in the SFT loss and how?**
So gradient comes only from the response; otherwise the model learns to generate prompts and long prompts dilute the signal.
Set labels to −100 on non-assistant tokens; keep them in the input. Train on the end-of-turn token.
*Follow-up: multi-turn?* Mask every non-assistant turn (`assistant_only_loss=True`).

**5. What is a chat template and what goes wrong with it?**
The Jinja template that serialises messages with special tokens. Bugs: training and serving templates differ, EOS not trained
so generation never stops, double BOS, new special tokens without resized embeddings.

**6. What is packing and what is its pitfall?**
Concatenating examples into fixed-length sequences to eliminate padding. Pitfall: cross-contamination via attention across
examples; fix with whole-example bin packing and position-id resets / padding-free FlashAttention.

## PEFT

**7. Explain LoRA mathematically.**
h = W₀x + (α/r)·BAx with B (d×r) zero-initialised and A (r×k) random; W₀ frozen. Parameters r(d+k) instead of dk. Gradients
with G = ∂L/∂W: ∂L/∂B = (α/r)·G·Aᵀ and ∂L/∂A = (α/r)·Bᵀ·G (see the whiteboard lesson). Mergeable, no inference latency.
*Follow-up: why B = 0?* Starts identical to the base; A must be non-zero or nothing trains.

**8. How do you choose rank, alpha and target modules?**
Start r = 16, α = 16 to 32, all linear layers, lr ~2e-4; sweep r ∈ {8, 16, 64} on the eval. Larger shifts need higher rank or
full FT. With α/r scaling, raising r alone shrinks the update; consider rsLoRA (α/√r).

**9. What is QLoRA?**
LoRA on a frozen 4-bit NF4 base, with double-quantized constants (0.5 → 0.127 bits per parameter) and paged optimizers. Weights
are dequantized to bf16 per matmul. Fits a 65B fine-tune on one 48 GB GPU, matching 16-bit LoRA quality in the paper.
*Follow-up: why NF4?* Quantiles of a normal: equal mass per level for normally distributed weights.

**10. Compare LoRA, adapters, prefix/prompt tuning, IA3 and DoRA.**
LoRA: low-rank, mergeable, default. Adapters: bottleneck MLPs, extra latency. Prompt/prefix: learned virtual tokens/KV, tiny,
weaker on mid-size models, uses context. IA3: elementwise scaling vectors, minimal parameters. DoRA: magnitude + LoRA direction,
better at low rank, more compute.

## Alignment

**11. How is a reward model trained?**
On pairwise preferences with the Bradley–Terry loss −log σ(r_w − r_l), usually the SFT model with a scalar head. Metric:
held-out pair accuracy, capped by annotator agreement. Rewards are shift-invariant.

**12. Explain RLHF with PPO, including the KL term.**
Maximise E[r] − β·KL(π‖π_ref) with PPO: sample, score, per-token KL penalty, advantages from a value model (GAE), clipped
surrogate updates. KL prevents reward hacking and drift. Four models: policy, reference, reward, value.
*Follow-up: "How would you run it today?"* TRL removed `PPOTrainer` in v1.13; most teams use GRPO/RLOO (no value model)
or DPO, and run PPO only in dedicated stacks such as OpenRLHF or verl.

**13. Derive DPO.**
Optimal policy π* = π_ref·exp(r/β)/Z; solve for r = β log(π*/π_ref) + β log Z; plug into Bradley–Terry; Z cancels; loss
−log σ(β[log π_θ(y_w)/π_ref(y_w) − log π_θ(y_l)/π_ref(y_l)]).
*Follow-up: why do chosen log-probs drop?* Only the margin is optimised; add an SFT term if it hurts.

**14. DPO vs PPO, and when the variants (IPO, ORPO, KTO, SimPO).**
DPO: offline, simple, stable, two models; PPO: online, any reward, more expensive and powerful. IPO: bounded margin against
over-fitting; ORPO: one stage, no reference; KTO: unpaired thumbs up/down; SimPO: length-normalised, no reference.

**15. What is GRPO and RLVR?**
RL with programmatic rewards (exact answers, unit tests). GRPO samples G completions per prompt and uses (r − mean)/std as
advantages, no value model; clipped ratio and optional KL. Groups with identical rewards give no signal.

**16. What is Constitutional AI / RLAIF?**
AI feedback guided by written principles: self-critique-and-revise SFT, then AI-labelled preferences for RL or DPO. Cheap and
scalable; inherits judge biases.

## Evaluation, production, safety

**17. How do you evaluate a fine-tuned model?**
Held-out loss as a training diagnostic; task metrics on a private eval from real traffic; LLM-as-judge with rubric, both orders
and human calibration; a general regression slice (MMLU-Pro, GSM8K, IFEval) and safety slices; paired bootstrap for significance.

**18. How much GPU memory to fine-tune a 7B model?**
Full mixed-precision AdamW: 16 B/param ≈ 112 GB + activations. LoRA bf16: ~14 GB + adapter state + activations. QLoRA: ~4 to 5 GB of
weights + activations. Activations dominate for PEFT: checkpointing, micro-batch and sequence length are the levers.

**19. How do you serve many fine-tuned variants?**
One base with multiple LoRA adapters and batched multi-LoRA kernels (Punica/S-LoRA; vLLM `--enable-lora`, `--lora-modules`,
`max_loras`, `max_lora_rank`); merge only when one task dominates. Version adapters against the exact base.

**20. What are the safety risks of fine-tuning?**
Erosion of safety alignment even with benign data, memorisation and leakage of training data, poisoning/backdoors,
licence violations. Controls: data scanning and moderation, safety replay data, safety eval gates, canary tests, runtime guards.

## Self-check

```python run
# Numbers you should be able to produce in an interview without a calculator (approximately).
d, k, r = 4096, 4096, 16
print("LoRA params for one 4096x4096 matrix, r=16:", r * (d + k), f"({100 * r * (d + k) / (d * k):.2f}% of {d * k:,})")
print("Full FT 7B AdamW mixed precision:", 16 * 7, "GB (before activations)")
print("QLoRA overhead bits/param with double quant:", round(8 / 64 + 32 / (64 * 256), 3))
print("DPO loss at init (policy == reference):", round(__import__('math').log(2), 4))
print("Bradley-Terry P(A beats B) for a reward gap of 1:", round(1 / (1 + __import__('math').exp(-1)), 4))
```

## Exercise: rapid numbers

Print, in order: the LoRA parameter count for a 4096 × 11008 matrix at r = 8; the full-FT static memory in GB for 13B
parameters at 16 bytes each; and the DPO loss for an implicit reward margin of 2.0 (4 decimals).

```python exercise id=numbers
import math
# TODO
print(0); print(0); print(0.0)
```

```text expect id=numbers
120832
208
0.1269
```

```python solution id=numbers
import math
print(8 * (4096 + 11008))
print(int(13e9 * 16 / 1e9))
print(round(math.log(1 + math.exp(-2.0)), 4))
```

## Interview check

**Q: In one sentence, what is the difference between SFT and preference tuning?**
> SFT maximises the likelihood of demonstrated good responses; preference tuning uses comparisons to raise good responses relative to bad ones, giving the model negative signal SFT cannot.

**Q: The one-line LoRA formula?**
> W = W₀ + (α/r)·B·A, with W₀ frozen, B zero-initialised and only A, B trained.

**Q: The one-line DPO loss?**
> −log σ(β[(log π_θ(y_w) − log π_ref(y_w)) − (log π_θ(y_l) − log π_ref(y_l))]).

**Q: The one-line GRPO advantage?**
> A_i = (r_i − mean(r_group)) / std(r_group), shared by every token of completion i.

**Q: The one-line memory rule?**
> Full fine-tuning with AdamW in mixed precision ≈ 16 bytes per parameter before activations; LoRA ≈ 2 bytes per base parameter; QLoRA ≈ 0.5 bytes.
