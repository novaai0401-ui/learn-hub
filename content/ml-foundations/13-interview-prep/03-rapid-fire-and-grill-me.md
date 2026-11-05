---
title: Rapid-fire drill and a grill-me mock round
description: Fifty one-line questions across the whole track, predict-the-output drills, and a mock interview where every answer triggers a harder follow-up.
minutes: 30
objectives:
  - Answer core ML questions in one or two sentences
  - Predict numeric outcomes without running code
  - Survive three levels of follow-up on a single topic
---

## Explain it like I'm 10

This page is practice under pressure: fifty quick questions to answer in a sentence, "guess what this code prints" puzzles, and a mock interview where each answer leads to a harder follow-up.

Story: times tables. Knowing 7 times 8 is 56 instantly frees your brain for the harder problem. The rapid-fire table builds that instant recall for machine learning, such as "starting loss for 10 classes is about 2.30".

The "grill me" round is a curious child who keeps asking "but why?". You explain Adam; they ask why weight decay works badly with it; then what to do when training is unstable in low precision. Each level tests understanding, not memory.

When stuck, do not bluff: say what you know, reason aloud with a small example, and say how you would check.

Tiny example: guessing evenly among 1,000 classes gives a loss of the log of 1,000, about 6.91. A convolution with 16 inputs, 32 outputs and a 5-by-5 window has 32 x (16 x 25 + 1) = 12,832 parameters.

Words to know:

- **Rapid fire**: one- or two-sentence answers.
- **Follow-up**: a deeper question built on your last answer.
- **Loss at initialization**: the loss of a model that knows nothing yet.
- **He initialization**: a starting-weight rule for ReLU networks.
- **Sanity check**: a fast test, like overfitting one tiny batch.
- **Trade-off**: what a choice gains and what it gives up.

## Rapid fire

Cover the answer column, say yours, then check.

| # | Question | Answer |
|---|---|---|
| 1 | Loss at init for 10 balanced classes? | ln 10 ≈ 2.30 |
| 2 | MSE's optimal constant prediction? | the mean (MAE: the median) |
| 3 | Gradient of MSE wrt w? | (2/n) Xᵀ(Xw - y) |
| 4 | Gradient of BCE wrt the logit? | p - y |
| 5 | Max derivative of sigmoid? | 0.25 at 0 |
| 6 | He init variance? | 2 / fan_in |
| 7 | Xavier variance? | 2 / (fan_in + fan_out) |
| 8 | Why subtract max in softmax? | avoid overflow; softmax is shift invariant |
| 9 | Adam defaults? | lr 1e-3, β₁ 0.9, β₂ 0.999, ε 1e-8 |
| 10 | AdamW vs Adam + L2? | AdamW decouples decay from the adaptive scaling |
| 11 | Stability limit for GD on a quadratic? | η < 2/λ_max |
| 12 | Why warmup? | unstable early gradients and Adam statistics |
| 13 | Linear scaling rule? | batch x k, LR x k (with warmup) |
| 14 | Effect of a too-high LR? | oscillation or divergence, NaN |
| 15 | Fraction of distinct rows in a bootstrap? | about 63.2% |
| 16 | RF max_features default (classification)? | sqrt(d) |
| 17 | Does a forest overfit with more trees? | no, it plateaus |
| 18 | Boosting fits what each round? | negative gradient of the loss |
| 19 | Do trees need scaling? | no |
| 20 | k-NN with k = 1 train error? | 0 (without duplicates conflicting) |
| 21 | Kernel trick needs? | the algorithm uses only dot products |
| 22 | Large γ in RBF SVM? | wiggly boundary, overfit |
| 23 | Naive Bayes assumption? | conditional independence given the class |
| 24 | Why Laplace smoothing? | unseen words give zero probability |
| 25 | k-means objective? | within-cluster sum of squares (inertia) |
| 26 | PCA components are? | eigenvectors of the covariance (right singular vectors) |
| 27 | Must you scale before PCA? | yes, if units differ |
| 28 | AUC meaning? | P(score of random positive > random negative) |
| 29 | Metric for 0.1% fraud? | PR-AUC, recall at fixed precision |
| 30 | F1 is which mean? | harmonic |
| 31 | Micro-F1 for single-label multi-class equals? | accuracy |
| 32 | Calibration fix for neural nets? | temperature scaling |
| 33 | Brier score? | mean (p - y)² |
| 34 | Dropout at inference? | off (inverted dropout scales at train time) |
| 35 | BatchNorm at inference uses? | running mean and variance |
| 36 | LayerNorm normalizes over? | features of each example |
| 37 | Pre-norm vs post-norm? | pre-norm: LN inside the residual branch, more stable |
| 38 | Residual connection Jacobian? | I + ∂f/∂x |
| 39 | Conv2d(3, 64, 3) params? | 64 x (27 + 1) = 1792 |
| 40 | Output size, n=32, k=3, s=1, p=1? | 32 |
| 41 | LSTM cell update? | c = f ⊙ c_prev + i ⊙ g |
| 42 | Why RNNs lost to transformers? | sequential compute, long paths for long-range info |
| 43 | Embedding layer equals? | one-hot @ E (a lookup) |
| 44 | word2vec negatives sampled from? | unigram^0.75 |
| 45 | Training FLOPs for N params, D tokens? | about 6ND |
| 46 | Bytes per param, Adam mixed precision? | about 16 |
| 47 | bf16 vs fp16? | bf16 has fp32's range, no loss scaling needed |
| 48 | Why not load untrusted pickles? | arbitrary code execution |
| 49 | PSI above 0.25 means? | significant drift |
| 50 | zero_grad why? | PyTorch accumulates gradients |

