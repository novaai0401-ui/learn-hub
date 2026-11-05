---
title: Regularization with L1 and L2
description: Ridge and lasso from scratch, why L1 makes weights exactly zero, elastic net, weight decay, and the Bayesian view.
minutes: 16
objectives:
  - Implement ridge regression in closed form and lasso by coordinate descent
  - Explain geometrically why L1 produces sparsity
  - Tune the regularization strength on validation data
---

## Explain it like I'm 10

**Regularization** stops a model leaning too hard on any feature, so it does well on new data instead of memorising noise.

Picture packing a school bag with a weight limit. Without one you cram in everything "just in case". A limit makes you carry only what really helps. Regularization puts a cost on big weights, so only useful weights survive.

- **L2 (ridge)**: the cost is the weight squared. It gently shrinks every weight; big ones are pulled hard, small ones barely.
- **L1 (lasso)**: the cost is the weight's plain size. It pushes equally hard however small a weight gets, so useless weights go to exactly zero: items thrown out of the bag, which picks features for you.
- **Elastic net**: a mix.

The limit's strength, lambda, is your choice: too weak still overfits, too strong learns nothing.

Tiny example: soft thresholding with lambda 1 turns -3, -0.5, 0, 0.8, 2.5 into -2, 0, 0, 0, 1.5. Small values vanish; big ones shrink by 1.

Words to know:

- **Penalty**: extra cost added to the loss.
- **Lambda**: the penalty's strength.
- **Weight decay**: L2 in action, shrinking weights each step.
- **Sparse**: many weights exactly zero.
- **Soft thresholding**: the lasso step that shrinks values and zeroes small ones.
- **Prior / MAP**: a belief about weights before data, and the best guess combining it with data.

## Penalize big weights

Add a penalty on the weights to the loss:

* **L2 / ridge**: `L + λ |w|²`. Shrinks all weights smoothly towards 0. Closed form: `w = (XᵀX + λI)⁻¹ Xᵀy`; the `λI` also makes the system invertible with collinear features. In gradient descent it adds `2λw` to the gradient: each step multiplies w by `(1 - 2ηλ)`, hence the name **weight decay**.
* **L1 / lasso**: `L + λ |w|₁`. Drives many weights to **exactly zero**: built-in feature selection.
* **Elastic net**: both. Keeps lasso's sparsity but handles groups of correlated features better.

Do not penalize the bias, and standardize features first so the penalty treats them equally.

## Why L1 gives zeros

Picture the constraint form: minimize loss subject to `|w|₁ ≤ t` (a diamond) or `|w|² ≤ t` (a circle).
The loss contours usually first touch the diamond at a **corner**, where some coordinates are zero; the
circle has no corners. Algebraically, the L1 subgradient has constant magnitude λ however small the
weight, so it pushes small weights all the way to zero, while L2's pull `2λw` fades as w shrinks.
The lasso update is **soft thresholding**: `w = sign(ρ) · max(|ρ| - λ, 0)`.

```python run
import numpy as np
rng = np.random.default_rng(0)
n, d = 60, 8
X = rng.normal(size=(n, d))
w_true = np.array([3.0, -2.0, 0, 0, 1.5, 0, 0, 0])
y = X @ w_true + rng.normal(0, 0.5, n)

def ridge(X, y, lam):
    return np.linalg.solve(X.T @ X + lam * np.eye(X.shape[1]), X.T @ y)

def lasso_cd(X, y, lam, iters=200):
    # minimizes (1/2n)|y - Xw|^2 + lam*|w|_1 by cyclic coordinate descent
    n, d = X.shape; w = np.zeros(d); z = (X ** 2).sum(0) / n
    for _ in range(iters):
        for j in range(d):
            r = y - X @ w + X[:, j] * w[j]               # residual without feature j
            rho = X[:, j] @ r / n
            w[j] = np.sign(rho) * max(abs(rho) - lam, 0) / z[j]
    return w

print("true:  ", w_true)
print("OLS:   ", np.round(ridge(X, y, 0.0), 2))
print("ridge: ", np.round(ridge(X, y, 30.0), 2))
print("lasso: ", np.round(lasso_cd(X, y, 0.2), 2))
```

Ridge shrinks everything a bit; lasso zeroes the irrelevant features (the five true zeros come out as
exactly 0, printed as `0.` or `-0.`) and shrinks the real ones by roughly λ (0.05 to 0.3 here, since features are correlated in a small sample). scikit-learn's `Lasso`
minimizes the same `(1/2n)` objective, so its `alpha` matches our `lam` and it returns the same
coefficients (static here; importing sklearn takes seconds in the browser):

```python
from sklearn.linear_model import Lasso, Ridge
Lasso(alpha=0.2, fit_intercept=False).fit(X, y).coef_   # [ 2.7 -1.86 -0. 0. 1.45 0. 0. -0. ]
Ridge(alpha=30.0, fit_intercept=False).fit(X, y).coef_  # Ridge's alpha is our lam (no 1/n factor)
```

## Choosing λ

