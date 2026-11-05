---
title: GRPO and RL with verifiable rewards
description: How reasoning models are trained with programmatic rewards, GRPO's group-relative advantages instead of a value model, its loss and KL term, simulated on arithmetic problems, plus the real TRL GRPOTrainer code.
minutes: 18
objectives:
  - Write verifiable reward functions for format and correctness
  - Compute GRPO advantages and the clipped policy loss
  - Simulate GRPO improving a policy and explain DAPO / Dr. GRPO tweaks
---

## Explain it like I'm 10

For maths or code, you do not need a person or a reward model to judge an answer: a program can check it. That is RL with verifiable rewards. GRPO is a popular way to train with it: ask the model the same question several times, check every answer, and push it toward the answers that beat the group's average.

Think of a class doing the same sum. The teacher marks each answer right or wrong, then praises the students who did better than the class average and nudges the rest. If everyone got it right, or everyone wrong, there is nothing to learn from that sum, so the teacher picks questions that are neither too easy nor too hard.

Tiny example: 4 tries score 1, 0, 1, 0. The average is 0.5, so the right answers get pushed up and the wrong ones pushed down. If all 4 score 1, every answer is just average and nothing changes.

Words to know:
- **RLVR**: reinforcement learning where a program checks correctness.
- **Verifier**: the program that checks an answer, such as matching a number or running tests.
- **GRPO**: group relative policy optimization; uses the group average as the baseline.
- **Baseline**: the "expected" score each answer is compared with.
- **Value model**: a learned baseline that GRPO does not need.
- **RLOO**: like GRPO, but compares each answer with the average of the others.
- **Chain of thought**: the step-by-step reasoning a model writes before its final answer.

## RL with verifiable rewards (RLVR)

For maths, code, structured extraction and many tool-use tasks the reward does not need a learned model: a **program**
can check the answer (exact match of a final number, unit tests pass, JSON validates). Programmatic rewards are cheap,
precise and much harder to hack than a learned reward model. Tülu 3 named the approach RLVR; DeepSeek-R1 (2025)
showed that RL with rule-based accuracy and format rewards, starting from a base model ("R1-Zero"), produces long chains
of thought, self-verification and large gains on maths and coding benchmarks.

## GRPO (Group Relative Policy Optimization)

Introduced in DeepSeekMath (Shao et al., 2024). For each prompt, sample a **group** of G completions, score them, and
use the group itself as the baseline:

```
A_i = (r_i − mean(r_1..r_G)) / std(r_1..r_G)            (same advantage for every token of completion i)

L = −(1/G) Σ_i (1/|o_i|) Σ_t min( ρ_{i,t} A_i, clip(ρ_{i,t}, 1−ε, 1+ε) A_i )  +  β · KL(π_θ ‖ π_ref)
ρ_{i,t} = π_θ(o_{i,t} | q, o_{i,<t}) / π_old(o_{i,t} | q, o_{i,<t})
```

* **No value model**: the group mean replaces the learned baseline, saving a whole network and its training.
* If every completion in a group gets the same reward (all right or all wrong), all advantages are 0 and the prompt
  contributes **no gradient**: curricula and filtering keep prompts at a difficulty where some but not all samples succeed.
* Variants: **Dr. GRPO** removes the std normalisation and the per-sequence length normalisation, which bias toward
  long wrong answers; **DAPO** uses token-level normalisation, asymmetric "clip-higher", dynamic sampling of informative
  groups and overlong-response shaping. TRL's `GRPOConfig` defaults (v1.x): `num_generations=8`, `beta=0.0` (no KL term,
  so no reference model is loaded), `loss_type="dapo"`, `epsilon=0.2`, `scale_rewards="group"`.

## Reward functions

```python run
import re

def format_reward(completion):
    return 1.0 if re.fullmatch(r"(?s)<think>.+</think>\s*\\boxed\{[^}]*\}", completion.strip()) else 0.0

def accuracy_reward(completion, answer):
    m = re.search(r"\\boxed\{([^}]*)\}", completion)
    return 1.0 if m and m.group(1).strip() == answer else 0.0

group = ["<think>17*23 = 17*20 + 17*3 = 340 + 51</think> \\boxed{391}",
         "<think>guess</think> \\boxed{381}",
         "The answer is 391",
         "<think>23*17 = 391</think>\\boxed{391}"]
rewards = [accuracy_reward(c, "391") + 0.2 * format_reward(c) for c in group]
mean = sum(rewards) / len(rewards)
std = (sum((r - mean) ** 2 for r in rewards) / len(rewards)) ** 0.5
print("rewards   ", rewards)
print("advantages", [round((r - mean) / std, 3) for r in rewards])
```

