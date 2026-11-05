---
title: The post-training pipeline
description: Transfer learning, and how a base model becomes an assistant through SFT, preference tuning and RL, with the data and loss of each stage.
minutes: 14
objectives:
  - Explain transfer learning and why pretrained weights are a good starting point
  - Name the stages base, SFT, preference tuning, RL and what data each needs
  - Tell which loss each stage optimizes
---

## Explain it like I'm 10

A brand-new language model has only learned one trick: guessing the next word of any text. That makes it a great "finish the sentence" machine, but not a helpful assistant. Post-training is the series of extra lessons that turns it into one.

Think of a child who has read every book in the library. First, a teacher shows example conversations: "when someone asks a question, answer it like this" (that is SFT). Next, the teacher shows two answers and says "this one is better than that one" (preference tuning). Finally, the child does maths homework and a checker marks each answer right or wrong (reinforcement learning with checkable rewards).

Tiny example: ask a raw model "What is the capital of France?" and it may continue with "What is the capital of Spain?", as if writing a quiz. After SFT it replies "Paris."

Words to know:
- **Pretraining**: the first, huge round of training on raw text to predict the next word.
- **Base model**: the model you get after pretraining, before any assistant lessons.
- **Transfer learning**: reusing what a model already learned as the starting point for a new job.
- **SFT (supervised fine-tuning)**: training on pairs of question and ideal answer.
- **Preference tuning**: training on pairs of a better and a worse answer.
- **RLVR**: reinforcement learning where a program checks whether the answer is right.
- **Loss**: a single number saying how wrong the model was; training pushes it down.

## Transfer learning

Pretraining on trillions of tokens with next-token prediction learns general features: syntax, facts,
reasoning patterns, code structure. **Transfer learning** reuses those weights as the starting point for a
new task instead of random initialization. Because most of what the task needs is already there, a few
thousand examples and a tiny fraction of the pretraining compute are enough. In vision, the classic version is
freezing a pretrained backbone and training a new head; with LLMs we usually update the whole network or a
low-rank slice of it (LoRA, module 5), and the "head" is still the language-modelling head.

## The stages

| Stage | Data | Loss | Result |
|---|---|---|---|
| **Pretraining** | raw text, 10¹²+ tokens | next-token cross-entropy on every token | **base model**: continues text, does not follow instructions reliably |
| **Continued pretraining** (optional) | raw domain text, 10⁸ to 10¹¹ tokens | same | base model fluent in a domain |
| **SFT** (supervised fine-tuning, instruction tuning) | (prompt, ideal response) pairs, 10³ to 10⁶ | cross-entropy on **response tokens only** | follows instructions, uses the chat template |
| **Preference tuning** | (prompt, chosen, rejected) triples | Bradley–Terry reward model + PPO, or DPO-family losses directly | more helpful, honest and harmless; better tone |
| **RL with verifiable rewards** | prompts with checkable answers (math, unit tests) | policy gradient (PPO, GRPO) on a programmatic reward | longer, more reliable reasoning ("reasoning models") |

The InstructGPT paper (Ouyang et al., 2022) made the SFT → reward model → PPO recipe famous. DPO
(Rafailov et al., 2023) replaced the reward model + PPO pair with a single classification-like loss.
DeepSeek-R1 (2025) popularised GRPO with rule-based rewards for reasoning. Current open recipes (for example
Tülu 3 and SmolLM3) chain SFT, then DPO-style preference tuning, then RLVR.

