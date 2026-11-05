---
title: Reward models and the Bradley–Terry loss
description: Turn pairwise human preferences into a scalar reward with the Bradley–Terry model, implement and train a reward model in numpy, and see its failure modes.
minutes: 16
objectives:
  - Derive the Bradley–Terry likelihood and its loss and gradient
  - Train a reward model on pairwise preferences and measure accuracy
  - Explain reward shift invariance, label noise and length bias
---

## Explain it like I'm 10

People find it hard to give an answer a score like "7 out of 10", but easy to say "this answer is better than that one". A reward model learns from many of these "A beats B" choices and turns them into a single score for any answer. That score is later used to train the assistant.

Think of a cooking contest judged only by side-by-side tastings. After hundreds of pairs, you can work out a ranking for every dish. That ranking is what the reward model learns.

Tiny example: if answer A scores 2 and answer B scores 0, the model says A wins about 88 times in 100. If both score 0, it is a coin flip, 50 in 100. Only the gap matters: adding 10 to both changes nothing.

Where the picture stops working: if judges secretly prefer longer dishes, the reward model learns "longer is better", even when that is not what anyone wants.

Words to know:
- **Reward model**: a model that gives an answer a single score.
- **Preference pair**: one prompt with a chosen (better) and rejected (worse) answer.
- **Bradley-Terry model**: a formula turning a score gap into a probability of winning.
- **Sigmoid**: an S-shaped curve squeezing any number into a value between 0 and 1.
- **Shift invariance**: adding the same amount to all scores changes no outcome.
- **RLHF**: reinforcement learning from human feedback, which uses this reward model.

## From comparisons to a score

