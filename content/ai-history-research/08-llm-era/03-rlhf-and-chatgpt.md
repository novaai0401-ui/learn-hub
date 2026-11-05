---
title: RLHF, InstructGPT and ChatGPT (2017 to 2023)
description: Learning from human preferences, the three-stage InstructGPT recipe, a Bradley-Terry reward model trained from scratch, and why ChatGPT changed everything.
minutes: 15
objectives:
  - Describe the SFT, reward model, PPO pipeline
  - Train a Bradley-Terry reward model from preference pairs
  - Explain why ChatGPT's impact was product, not new science
---

## Explain it like I'm 10

A model that has read the whole internet can write anything, including rude or useless answers. How do you teach it to be
helpful? You can't write a rule for "helpful". But people can easily say which of **two** answers is better. So: show
people pairs of answers, record which they prefer, train a **judge** program to predict their choice, then let the model
practise and reward it when the judge likes its answer. That is **RLHF**: reinforcement learning from human feedback.

**Example:** question "how do I boil an egg?". Answer A gives clear steps; answer B rambles about chickens. People pick A.
After thousands of such votes, the judge learns "clear steps good", and the model learns to give clear steps.

Words to know: **reinforcement learning** (RL) means learning by trying things and getting rewards. The **reward model** is
the judge. **Fine-tuning** means extra training on top of a pretrained model.

Now the full adult version.

## The lineage

| Date | Work |
|---|---|
| 2017 | Christiano et al. (OpenAI and DeepMind), *Deep RL from Human Preferences*: learn a reward from pairwise comparisons |
| 2019 to 2020 | Ziegler et al., Stiennon et al.: RLHF for summarisation beats much larger supervised models |
| Mar 2022 | InstructGPT (Ouyang et al.): labellers preferred outputs of the 1.3B RLHF model over 175B GPT-3 |
| 30 Nov 2022 | ChatGPT released as a "research preview"; widely reported to reach 100M users in about two months |
| Dec 2022 | Constitutional AI (Anthropic): AI feedback against written principles (RLAIF) |
| Mar 2023 | GPT-4 |
| May 2023 | DPO (Rafailov et al.): optimise preferences directly, no separate RL loop |

## The InstructGPT recipe

1. **SFT**: fine-tune the pretrained model on human-written demonstrations.
2. **Reward model**: humans rank several outputs per prompt; train a model so `r(chosen) > r(rejected)`, using the
   Bradley-Terry loss `-log sigmoid(r_c - r_r)`.
3. **PPO**: optimise the policy to maximise reward minus a KL penalty that keeps it close to the SFT model (otherwise it
   learns to exploit the reward model, called reward hacking).

## A reward model from scratch

Each answer is described by three features: clarity, correctness, length. Hidden "true" human preference values clarity
and correctness and slightly dislikes length. We only see which of two answers people chose.

```python run
import numpy as np
rng = np.random.default_rng(0)
true_w = np.array([1.5, 2.0, -0.5])
A = rng.normal(0, 1, (300, 3)); B = rng.normal(0, 1, (300, 3))
prefer_A = (A @ true_w + rng.logistic(0, 1, 300)) > (B @ true_w)
chosen = np.where(prefer_A[:, None], A, B); rejected = np.where(prefer_A[:, None], B, A)

w = np.zeros(3)
sig = lambda z: 1 / (1 + np.exp(-z))
for step in range(500):
    margin = (chosen - rejected) @ w
    grad = -((1 - sig(margin))[:, None] * (chosen - rejected)).mean(0)   # d/dw of -log sigmoid(margin)
    w -= 0.5 * grad
loss = -np.log(sig((chosen - rejected) @ w)).mean()
print("learned weights:", np.round(w, 2).tolist(), "loss", round(float(loss), 3))
print("pairwise accuracy:", round(float(((chosen - rejected) @ w > 0).mean()), 3))
```

The reward model recovers the direction of human preference (positive on clarity and correctness, negative on length)
from comparisons alone. The scale is not identifiable exactly, only the ordering matters. Full pipeline with PPO, DPO and
GRPO: [reward models](/learn/fine-tuning/09-rlhf/01-reward-models), [PPO with KL](/learn/fine-tuning/09-rlhf/02-ppo-with-kl-penalty),
[DPO](/learn/fine-tuning/10-preference-optimization/01-dpo).

## Why ChatGPT mattered

The model behind ChatGPT was a GPT-3.5 fine-tuned with RLHF, close to InstructGPT. The science was not new. What was new:
a free, simple chat interface that anyone could use, and a model aligned enough to follow instructions in conversation.
It turned LLMs from a research topic into a mass-market product and triggered the investment wave that still drives the
field. Good interview line: **ChatGPT was a product breakthrough built on a 2017 to 2022 research line.**

## Exercise: the Bradley-Terry probability

The probability the chosen answer wins is `sigmoid(r_c - r_r)`. For reward gaps of -2, 0, 1 and 3, print the probability
and the loss `-log` of it, rounded to 4.

```python exercise id=bt
import math
for gap in [-2, 0, 1, 3]:
    p = 0.0  # TODO: sigmoid(gap)
    print(gap, round(p, 4), round(-math.log(p), 4) if p > 0 else None)
```

```python solution id=bt
import math
for gap in [-2, 0, 1, 3]:
    p = 1 / (1 + math.exp(-gap))
    print(gap, round(p, 4), round(-math.log(p), 4) if p > 0 else None)
```

```text expect id=bt
-2 0.1192 2.1269
0 0.5 0.6931
1 0.7311 0.3133
3 0.9526 0.0486
```

At gap 0, p = 0.5 and loss = ln 2 = 0.6931: the reward model cannot tell the answers apart.

## Interview check

**Q: Walk through RLHF.**
> SFT on demonstrations; train a reward model on human pairwise preferences with a Bradley-Terry loss; then optimise the policy with PPO to maximise reward minus a KL penalty to the SFT model.

**Q: Why the KL penalty?**
> Without it the policy drifts to outputs that exploit the reward model's errors (reward hacking) and loses fluency; the KL keeps it near the distribution where the reward model is accurate.

**Q: What did InstructGPT show?**
> Labellers preferred a 1.3B RLHF model to the 175B base GPT-3, so alignment to intent mattered more than raw size for usefulness.

**Q: What is DPO and why did it spread?**
> Direct Preference Optimization turns the RLHF objective into a classification loss on preference pairs, removing the separate reward model and PPO loop; it is simpler and more stable, so many open models adopted it.

**Q: Was ChatGPT a scientific breakthrough?**
> Mostly a product one: an RLHF-tuned GPT-3.5 in a free chat interface. Its impact was adoption and investment, which then funded the research that followed.