The third completion has the right number but no `\boxed{}`, so the verifier gives it nothing: verifiers are strict,
and the format reward teaches the model the format the verifier needs.

## Simulation: GRPO on a strategy policy

The "policy" chooses among strategies for multiplication problems; each strategy has a success probability that depends
on problem difficulty. GRPO with groups of 8 learns to prefer the strategy that is actually correct more often.

```python run
import numpy as np
rng = np.random.default_rng(0)
strategies = ["answer immediately", "short reasoning", "step-by-step with check"]
success = {"easy": np.array([0.7, 0.85, 0.95]), "hard": np.array([0.1, 0.35, 0.7])}

def softmax(z):
    e = np.exp(z - z.max()); return e / e.sum()

logits = np.array([1.5, 0.5, 0.0])                    # the base model prefers answering immediately
def accuracy(logits):
    p = softmax(logits)
    return 0.5 * (p @ success["easy"]) + 0.5 * (p @ success["hard"])

print("before: p =", np.round(softmax(logits), 2).tolist(), " accuracy", round(float(accuracy(logits)), 3))
G, lr, skipped = 8, 0.5, 0
for step in range(150):
    level = "easy" if step % 2 == 0 else "hard"
    p = softmax(logits)
    picks = rng.choice(3, size=G, p=p)
    r = (rng.random(G) < success[level][picks]).astype(float)       # verifiable 0/1 reward
    if r.std() == 0:
        skipped += 1                                                 # all same: zero advantage, no signal
        continue
    adv = (r - r.mean()) / r.std()
    g = np.zeros(3)
    for k, a in zip(picks, adv):                                     # on-policy single epoch: ratio = 1, no clipping
        g += a * (np.eye(3)[k] - p)
    logits += lr * g / G
print("after:  p =", np.round(softmax(logits), 2).tolist(), " accuracy", round(float(accuracy(logits)), 3))
print("groups with zero signal:", skipped, "of 150")
```

Simplifications: a real policy is a language model whose "strategy" is the generated chain of thought; ratios and
clipping matter when several gradient steps reuse the same samples; the KL term (if β > 0) needs reference log-probs.

## RLOO, online DPO and the current TRL trainer map

GRPO is one member of a family of critic-free policy-gradient methods. **RLOO** (REINFORCE Leave-One-Out; Ahmadian et
al., 2024, "Back to Basics") also samples k completions per prompt but uses, for completion i, the mean reward of the
**other** k − 1 completions as its baseline: `A_i = r_i − mean_{j≠i}(r_j) = k/(k−1) · (r_i − mean(r))`. That baseline
does not depend on `r_i`, so the gradient estimate stays unbiased, and there is no std division (which avoids the
difficulty bias Dr. GRPO criticises). **Online DPO** applies the DPO loss to pairs the current policy just sampled and a
judge or reward model ranked, which fixes DPO's off-policy weakness from the previous lessons.

```python run
import numpy as np
def grpo_adv(r):
    r = np.asarray(r, float); s = r.std()
    return np.zeros_like(r) if s == 0 else (r - r.mean()) / s
def rloo_adv(r):
    r = np.asarray(r, float); k = len(r)
    return r - (r.sum() - r) / (k - 1)            # leave-one-out baseline
for group in [[1, 0, 0, 0], [1, 0, 1, 0], [0.9, 0.2, 0.4, 0.5]]:
    print(group, "GRPO", np.round(grpo_adv(group), 3).tolist(), " RLOO", np.round(rloo_adv(group), 3).tolist())
```

Compare the first two groups. A correct answer earns the same reward 1 in both. GRPO gives the lone success in the
hard group `[1, 0, 0, 0]` an advantage of 1.732, but each success in the balanced group `[1, 0, 1, 0]` only 1.0. Dividing
by the group std up-weights prompts whose rewards barely vary (very hard or very easy ones). RLOO's advantages are the
plain reward gap to the other samples' mean, 1.0 and 0.667, with no std rescaling. That is the "difficulty bias"
Dr. GRPO removes, and the reason TRL exposes `scale_rewards` ("group", "batch" or "none").

Where these live in TRL 1.16 (October 2026), because interviewers ask "what would you actually run?":

