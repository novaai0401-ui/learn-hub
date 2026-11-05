---
title: Kinds of learning
description: Supervised, unsupervised, self-supervised and reinforcement learning, what signal each learns from, and where LLMs fit.
minutes: 12
objectives:
  - Name the four main learning paradigms and their training signal
  - Classify a problem as regression, classification, clustering or another task
  - Explain why self-supervised learning powers LLMs
---

## Explain it like I'm 10

Computers can learn in a few ways, and the difference is what kind of hint they get. Knowing which one fits tells you what data to collect.

- **Supervised**: homework with the answer key. Each picture comes labelled "cat" or "dog".
- **Unsupervised**: sorting a box of mixed buttons into piles by colour and size, with nobody naming the piles.
- **Self-supervised**: a fill-in-the-blank game you make yourself. Cover a word in "the cat sat on the ___" and guess it. The sentence is its own answer key, which is how chatbots learn from huge amounts of text.
- **Reinforcement**: a puppy learning tricks. It tries something, gets a treat or not, and slowly learns what earns treats.

Tiny example: three sweet machines pay out sometimes. By trying each and counting your sweets, you discover machine 3 pays best.

Where the picture stops working: real learners often get their "treat" long after the action that earned it, which makes learning much harder than the puppy suggests.

Words to know:

- **Label**: the correct answer attached to an example.
- **Regression / classification**: predicting a number, or a category.
- **Clustering**: grouping similar things with no labels.
- **Reward**: a score the world gives after an action.
- **Policy**: the learner's rule for choosing actions.
- **Token**: a small piece of text, roughly a word.

## What is the training signal?

| Paradigm | Data | Signal | Examples |
|---|---|---|---|
| **Supervised** | pairs `(x, y)` | the label `y` | house price (regression), spam or not (classification) |
| **Unsupervised** | only `x` | structure in `x` itself | customer segments (clustering), PCA, anomaly detection |
| **Self-supervised** | only `x` | labels **made from x** (hide part, predict it) | next-token prediction (GPT), masked words (BERT), contrastive images |
| **Reinforcement** | an environment | a scalar **reward** after actions | game playing, robotics, RLHF for chat models |
| Semi-supervised | few labels, lots unlabelled | both | pseudo-labelling |

**Regression** predicts a number. **Classification** predicts a category (binary or multi-class;
multi-label when several can be true at once).

## Self-supervised: free labels from raw text

The trick behind every LLM: take raw text and turn it into supervised pairs automatically.

```python run
text = "the cat sat on the mat"
tokens = text.split()
context = 2
pairs = [(tokens[i - context:i], tokens[i]) for i in range(context, len(tokens))]
for ctx, target in pairs:
    print(ctx, "->", target)
print("labelled examples made from 1 sentence:", len(pairs))
```

No human labelled anything, yet we have a supervised dataset. Do this over trillions of tokens and
you get a pretrained language model.

## Reinforcement learning in one loop

The agent sees a state, takes an action, gets a reward, and updates its policy to get more reward.
The signal is delayed and sparse, so RL is much less sample-efficient than supervised learning.

```python run
import numpy as np
# A 3-armed bandit: the simplest RL problem. Epsilon-greedy learns which arm pays most.
rng = np.random.default_rng(0)
true_p = np.array([0.2, 0.5, 0.8])
Q = np.zeros(3); N = np.zeros(3)
for t in range(2000):
    a = rng.integers(3) if rng.random() < 0.1 else int(np.argmax(Q))
    r = float(rng.random() < true_p[a])
    N[a] += 1
    Q[a] += (r - Q[a]) / N[a]      # running average of reward
print("estimated values:", np.round(Q, 2))
print("best arm:", int(np.argmax(Q)))
```

## Exercise: name the paradigm

For each problem print the paradigm: `supervised`, `unsupervised`, `self-supervised` or `reinforcement`.

```python exercise id=paradigm
problems = {
    "predict tomorrow's sales from labelled history": "",
    "group users by behaviour with no labels": "",
    "predict the masked word in a sentence": "",
    "learn to play a game from win/lose rewards": "",
}
# TODO: fill each value
for k, v in problems.items():
    print(v)
```

```text expect id=paradigm
supervised
unsupervised
self-supervised
reinforcement
```
```python solution id=paradigm
problems = {
    "predict tomorrow's sales from labelled history": "supervised",
    "group users by behaviour with no labels": "unsupervised",
    "predict the masked word in a sentence": "self-supervised",
    "learn to play a game from win/lose rewards": "reinforcement",
}
for k, v in problems.items():
    print(v)
```

## Interview check

**Q: Is next-token prediction supervised or unsupervised?**
> Self-supervised: the labels (next tokens) come from the data itself, but the training objective is an ordinary supervised cross-entropy loss. Some people call it unsupervised pretraining; the precise answer is self-supervised.

**Q: Regression vs classification?**
> Regression predicts a continuous value (usually trained with MSE); classification predicts a discrete class (trained with cross-entropy, outputs probabilities). Logistic regression is a classifier despite its name.

**Q: Multi-class vs multi-label?**
> Multi-class: exactly one of K classes, softmax over K logits with categorical cross-entropy. Multi-label: any subset can be true, independent sigmoid per label with binary cross-entropy each.

**Q: Why is RL harder than supervised learning?**
> The reward is a single scalar, often delayed, so credit assignment is hard; the data distribution depends on the policy (non-stationary); and the agent must trade off exploration and exploitation. It needs many more samples.

**Q: Where does RL show up in LLMs?**
> In post-training: RLHF (reward model plus PPO), and newer methods like DPO (which removes the explicit RL loop) and RL with verifiable rewards for reasoning. Pretraining itself is self-supervised.