```python run
# What one training row looks like at each stage, and which tokens carry loss.
rows = {
    "pretrain":   {"text": "The mitochondria is the powerhouse of the cell."},
    "sft":        {"messages": [{"role": "user", "content": "Summarise: ..."},
                                {"role": "assistant", "content": "A short summary."}]},
    "preference": {"prompt": "Write a haiku about rain",
                   "chosen": "Soft rain on tin roofs / ...", "rejected": "Rain is wet water."},
    "rlvr":       {"prompt": "What is 17*23? Put the answer in \\boxed{}.", "answer": "391"},
}
loss_on = {"pretrain": "every token", "sft": "assistant tokens only",
           "preference": "log-prob of chosen vs rejected", "rlvr": "sampled completions, weighted by reward"}
for stage, row in rows.items():
    print(f"{stage:10s} keys={sorted(row)}  loss on: {loss_on[stage]}")
```

## Why base models need SFT

A base model trained on web text answers "What is the capital of France?" by continuing the document, maybe
with more quiz questions. SFT teaches the *conversation format* and the *role* of the assistant. It is
cheap because the capability is already in the weights; LIMA (Zhou et al., 2023) showed about 1,000 carefully
curated examples can produce a strong assistant ("superficial alignment hypothesis"). The weakness of SFT is that
it only shows good answers. It never shows the model what *not* to do, which is what preference data adds.

## Exercise: identify the stage

Write `stage_of(row)` returning `"preference"` if the row has `chosen` and `rejected`, `"sft"` if it has
`messages` or both `prompt` and `completion`, `"rlvr"` if it has `prompt` and `answer`, `"pretrain"` if it has
only `text`, else `"unknown"`.

```python exercise id=stage
def stage_of(row):
    # TODO
    return "unknown"

rows = [{"text": "abc"}, {"prompt": "p", "completion": "c"}, {"prompt": "p", "chosen": "a", "rejected": "b"},
        {"messages": []}, {"prompt": "2+2", "answer": "4"}, {"label": 1}]
print([stage_of(r) for r in rows])
```

```text expect id=stage
['pretrain', 'sft', 'preference', 'sft', 'rlvr', 'unknown']
```

```python solution id=stage
def stage_of(row):
    k = set(row)
    if {"chosen", "rejected"} <= k:
        return "preference"
    if "messages" in k or {"prompt", "completion"} <= k:
        return "sft"
    if {"prompt", "answer"} <= k:
        return "rlvr"
    if k == {"text"}:
        return "pretrain"
    return "unknown"

rows = [{"text": "abc"}, {"prompt": "p", "completion": "c"}, {"prompt": "p", "chosen": "a", "rejected": "b"},
        {"messages": []}, {"prompt": "2+2", "answer": "4"}, {"label": 1}]
print([stage_of(r) for r in rows])
```

## Interview check

**Q: What is the difference between a base model and an instruct model?**
> A base model is the pretraining output: it predicts the continuation of any document. An instruct (chat) model has additionally been through SFT and usually preference tuning and RL, so it follows the chat template, answers as an assistant, refuses unsafe requests and stops at an end-of-turn token.

**Q: Why does SFT need so little data compared with pretraining?**
> It is transfer learning: knowledge and skills come from pretraining, SFT mostly teaches format and which existing behaviour to use. LIMA showed about 1,000 high-quality examples go a long way. More data helps for narrow skills, but quality matters more than count.

**Q: What does preference tuning add that SFT cannot?**
> Negative signal. SFT only raises the probability of demonstrated answers; it cannot tell the model that one plausible answer is worse than another. Preference data (chosen vs rejected) lets the model lower the probability of bad responses, and it is easier for humans to compare than to write ideal answers.

**Q: Where does continued pretraining fit, and when do you use it?**
> Between pretraining and SFT, on large amounts of raw domain text, with the same next-token loss. Use it when the domain's vocabulary or language is poorly covered (legal corpora in a new language, a niche programming language), and follow it with SFT because it can erode instruction following.

**Q: What is RLVR and why did it matter in 2025?**
> Reinforcement learning with verifiable rewards: the reward is computed by a program (is the final answer right, do the unit tests pass) instead of a learned reward model, so it is hard to hack. DeepSeek-R1 used it with GRPO to train long chain-of-thought reasoning, and it is now a standard final stage for reasoning models.
