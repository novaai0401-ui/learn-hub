---
title: Estimators and the bias-variance decomposition
description: Estimators, bias, variance, consistency and MSE = bias^2 + variance, Bessel's correction, shrinkage, and the derivation of the bias-variance-noise decomposition of prediction error with a polynomial-regression experiment.
minutes: 16
objectives:
  - Compute bias, variance and MSE of an estimator by simulation
  - Derive expected test error = bias^2 + variance + noise
  - Explain why shrinkage (biased) estimators can win
---

AI 1 covers the practical side in [bias, variance, overfitting](/learn/ml-foundations/07-generalization/01-bias-variance-overfitting). This lesson proves the decomposition and measures each term.

## Explain it like I'm 10

Throwing darts at a bullseye. **Bias** is aiming wrong: all your darts cluster nicely, but to the left of the centre.
**Variance** is shaky hands: on average you aim at the centre, but darts land all over. The best players have both low bias
and low variance.

A model is a dart-thrower that learns from examples. A too-simple model (a straight line for a curvy pattern) is biased:
it is wrong in the same way every time. A too-flexible model copies every wobble of its examples, so it changes wildly if you
give it different examples: high variance. Even a perfect thrower misses a little because the target itself wobbles (that is **noise**).

## Formal statements

* An **estimator** `θ̂ = g(X_1..X_n)` is a function of the data, hence a random variable.
  **Bias** `E[θ̂] − θ`; **variance** `E[(θ̂ − E θ̂)²]`; **MSE** `E[(θ̂ − θ)²] = Bias² + Var`.
* **Consistent**: `θ̂_n → θ` in probability. **Unbiased** is not required for consistency and is not always desirable.
* Sample variance with `1/n` has bias `−σ²/n`; `1/(n−1)` is unbiased (Bessel). For Gaussian data the `1/(n+1)` version has the *lowest MSE*.
* **Bias-variance for prediction**: `y = f(x) + ε`, `E[ε] = 0`, `Var ε = σ²`, model `f̂_D` trained on random dataset `D`:
  `E_{D,ε}[(y − f̂_D(x))²] = (f(x) − E_D f̂_D(x))² + E_D[(f̂_D(x) − E_D f̂_D(x))²] + σ²`.
  Proof: add and subtract `E_D f̂`; cross terms vanish because `ε` is independent of `D` and `E_D[f̂ − E f̂] = 0`.
* Regularisation, ensembling (bagging reduces variance) and more data (variance `∝ 1/n`) move the trade-off. Deep nets show "double descent", where test error falls again past the interpolation threshold.

## Worked example by hand

Estimating a mean `μ` with `θ̂ = c · x̄`, `Var(x) = σ²`. Bias `(c − 1)μ`, variance `c²σ²/n`. With `μ = 1`, `σ² = 4`, `n = 4`:
`c = 1` gives MSE `1`; `c = 0.5` gives `0.25 + 0.25 = 0.5`. A biased, shrunk estimator halves the error. That is the idea behind ridge and James-Stein.

```python run
import numpy as np
rng = np.random.default_rng(0)
mu, sigma, n = 1.0, 2.0, 4
X = rng.normal(mu, sigma, size=(200_000, n))
for c in [1.0, 0.5]:
    est = c * X.mean(axis=1)
    print(f"c={c}: bias {est.mean() - mu:+.3f}, var {est.var():.3f}, mse {np.mean((est - mu) ** 2):.3f}")
for d, name in [(n, "1/n"), (n - 1, "1/(n-1)"), (n + 1, "1/(n+1)")]:
    v = ((X - X.mean(axis=1, keepdims=True)) ** 2).sum(axis=1) / d
    print(f"variance estimator {name:8s}: bias {v.mean() - sigma**2:+.3f}, mse {np.mean((v - sigma**2) ** 2):.3f}")
# bias-variance of polynomial regression at a test point
f = lambda x: np.sin(2 * np.pi * x)
x_test, noise = 0.3, 0.3
for deg in [1, 3, 9]:
    preds = []
    for _ in range(300):
        x = rng.random(15); y = f(x) + noise * rng.normal(size=15)
        preds.append(np.polyval(np.polyfit(x, y, deg), x_test))
    preds = np.array(preds)
    print(f"degree {deg}: bias^2 {(preds.mean() - f(x_test)) ** 2:.4f}, variance {preds.var():.4f}")
```

Degree 1 is dominated by bias, degree 9 by variance, degree 3 balances them.

## Where it is used in ML/AI

* Model selection, regularisation strength and early stopping trade bias for variance.
* Bagging/random forests average high-variance trees; boosting reduces bias.
* Estimator quality matters for evaluation too: a test-set accuracy is itself an estimator with variance `p(1−p)/n`.
* Policy-gradient estimators (module 13) trade bias (critic, GAE) for variance.

## Exercise: MSE of a shrinkage estimator

For `θ̂ = c x̄` with `μ = 2`, `σ² = 9`, `n = 9`, compute the MSE formula `((c−1)μ)² + c²σ²/n` for `c = 1` and for the optimal `c* = μ²/(μ² + σ²/n)`. Print `c*` to 4 decimals and both MSEs to 4 decimals.

```python exercise id=shrink
mu, s2, n = 2.0, 9.0, 9
# TODO
print(0)
print(0)
print(0)
```

```text expect id=shrink
0.8000
1.0000
0.8000
```

```python solution id=shrink
mu, s2, n = 2.0, 9.0, 9
mse = lambda c: ((c - 1) * mu) ** 2 + c ** 2 * s2 / n
c_star = mu ** 2 / (mu ** 2 + s2 / n)
print(f"{c_star:.4f}")
print(f"{mse(1.0):.4f}")
print(f"{mse(c_star):.4f}")
```

By hand: `c* = 4/5 = 0.8`, `MSE(1) = 1`, `MSE(0.8) = 0.16 + 0.64 = 0.8`. (`c*` depends on the unknown `μ`, which is why practical shrinkage estimates it.)

## Interview check

**Q: Derive MSE = bias² + variance.**
> `E[(θ̂ − θ)²] = E[(θ̂ − Eθ̂ + Eθ̂ − θ)²] = Var + Bias² + 2(Eθ̂ − θ)E[θ̂ − Eθ̂]`, and the last expectation is 0.

**Q: What are the three terms of expected prediction error?**
> Squared bias of the average model, variance of the model across training sets, and irreducible noise `σ²`.

**Q: Is an unbiased estimator always better?**
> No; a small bias can buy a large variance reduction (ridge, shrinkage, the `1/(n+1)` variance estimator).

**Q: How does more data affect bias and variance?**
> Variance shrinks (roughly `1/n`); bias of a fixed model class does not, so high-bias models plateau.

**Q: What is double descent?**
> Test error rises toward the interpolation threshold (parameters ≈ data points) and then falls again for larger models, because among many interpolating solutions the optimizer's implicit bias picks low-norm, smooth ones.
