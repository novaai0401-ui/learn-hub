---
title: Logistic regression from scratch
description: The sigmoid, log-odds, the decision boundary, deriving the gradient of binary cross-entropy, and training it in numpy and scikit-learn.
minutes: 16
objectives:
  - Explain logistic regression as a linear model of the log-odds
  - Derive the gradient X^T(p - y)/n
  - Train and threshold a logistic regression classifier
---

## Explain it like I'm 10

Logistic regression answers yes/no questions with a probability, like "spam? 92% yes". Despite its name it is a classifier, and the standard first model for two-class problems.

It starts like linear regression: features times weights, added up, gives a score. But a score can be 7 or minus 3, and a probability must sit between 0 and 1. So the score goes through the **sigmoid**, a gentle S-shaped squash: very negative becomes nearly 0, zero becomes 0.5, very positive becomes nearly 1. Think of a dimmer switch rather than an on/off switch.

To decide yes or no you pick a cut-off, usually 0.5. But if missing fraud is much worse than checking an innocent purchase, you might say yes at 0.1.

Tiny example: a weight of 0.693 on "support tickets" means each extra ticket doubles the odds of the customer leaving, because e to the power 0.693 is about 2.

Words to know:

- **Logit**: the raw score before squashing.
- **Sigmoid**: the S-shaped function mapping any number into 0 to 1.
- **Odds / log-odds**: chance of yes over chance of no, and its log.
- **Decision boundary**: where the model is exactly 50/50.
- **Binary cross-entropy**: the loss punishing confident wrong answers.
- **Threshold**: the probability cut-off for saying yes.
- **Regularization**: a penalty keeping weights from growing too large.

## From a line to a probability

Linear regression outputs any real number. For a probability we squash the linear score
`z = wᵀx + b` (the **logit**) with the **sigmoid** `σ(z) = 1 / (1 + e⁻ᶻ)`, which maps ℝ to (0, 1).

Inverting it: `z = log(p / (1-p))`, the **log-odds**. So logistic regression assumes the log-odds are
linear in the features. A weight `wⱼ` means "one unit of xⱼ multiplies the odds by `e^wⱼ`".

The **decision boundary** `p = 0.5` is where `z = 0`: a hyperplane. Logistic regression is a **linear
classifier**; it cannot solve XOR without engineered features.

## The loss and its gradient

Bernoulli likelihood gives binary cross-entropy: `L = -(1/n) Σ [y log p + (1-y) log(1-p)]`.

Derivation for one example: `∂L/∂p = -(y/p) + (1-y)/(1-p) = (p - y) / (p(1-p))`, and `∂p/∂z = p(1-p)`.
Multiplying, `∂L/∂z = p - y`. With `z = wᵀx`, `∂L/∂w = (p - y) x`. Over the batch: **`∇L = (1/n) Xᵀ(p - y)`**,
the same form as linear regression with p in place of ŷ. The loss is convex, but there is **no closed form**.
If the data are perfectly separable the weights grow without bound (the MLE does not exist), which is
one reason to regularize.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 200
X0 = rng.normal([-1, -1], 1.0, size=(n // 2, 2))
X1 = rng.normal([1.5, 1.0], 1.0, size=(n // 2, 2))
X = np.vstack([X0, X1]); y = np.r_[np.zeros(n // 2), np.ones(n // 2)]
Xb = np.column_stack([np.ones(n), X])

sigmoid = lambda z: 1 / (1 + np.exp(-z))
w = np.zeros(3)
for step in range(1001):
    p = sigmoid(Xb @ w)
    if step % 250 == 0:
        loss = -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))
        print(f"step {step:4d} loss {loss:.4f}")
    w -= 0.5 * Xb.T @ (p - y) / n
acc = np.mean((sigmoid(Xb @ w) >= 0.5) == y)
print("weights (b, w1, w2):", np.round(w, 3), " train accuracy:", acc)
```

The loss drops from ln 2 = 0.6931 (all p = 0.5 at w = 0) to a plateau of 0.1620, with weights about
(-0.555, 2.49, 1.678) and 92.5% train accuracy. The scikit-learn equivalent (static; importing sklearn costs
seconds in the browser) lands on the same optimum, since the loss is convex:

```python
from sklearn.linear_model import LogisticRegression
m = LogisticRegression(C=1e6).fit(X, y)     # huge C means almost no regularization
m.intercept_, m.coef_                       # (-0.555, [[2.49, 1.679]])
```

Note scikit-learn's `LogisticRegression` is **L2-regularized by default** (`C=1.0`, where C is the
*inverse* strength). Forgetting that is a common surprise when coefficients do not match statsmodels.

## Thresholds

`predict` uses 0.5, but the right threshold depends on costs. A fraud model might flag at p > 0.1
because missing fraud costs more than reviewing a transaction. Choose the threshold on the validation
set from the precision-recall trade-off (lesson 03).

## Exercise: the gradient

Compute the gradient of mean binary cross-entropy with respect to `w` (with the bias column already in
`X`), using `(1/n) Xᵀ(σ(Xw) - y)`. Print it rounded to 4 decimals.

```python exercise id=lrgrad
import numpy as np
X = np.array([[1.0, 2.0], [1.0, -1.0], [1.0, 0.5]])
y = np.array([1.0, 0.0, 1.0])
w = np.array([0.1, 0.4])
# TODO
print(np.round(np.zeros(2), 4))
```

```text expect id=lrgrad
[-0.0964 -0.4055]
```
```python solution id=lrgrad
import numpy as np
X = np.array([[1.0, 2.0], [1.0, -1.0], [1.0, 0.5]])
y = np.array([1.0, 0.0, 1.0])
w = np.array([0.1, 0.4])
p = 1 / (1 + np.exp(-(X @ w)))
print(np.round(X.T @ (p - y) / len(y), 4))
```

## Exercise: interpret a coefficient

A churn model has a coefficient of 0.693 on `support_tickets`. Print by what factor the odds of churn
multiply per extra ticket, rounded to 2 decimals.

```python exercise id=odds
import math
w = 0.693
# TODO
print(0.0)
```

```text expect id=odds
2.0
```
```python solution id=odds
import math
w = 0.693
print(round(math.exp(w), 2))
```

## Interview check

**Q: Why is it called logistic regression if it classifies?**
> It regresses the log-odds of the positive class linearly on the features, then the logistic (sigmoid) function maps that to a probability. Classification comes from thresholding.

**Q: Derive the gradient of the logistic loss.**
> For one example, L = -[y log p + (1-y) log(1-p)], p = σ(z). dL/dp = (p - y)/(p(1-p)) and dp/dz = p(1-p), so dL/dz = p - y. With z = wᵀx, dL/dw = (p - y)x; averaged, Xᵀ(p - y)/n.

**Q: Why not MSE for logistic regression?**
> MSE composed with the sigmoid is non-convex in w and its gradient contains σ'(z), which vanishes when the model is confidently wrong. Cross-entropy is convex and its gradient p - y stays large for confident mistakes.

**Q: What happens on linearly separable data?**
> The likelihood keeps increasing as |w| grows, so unregularized weights diverge and probabilities become 0 or 1. L2 regularization (sklearn's default) gives a finite, better-calibrated solution.

**Q: How do you interpret a coefficient?**
> Holding other features fixed, a one-unit increase multiplies the odds by e^w. Compare magnitudes only after standardizing features, and beware of collinearity.