Too small: overfits. Too large: underfits (all weights near zero). Sweep λ on a log scale and pick
the best validation (or cross-validated) score: `RidgeCV`, `LassoCV`, `LogisticRegressionCV`.

```python run
import numpy as np
rng = np.random.default_rng(0)
n, d = 40, 30                                   # few samples, many features: OLS overfits
X = rng.normal(size=(n, d)); w = np.zeros(d); w[:5] = [2, -1, 1, 0.5, -0.5]
y = X @ w + rng.normal(0, 0.5, n)
Xv = rng.normal(size=(500, d)); yv = Xv @ w + rng.normal(0, 0.5, 500)
for lam in [0.0, 0.1, 1.0, 10.0, 100.0, 1000.0]:
    wh = np.linalg.solve(X.T @ X + lam * np.eye(d), X.T @ y)
    print(f"lambda {lam:<7} train MSE {np.mean((X @ wh - y)**2):.3f}  val MSE {np.mean((Xv @ wh - yv)**2):.3f}")
```

## The Bayesian view and neural nets

**Derivation (MAP = MLE + a prior).** Assume `y = Xw + ε` with `ε ~ N(0, σ²)` and a prior `w ~ N(0, τ² I)`.
Maximizing the posterior `p(w | D) ∝ p(D | w) p(w)` means minimizing its negative log:

`-log p(w | D) = (1/2σ²) Σ (yᵢ - xᵢᵀw)² + (1/2τ²) ‖w‖² + const`

Multiply by 2σ²: `Σ (yᵢ - xᵢᵀw)² + (σ²/τ²) ‖w‖²`. That is **ridge with λ = σ²/τ²**. A tight prior (small
τ) or noisy data (large σ) means more regularization. A **Laplace** prior `p(w) ∝ exp(-|w|/b)` gives
`-log p(w) = ‖w‖₁ / b`, which is **lasso**. Its sharp peak at 0 is why the MAP estimate lands exactly
on 0. As n grows the likelihood term grows with n while the prior stays fixed, so MAP → MLE: priors
matter most with little data.

L2 is MAP estimation with a Gaussian prior on weights; L1 with a Laplace prior. In neural networks, L2
appears as `weight_decay` in the optimizer (decoupled in AdamW). Other regularizers: dropout, early
stopping, data augmentation, label smoothing, and noise injection (next lesson).

## Exercise: soft thresholding

Implement `soft(rho, lam) = sign(rho) * max(|rho| - lam, 0)` element-wise and print it for the
given values with `lam = 1.0`.

```python exercise id=soft
import numpy as np
rho = np.array([-3.0, -0.5, 0.0, 0.8, 2.5])
lam = 1.0
# TODO
print(rho)
```

```text expect id=soft
[-2.   0.   0.   0.   1.5]
```
```python solution id=soft
import numpy as np
rho = np.array([-3.0, -0.5, 0.0, 0.8, 2.5])
lam = 1.0
print(np.sign(rho) * np.maximum(np.abs(rho) - lam, 0) + 0.0)   # + 0.0 turns -0.0 into 0.0
```

## Exercise: ridge closed form

Fit ridge with `lam = 1.0` (no intercept) and print the weights rounded to 4.

```python exercise id=ridge
import numpy as np
X = np.array([[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]])
y = np.array([1.0, 2.0, 3.0])
lam = 1.0
# TODO
print(np.round(np.zeros(2), 4))
```

```text expect id=ridge
[0.875 1.375]
```
```python solution id=ridge
import numpy as np
X = np.array([[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]])
y = np.array([1.0, 2.0, 3.0])
lam = 1.0
print(np.round(np.linalg.solve(X.T @ X + lam * np.eye(2), X.T @ y), 4))
```

By hand: `XᵀX + I = [[3, 1], [1, 3]]`, `Xᵀy = [4, 5]`, so `w = [[3, -1], [-1, 3]]/8 · [4, 5] = [7/8, 11/8]`.

## Interview check

**Q: L1 vs L2 regularization?**
> L2 adds λ|w|², shrinking weights smoothly and spreading weight across correlated features; it has a closed form and is weight decay in SGD. L1 adds λ|w|₁, producing exact zeros (feature selection) because its subgradient has constant magnitude; with correlated features it picks one somewhat arbitrarily. Elastic net combines them.

**Q: Why does L1 produce sparse solutions? Explain geometrically.**
> The L1 ball is a diamond with corners on the axes. The smallest loss contour that touches it typically touches at a corner, where some coordinates are zero. The L2 ball is round, so the touching point generically has all coordinates non-zero.

**Q: Why standardize before regularizing?**
> The penalty is on raw weight size, and a feature measured in large units needs a small weight, so it would be penalized less. Standardizing puts features on equal footing. Never penalize the intercept.

**Q: What is weight decay, and is it the same as L2?**
> Multiplying weights by (1 - ηλ) each step. For plain SGD it equals L2 regularization (up to a factor in λ). For adaptive optimizers like Adam it is not, which is why AdamW applies the decay separately.

**Q: How do you pick λ?**
> Sweep on a log grid with cross-validation and choose the best validation score (or the simplest model within one standard error of it). The regularization path shows weights shrinking as λ grows.
