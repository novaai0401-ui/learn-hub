---
title: Rapid-fire drill and a grill-me mock round
description: Forty one-line questions to answer in seconds, then a mock interview that follows one candidate answer down five levels of follow-ups, with model answers and red flags.
minutes: 25
objectives:
  - Answer short factual questions without hesitation
  - Survive chains of follow-ups on LoRA, DPO and evaluation
  - Recognise answers that signal shallow understanding
---

## Explain it like I'm 10

This lesson trains speed and depth. First, forty short questions you should answer in seconds. Then mock "grill me" rounds where one answer leads to a deeper question, five levels down, on LoRA, DPO and evaluation, with notes on answers that sound shallow.

Think of a quiz show's quick-fire round, followed by a tough interview where every answer leads to "and why is that?" The first checks you know the facts; the second checks you truly understand them, not just the words.

Tiny example: "What does LoRA not save?" Quick answer: memory for activations, which still depend on sequence length and batch size. Grill-me follow-up: "So what do you do about it?" Gradient checkpointing, shorter sequences or smaller micro-batches.

Words to know:
- **Rapid fire**: short questions with one-line answers.
- **Grill-me round**: a chain of follow-ups digging into one topic.
- **Red flag**: an answer that signals shallow understanding.
- **Reference model**: the frozen copy some methods compare against; some methods need none.
- **Sanity check**: a quick test that something basic works, such as "adapter off gives the base output".

## Rapid fire

Cover the right column and answer aloud.

| Question | Answer |
|---|---|
| Ignore index in HF labels | −100 |
| LoRA trainable params per matrix | r(d + k) |
| LoRA init | A random (Kaiming-uniform), B = 0 |
| LoRA scale | α / r (rsLoRA: α / √r) |
| PEFT option for every linear layer | `target_modules="all-linear"` |
| Merge an adapter in PEFT | `merged = model.merge_and_unload()` (not in place) |
| NF4 levels | 16, quantiles of N(0,1), exact zero, 8 positive / 7 negative |
| QLoRA block size | 64 (constants double-quantized in blocks of 256) |
| bits/param saved by double quant | ≈ 0.373 |
| Paged optimizer name | `paged_adamw_8bit` / `paged_adamw_32bit` |
| Bytes/param full FT AdamW mixed precision | 16 |
| Typical LoRA lr | 1e-4 to 2e-4 |
| Typical full FT lr (7B) | 1e-5 to 2e-5 |
| TRL DPO default β | 0.1 |
| TRL DPO default lr | 1e-6 |
| DPO loss at step 0 | log 2 ≈ 0.693 |
| Bradley–Terry | P(w ≻ l) = σ(r_w − r_l) |
| KL-regularised optimum | π_ref · exp(r/β) / Z |
| PPO clip ε | ~0.2 |
| Models in PPO RLHF | policy, reference, reward, value |
| GRPO baseline | group mean (÷ std) |
| TRL GRPO default num_generations | 8 |
| TRL GRPO default β | 0.0 (no reference model loaded) |
| ORPO needs a reference model? | no |
| KTO data | unpaired, desirable/undesirable labels |
| SimPO reward | β · average log-prob, margin γ, no reference |
| IPO fixes | unbounded margins / over-fitting with deterministic preferences |
| Distillation T² factor | keeps soft-loss gradient scale independent of T |
| SLERP merges how many models | two |
| TIES steps | trim, elect sign, disjoint merge |
| pass@k unbiased | 1 − C(n−c, k) / C(n, k) |
| Position-bias fix | judge both orders |
| Kappa corrects for | chance agreement |
| Compute rule | ≈ 6 N D FLOPs (LoRA ≈ 4 N D) |
| KV cache per token | 2 · layers · kv_heads · head_dim · bytes |
| vLLM multi-LoRA flags | `--enable-lora`, `--lora-modules name=path`, `--max-loras`, `--max-lora-rank` |
| Contamination check | n-gram (8 to 13) overlap with eval sets |
| Near-dup detection | MinHash + LSH on shingles |
| Benign FT and safety | can still degrade refusals (Qi et al., 2023) |
| Memorisation test | canary strings |

## A tiny drill runner

```python run
import random
random.seed(7)
deck = [("LoRA params for d=k=1024, r=8", 8 * 2048),
        ("Bytes for full FT of 1B params (AdamW, mixed)", 16 * 10**9),
        ("pass@1 with n=10, c=4", 0.4),
        ("GRPO advantage of reward 1 in group [1,0,0,0] (population std)", round((1 - 0.25) / (0.1875 ** 0.5), 3))]
for q, a in random.sample(deck, k=len(deck)):
    print(f"Q: {q}\n   A: {a}")
```

## Grill-me round 1: LoRA

> **Interviewer:** You fine-tuned with LoRA. Why LoRA?
> **Strong:** Memory and operations: only ~0.5 % of parameters train, so optimizer state is tiny; adapters are small files we can version, swap and roll back; and for our format-heavy task the quality matched full FT on our eval.

> **Follow-up 1:** What rank and why?
> **Strong:** r = 16, α = 32, all linear layers; we swept 8/16/64 and 16 was within noise of 64 on the task metric and regressed the general suite less.

