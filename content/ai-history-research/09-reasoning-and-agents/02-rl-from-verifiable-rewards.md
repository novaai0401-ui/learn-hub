---
title: RL from verifiable rewards (RLVR)
description: Replacing the learned reward model with a checker, group-relative advantages (GRPO), and a tiny policy that learns a skill from pass/fail signals alone.
minutes: 14
objectives:
  - Explain RLVR and why it avoids some reward hacking
  - Compute GRPO-style group-normalised advantages
  - Train a toy policy with REINFORCE and a verifier
---

## Explain it like I'm 10

In RLHF a judge program guesses what people like, and the model can trick the judge. For maths and code there is
something better: you can simply **check** the answer. Is 17 x 24 = 408? A calculator says yes or no. Does the code pass
the tests? Run them. A checker that cannot be fooled by nice wording is a **verifier**, and training with its yes/no
signal is **RL from verifiable rewards** (RLVR).

**Example:** the model tries a problem 8 times. 3 attempts are right. The model is nudged to make the right attempts more
likely and the wrong ones less likely. Repeat on thousands of problems.

**Policy** is the RL word for "the model's way of choosing what to do". **Advantage** means "how much better than usual was
this attempt".

Now the full adult version.

## The recipe

1. Take a prompt with a checkable answer (maths with a known result, code with unit tests, puzzles).
2. Sample a **group** of G completions from the current policy.
3. Score each with the verifier: reward 1 if correct (often plus a format reward), else 0.
4. **GRPO** (Group Relative Policy Optimization, from DeepSeekMath, 2024): advantage of each sample = (reward - group
   mean) / group std. No value network needed.
5. Increase the log-probability of above-average samples and decrease below-average ones, with clipping and often a KL
   term to a reference model.

Because the reward checks the result, a fluent wrong answer gets nothing, unlike a learned reward model. Reward hacking
still happens, through weak verifiers: tests that can be special-cased, answer extractors that accept sloppy formats.
Full derivation: [GRPO and RLVR](/learn/fine-tuning/10-preference-optimization/03-grpo-and-rlvr).

## A toy policy that learns to add

The "model" picks one of 5 strategies for adding two digits. Only strategy 2 is correct. It never sees the right answer,
only pass/fail from the verifier.

```python run
import numpy as np
rng = np.random.default_rng(0)
strategies = [lambda a, b: a - b, lambda a, b: a * b, lambda a, b: a + b, lambda a, b: a, lambda a, b: b + 1]
logits = np.zeros(5)
G = 8
for step in range(60):
    a, b = rng.integers(0, 10, 2)
    p = np.exp(logits) / np.exp(logits).sum()
    picks = rng.choice(5, size=G, p=p)
    rewards = np.array([float(strategies[k](a, b) == a + b) for k in picks])   # the verifier
    if step % 15 == 0:
        print(step, np.round(p, 2).tolist())
    if rewards.std() == 0:
        continue                       # no learning signal when all pass or all fail
    adv = (rewards - rewards.mean()) / rewards.std()
    for k, A in zip(picks, adv):       # REINFORCE: grad of log p_k is onehot(k) - p
        logits += 0.1 * A * (np.eye(5)[k] - p)
print("final", np.round(np.exp(logits) / np.exp(logits).sum(), 2).tolist())
```

Probability mass moves to the correct strategy. Two real-world properties show up even here: groups where every sample
passes or fails give **zero signal** (so curricula aim for problems the model solves sometimes), and a strategy that is
accidentally right on some inputs (here `a * b` when a = b = 2, or `a` when b = 0) gets credit too. That is a weak-verifier
leak in miniature.

## Exercise: group-relative advantages

For a group of rewards `[1, 0, 0, 1, 0, 0, 0, 0]`, compute GRPO advantages `(r - mean) / std` (population std) rounded to
4, and print the advantages for one correct and one wrong sample.

```python exercise id=grpo-adv
import numpy as np
r = np.array([1, 0, 0, 1, 0, 0, 0, 0], dtype=float)
adv = np.zeros_like(r)  # TODO
print(round(float(adv[0]), 4), round(float(adv[1]), 4), abs(round(float(adv.sum()), 4)))
```

```python solution id=grpo-adv
import numpy as np
r = np.array([1, 0, 0, 1, 0, 0, 0, 0], dtype=float)
adv = (r - r.mean()) / r.std()
print(round(float(adv[0]), 4), round(float(adv[1]), 4), abs(round(float(adv.sum()), 4)))
```

```text expect id=grpo-adv
1.7321 -0.5774 0.0
```

By hand: mean 0.25, std sqrt(0.25 x 0.75) = 0.433; correct samples get 0.75 / 0.433 = 1.7321, wrong ones -0.5774. The
advantages sum to zero. Rare successes get big positive advantages, which is why RLVR learns fast once the model
occasionally succeeds.

## Interview check

**Q: What is RLVR?**
> Reinforcement learning where the reward comes from a programmatic check of the output (correct maths answer, passing tests) instead of a learned reward model. It drove the 2024 to 2025 reasoning models.

**Q: How does GRPO differ from PPO?**
> GRPO drops the learned value function: it samples a group of completions per prompt and uses the group-normalised reward as each sample's advantage, which saves memory and works well with binary rewards.

**Q: Can RLVR be reward-hacked?**
> Yes, through the verifier: tests that can be special-cased, lenient answer parsing, or tasks where the right answer can be guessed. Strong, hidden test suites and format checks reduce it.

**Q: Why do all-pass or all-fail groups not help?**
> Their rewards have zero variance, so every advantage is zero. Training data is often filtered to problems of intermediate difficulty for the current model.

**Q: Does RLVR teach new abilities?**
> Debated. Some 2025 work found RL mainly raises pass@1 by concentrating probability on solutions the base model could already sample (base models catch up at large pass@k); others report gains beyond that with longer training. Say it is open.