| Stable (`from trl import ...`) | Experimental (`trl.experimental.*`, API may change) | Gone |
|---|---|---|
| `SFTTrainer`, `DPOTrainer`, `KTOTrainer`, `RewardTrainer`, `GRPOTrainer`, `RLOOTrainer`, `DistillationTrainer` | `ORPOTrainer`, `CPOTrainer`, `OnlineDPOTrainer`, `GKDTrainer`, `AsyncGRPOTrainer` and others | `PPOTrainer` / `PPOConfig` (removed in v1.13; use GRPO/RLOO, or OpenRLHF / verl for PPO) |

## The real code

```python
# accelerate launch train_grpo.py
import re
from datasets import load_dataset
from trl import GRPOConfig, GRPOTrainer

def accuracy(completions, solution, **kwargs):       # extra dataset columns arrive as keyword arguments
    out = []
    for c, sol in zip(completions, solution):
        text = c[0]["content"] if isinstance(c, list) else c   # conversational datasets give message lists
        m = re.search(r"\\boxed\{(.*?)\}", text)
        out.append(1.0 if m and m.group(1).strip() == str(sol).strip() else 0.0)
    return out

trainer = GRPOTrainer(
    model="Qwen/Qwen2.5-0.5B-Instruct",
    reward_funcs=[accuracy],                          # also: trl.rewards.accuracy_reward, or a reward model id
    args=GRPOConfig(output_dir="qwen-grpo", num_generations=8, max_completion_length=512,
                    learning_rate=1e-6, beta=0.0, use_vllm=True),   # vLLM for fast generation
    train_dataset=load_dataset("trl-lib/DeepMath-103K", split="train"),
)
trainer.train()
```

## Exercise: group advantages

Write `grpo_advantages(rewards, scale=True)` returning `(r − mean)/std` (population std) when `scale` is true, or `r − mean`
(Dr. GRPO style) when false; return all zeros if every reward is equal. Print both for the two groups, rounded to 3 decimals.

```python exercise id=adv
import numpy as np

def grpo_advantages(rewards, scale=True):
    r = np.asarray(rewards, dtype=float)
    # TODO
    return np.zeros_like(r)

for group in [[1, 0, 0, 1, 1, 0, 0, 0], [1, 1, 1, 1]]:
    print(np.round(grpo_advantages(group), 3).tolist(), np.round(grpo_advantages(group, scale=False), 3).tolist())
```

```text expect id=adv
[1.291, -0.775, -0.775, 1.291, 1.291, -0.775, -0.775, -0.775] [0.625, -0.375, -0.375, 0.625, 0.625, -0.375, -0.375, -0.375]
[0.0, 0.0, 0.0, 0.0] [0.0, 0.0, 0.0, 0.0]
```

```python solution id=adv
import numpy as np

def grpo_advantages(rewards, scale=True):
    r = np.asarray(rewards, dtype=float)
    if r.std() == 0:
        return np.zeros_like(r)
    a = r - r.mean()
    return a / r.std() if scale else a

for group in [[1, 0, 0, 1, 1, 0, 0, 0], [1, 1, 1, 1]]:
    print(np.round(grpo_advantages(group), 3).tolist(), np.round(grpo_advantages(group, scale=False), 3).tolist())
```

## Interview check

**Q: How does GRPO differ from PPO?**
> GRPO drops the value model: it samples a group of completions per prompt and uses the group's mean (and std) reward as the baseline for advantages. Everything else, ratio clipping and an optional KL to a reference, is PPO-like. It saves memory and avoids training a critic, which is hard for long reasoning sequences.

**Q: What is RLVR and why is it attractive?**
> Reinforcement learning where rewards come from programmatic verifiers (exact answers, unit tests, schema validation). Rewards are precise and cheap and much harder to hack than learned reward models, so you can optimise hard for a long time; it is how reasoning models learn long chains of thought.

**Q: What happens if all G samples for a prompt get reward 1?**
> All advantages are zero, so the prompt gives no learning signal and wastes generation compute. Filter prompts that are too easy or too hard (dynamic sampling in DAPO), or use a curriculum.

**Q: What are known biases of the original GRPO loss?**
> Dividing by each sequence's length and by the group's reward std biases optimisation: long incorrect responses are penalised less per token, and low-variance (very easy or very hard) prompts get up-weighted. Dr. GRPO removes both normalisations; DAPO uses token-level normalisation and other fixes.

**Q: Can RLVR reward be hacked?**
> Yes, if the verifier is weak: answering in a format that the regex accepts, special-casing tests, printing expected outputs, or exploiting timeouts. Use strict parsers, hidden tests, sandboxing, and monitor samples, not only the reward curve.