> **Follow-up 2:** Why does α/r scaling exist, and what happens at r = 256?
> **Strong:** It keeps the update magnitude roughly constant across ranks so the learning rate transfers. At large r with fixed α the scale is tiny and learning stalls; rsLoRA's α/√r addresses that.

> **Follow-up 3:** Derive the gradient for A.
> **Strong:** With W = W₀ + sBA (PyTorch convention, y = Wx), G = ∂L/∂W, then ∂L/∂A = s·Bᵀ·G and ∂L/∂B = s·G·Aᵀ. In code you never form G; you backprop through u = Ax.

> **Follow-up 4:** At step 1, what is ∂L/∂A?
> **Strong:** Zero, because B = 0. Only B moves on the first step; from step 2 both move.

> **Follow-up 5:** You merged the adapter into a 4-bit base and quality dropped. Why?
> **Strong:** Merging small deltas into quantized weights and re-quantizing rounds much of the update away. Merge into a bf16 base, then quantize the merged model with a serving quantizer and re-evaluate.

*Red flags*: "LoRA reduces activation memory" (it barely does), "LoRA can't forget" (the adapted model can), not knowing B = 0.

## Grill-me round 2: DPO

> **Interviewer:** Why DPO instead of PPO?
> **Strong:** Our preference data was offline pairs; DPO optimises the same KL-regularised objective with a classification-style loss, no reward or value model and no sampling, so it is cheaper and stabler.

> **Follow-up 1:** Where is the KL term in DPO?
> **Strong:** Implicit: the loss is built from log-ratios to π_ref, derived from the closed-form optimum of the KL-regularised objective; β is the KL coefficient.

> **Follow-up 2:** Your chosen log-probs fell during training. Bug?
> **Strong:** Not necessarily: DPO only grows the margin. If quality degraded, add an SFT term on chosen, lower lr, raise β, or regenerate pairs on-policy.

> **Follow-up 3:** Responses got longer. Why and what do you do?
> **Strong:** Chosen responses in the data were longer on average and summed log-prob rewards interact with length; judges also prefer length. Balance data by length, use SimPO / length-normalised loss or `ld_alpha`, and measure with length-controlled win rates.

> **Follow-up 4:** What does DPO not learn that PPO could?
> **Strong:** Anything outside the data's support: offline DPO cannot discover better responses than those in the pairs, while online RL samples new ones and gets them scored.

*Red flags*: "DPO has no β", "DPO doesn't need a reference model" (SimPO/ORPO don't; DPO does), confusing reward accuracy with win rate.

## Grill-me round 3: evaluation

> **Interviewer:** How do you know your fine-tune is better?
> **Strong:** A private eval from production traffic with a task metric agreed with the product owner, compared paired against the baseline with bootstrap CIs, plus guarded slices for format, general capability and safety.

> **Follow-up 1:** Your LLM judge says 62 % win rate. Trust it?
> **Strong:** Only after checking both orders, judge family, length effects and kappa against human labels on a sample.

> **Follow-up 2:** MMLU went up 3 points after SFT on support tickets. Suspicious?
> **Strong:** Yes. A narrow task should not improve broad knowledge; check for contamination via the data source, prompt format changes in the harness, or evaluation noise.

## Exercise: grade the answer

Write `red_flags(answer)` returning the sorted list of flags found (case-insensitive substrings):
`"lora reduces activation"` → `"activations"`, `"cannot forget"` or `"can't forget"` → `"forgetting"`,
`"dpo has no reference"` → `"dpo-reference"`, `"perplexity across tokenizers"` → `"perplexity"`.

```python exercise id=flags
def red_flags(answer):
    # TODO
    return []

print(red_flags("LoRA reduces activation memory a lot and the model cannot forget."))
print(red_flags("We compared perplexity across tokenizers; DPO has no reference model."))
print(red_flags("We measured forgetting on a general suite."))
```

```text expect id=flags
['activations', 'forgetting']
['dpo-reference', 'perplexity']
[]
```

```python solution id=flags
def red_flags(answer):
    a = answer.lower()
    rules = {"activations": ["lora reduces activation"], "forgetting": ["cannot forget", "can't forget"],
             "dpo-reference": ["dpo has no reference"], "perplexity": ["perplexity across tokenizers"]}
    return sorted(flag for flag, subs in rules.items() if any(s in a for s in subs))

print(red_flags("LoRA reduces activation memory a lot and the model cannot forget."))
print(red_flags("We compared perplexity across tokenizers; DPO has no reference model."))
print(red_flags("We measured forgetting on a general suite."))
```

## Interview check

**Q: What does LoRA not save?**
> Activation memory (the forward pass through frozen layers still stores activations for backprop) and most compute (forward and activation-gradient backward still run through the full model).

**Q: Name two methods that need no reference model.**
> ORPO and SimPO. (GRPO with β = 0 also skips loading one.)

**Q: Why is β = 0 the TRL default for GRPO?**
> With verifiable rewards the KL term is often unnecessary; dropping it saves the memory and compute of a reference model. Recent recipes (for example DAPO) also remove it.

**Q: What is the first thing you check when a fine-tuned model never stops generating?**
> Whether the end-of-turn/EOS token is present in the training labels and matches the generation config's EOS id.

**Q: Best quick sanity check that a LoRA wrapper is correct?**
> `print_trainable_parameters()` shows a small trainable fraction, and with the adapter freshly initialised the model's outputs are identical to the base (because B = 0).