Humans are inconsistent at giving absolute scores ("7 out of 10") but fairly reliable at **comparisons** ("A is
better than B"). RLHF collects comparisons and fits a reward model `r_φ(x, y)` that assigns a scalar to a response.
The **Bradley–Terry** model (1952) says:

```
P(y_w ≻ y_l | x) = σ(r(x, y_w) − r(x, y_l))          σ(z) = 1 / (1 + e^{-z})

loss = −log σ(r_w − r_l)                              (negative log-likelihood of the observed preference)
∂loss/∂r_w = −(1 − σ(r_w − r_l)) = −σ(r_l − r_w)      ∂loss/∂r_l = +σ(r_l − r_w)
```

The gradient is large when the model ranks the pair wrongly and vanishes when the margin is already large. In
practice the reward model is the SFT model with its LM head replaced by a scalar head (`AutoModelForSequenceClassification`
with `num_labels=1`), read at the last token.

Properties to remember:

* **Shift invariance**: adding a constant to every reward changes nothing. Rewards are only meaningful as differences.
  TRL's `RewardConfig(center_rewards_coefficient=0.01)` adds a small penalty to keep rewards centred at zero.
* Accuracy on held-out pairs is the main metric; human agreement on such data is often only 65 to 80 %, which caps it.
* With more than two responses ranked, InstructGPT used all `K choose 2` pairs from each ranking.

## A reward model in numpy

Each response is described by features; a hidden "true" preference generates noisy labels; we fit a linear reward
`r = w · f` by gradient descent on the Bradley–Terry loss.

```python run
import numpy as np
rng = np.random.default_rng(0)
FEATURES = ["correct", "helpful", "polite", "length", "hedging"]
true_w = np.array([3.0, 1.5, 0.5, 0.0, -1.0])           # what annotators actually value

def sample_pairs(n):
    A = rng.normal(size=(n, 5)); B = rng.normal(size=(n, 5))
    p_a = 1 / (1 + np.exp(-(A - B) @ true_w))
    a_wins = rng.random(n) < p_a                         # noisy labels drawn from Bradley-Terry
    W = np.where(a_wins[:, None], A, B); L = np.where(a_wins[:, None], B, A)
    return W, L

def bt_loss_grad(w, W, L):
    margin = (W - L) @ w
    loss = np.mean(np.logaddexp(0, -margin))             # -log sigmoid(margin), numerically stable
    coef = -1 / (1 + np.exp(margin))                     # d loss / d margin = -sigmoid(-margin)
    grad = ((W - L) * coef[:, None]).mean(0)
    return loss, grad

Wtr, Ltr = sample_pairs(2000); Wte, Lte = sample_pairs(1000)
w = np.zeros(5)
for step in range(300):
    loss, g = bt_loss_grad(w, Wtr, Ltr)
    w -= 0.5 * g
acc = np.mean((Wte - Lte) @ w > 0)
print("train loss", round(loss, 4), " held-out accuracy", round(float(acc), 3))
print("learned w", np.round(w, 2).tolist())
print("ceiling: accuracy of the true reward on the same noisy labels", round(float(np.mean((Wte - Lte) @ true_w > 0)), 3))
```

The learned weights recover the direction of the true preference. The accuracy ceiling is below 100 % because the
labels themselves are noisy: a reward model can only be as consistent as its annotators. (Here the learned model
even edges past the true reward on this finite test sample, 0.886 vs 0.881: that is sampling noise, not a better
model. Differences of half a point on 1,000 pairs mean nothing.)

## Failure modes

* **Spurious features**: if annotators slightly prefer longer answers, the reward model learns "length is good", and
  RL then produces ever-longer answers (length hacking, next lesson).
* **Distribution shift**: the reward model was trained on SFT-model outputs; as the policy changes, it is scored on
  responses unlike anything seen, where the reward is unreliable.
* **Over-optimisation**: Gao et al. (2022) showed the true (gold) reward first rises then falls as the policy
  optimises the proxy reward harder; the KL penalty controls how far it can go.

## The real code

```python
from datasets import load_dataset
from trl import RewardConfig, RewardTrainer

trainer = RewardTrainer(
    model="Qwen/Qwen3-0.6B",                 # loaded as AutoModelForSequenceClassification(num_labels=1)
    args=RewardConfig(output_dir="qwen3-rm", center_rewards_coefficient=0.01, max_length=1024),
    train_dataset=load_dataset("trl-lib/ultrafeedback_binarized", split="train"),  # chosen / rejected
)
trainer.train()                              # logs accuracy, margin, mean/min/max reward
```

## Exercise: the Bradley–Terry loss by hand

For reward pairs `(r_w, r_l)` = `(2.0, 0.0)`, `(0.0, 0.0)`, `(-1.0, 1.0)`, print the loss `−log σ(r_w − r_l)` and the
gradient with respect to `r_w`, both rounded to 4 decimals.

```python exercise id=bt
import math
for rw, rl in [(2.0, 0.0), (0.0, 0.0), (-1.0, 1.0)]:
    # TODO
    print(0.0, 0.0)
```

```text expect id=bt
0.1269 -0.1192
0.6931 -0.5
2.1269 -0.8808
```

```python solution id=bt
import math
for rw, rl in [(2.0, 0.0), (0.0, 0.0), (-1.0, 1.0)]:
    m = rw - rl
    sig = 1 / (1 + math.exp(-m))
    print(round(-math.log(sig), 4), round(-(1 - sig), 4))
```

Check by hand: equal rewards give `log 2 ≈ 0.6931` and gradient `−0.5`; a wrong ranking by 2 gives `log(1 + e²) ≈ 2.1269`.

## Interview check

**Q: Write the reward model loss and explain it.**
> L = −log σ(r(x, y_w) − r(x, y_l)). It is the negative log-likelihood of the observed preference under the Bradley–Terry model, which says the probability of preferring y_w is the sigmoid of the reward difference. It is logistic regression on reward differences.

**Q: Why train on comparisons rather than absolute scores?**
> Comparisons are easier and more consistent for annotators; absolute scales drift between people and over time. Bradley–Terry turns comparisons into a consistent scalar up to an additive constant.

**Q: Your reward model has 72 % accuracy on held-out pairs. Is that bad?**
> Not necessarily. Compare to inter-annotator agreement on the same data; if humans agree 75 % of the time, 72 % is near the ceiling. Check calibration and per-category accuracy (safety, coding, long answers) and bias (length).

**Q: What architecture is a reward model?**
> Usually the SFT model (same tokenizer and template) with the LM head replaced by a linear scalar head, reading the hidden state at the final token. Starting from the SFT model gives it the same understanding of the responses the policy produces.

**Q: Why are rewards only meaningful as differences?**
> The loss depends only on r_w − r_l, so adding a constant to all rewards gives the same loss. Absolute values drift; that is why rewards are normalised or centred before RL, and why PPO uses advantages relative to a baseline.