## Predict the output

Write down your prediction for each line, then run.

```python run
import numpy as np
# 1. softmax of equal logits
z = np.array([5.0, 5.0, 5.0, 5.0]); p = np.exp(z - z.max()); p /= p.sum(); print(1, p)
# 2. cross-entropy of a uniform prediction over 4 classes
print(2, round(float(-np.log(0.25)), 4))
# 3. sigmoid(0) and its derivative
s = 1 / (1 + np.exp(-0.0)); print(3, s, s * (1 - s))
# 4. inverted dropout keeps the mean: E[mask/(1-p)] for p=0.5
print(4, 0.5 * (1 / (1 - 0.5)))
# 5. variance of the mean of 4 independent unit-variance samples
print(5, 1 / 4)
# 6. Gini of a 50/50 node, entropy in bits
print(6, 1 - 0.5**2 - 0.5**2, -2 * 0.5 * np.log2(0.5))
# 7. Adam's first step size relative to lr, any gradient
g = 123.0; m = 0.1 * g / 0.1; v = 0.001 * g * g / 0.001; print(7, m / np.sqrt(v))
# 8. an MLP without activations: rank of a product of a 5x2 and a 2x5 matrix
A = np.ones((5, 2)); B = np.ones((2, 5)); B[1] = 2; print(8, np.linalg.matrix_rank(A @ B))
```

## Grill me: a mock round

Each topic goes three levels deep. Answer each level before reading the model answer.

**Topic 1: "Walk me through training a classifier on tabular data."**

> L1: Split (stratified, or by time), baseline, gradient-boosted trees with early stopping, metric aligned with the business (PR-AUC if imbalanced), threshold on validation, final test.
>
> L2 follow-up: "Validation AUC is 0.99. Your manager is thrilled. You?" Suspicious. Check for target leakage (features created after the label), preprocessing fit on all data, duplicates or the same entity across splits, and test on an out-of-time sample.
>
> L3 follow-up: "It was leakage: a 'last_contact_date' updated after churn. How do you stop this recurring?" Point-in-time correct feature generation (as-of joins, a feature store with timestamps), a feature review checklist, automated checks that flag single features with suspicious importance, and an out-of-time holdout as a mandatory gate.

**Topic 2: "Explain Adam."**

> L1: momentum (first moment) plus per-parameter scaling by RMS of gradients (second moment), with bias correction; update m̂/(√v̂ + ε).
>
> L2: "Why does Adam with L2 regularize poorly?" The L2 gradient λθ is divided by √v̂, so parameters with large gradients get almost no decay; AdamW applies decay directly to the weights.
>
> L3: "Your fine-tune with Adam is unstable in fp16 after 10k steps. Ideas?" ε too small relative to fp16 resolution (raise to 1e-6), loss-scale overflow (check the scaler), LR too high without decay, gradient spikes (clip at 1.0), switch to bf16, look for bad batches.

**Topic 3: "Why do deep networks train at all, given vanishing gradients?"**

> L1: ReLU-family activations, careful init (He/Xavier), normalization, residual connections.
>
> L2: "Derive why He init uses 2/fan_in." Var(z) = fan_in Var(w) E[x²], and ReLU halves E[x²] relative to Var of its input, so keeping variance constant needs Var(w) = 2/fan_in.
>
> L3: "Transformers use LayerNorm and residuals. What goes wrong with post-norm at depth?" Gradients at init are large near the output and small near the input; without warmup training diverges. Pre-norm keeps an identity residual path so gradients reach early layers unchanged.

**Topic 4: "Precision is fine but recall dropped after deploy."**

> L1: Check whether positives changed: drift in features or in the class prior, a new type of positive (fraud pattern), or an upstream data change silently zeroing a feature.
>
> L2: "How would you have caught it before customers did?" Monitor input distributions (PSI), prediction rate, and delayed-label metrics; alert on the positive-prediction rate.
>
> L3: "Labels arrive 30 days late. How do you estimate recall now?" Proxy metrics (chargebacks or manual review samples), stratified human labelling of a random sample of negatives, and importance-weighted estimates; plus drift on the score distribution.

## Exercise: rapid-fire numbers

Print, one per line: the initial cross-entropy for 1000 balanced classes (4 decimals), the parameter count
of `Conv2d(16, 32, 5)`, and the He std for fan_in 128 (4 decimals).

```python exercise id=rapid
import math
# TODO
print(0.0)
print(0)
print(0.0)
```

```text expect id=rapid
6.9078
12832
0.125
```
```python solution id=rapid
import math
print(round(math.log(1000), 4))
print(32 * (16 * 5 * 5 + 1))
print(round(math.sqrt(2 / 128), 4))
```

## Interview check

**Q: When an interviewer asks a follow-up you cannot answer, what do you do?**
> Say what you do know, reason from first principles out loud (shapes, variance arguments, a toy example), state the assumption you would test, and say how you would find out. Bluffing is worse than a structured "I would check X by doing Y".

**Q: What does a senior ML answer include that a junior one does not?**
> Trade-offs and failure modes, how you would measure it, production concerns (data quality, drift, latency, cost), and a concrete example from experience.

**Q: What is the fastest sanity check that a training pipeline works?**
> Overfit a tiny batch to near-zero loss. If it cannot, there is a bug in the model, loss, labels or optimizer.

**Q: How do you choose between a simple and a complex model with similar scores?**
> Prefer the simple one: cheaper to serve, easier to debug and explain, often more robust to drift. Choose the complex one only if the gain is statistically real and worth its cost.

**Q: Name three things that silently produce good offline metrics and bad production results.**
> Leakage, a test set that is not representative of production (time or population shift), and train/serve skew in feature computation.
