---
title: Expectation, variance and covariance
description: Expectation and its linearity, variance and standard deviation, covariance and correlation, covariance matrices, variance of sums, Jensen's inequality, and how variance arguments set weight initialisation.
minutes: 16
objectives:
  - Use linearity of expectation and the variance-of-sum formula
  - Compute covariance matrices and correlations and explain what correlation misses
  - Derive Xavier/He initialisation from variance propagation
---

## Explain it like I'm 10

The **expected value** is the long-run average. A game pays 10 coins with chance 1/2 and 0 otherwise: play it a
thousand times and you average 5 coins a game, so the expected value is 5, even though you never win exactly 5.

**Variance** measures how spread out the results are: are you always getting about 5 (low variance), or swinging between
0 and 10 (high variance)? Its square root, the **standard deviation**, is in the same units as the results.

**Covariance** asks "do two things move together?" Ice-cream sales and sunny days go up together (positive); umbrellas
and sunny days go opposite ways (negative). **Correlation** is the same idea squeezed to a scale from −1 to 1.

## Formal statements

* `E[X] = Σ x p(x)` or `∫ x p(x)dx`; `E[g(X)] = Σ g(x)p(x)` (LOTUS, the "law of the unconscious statistician").
* **Linearity**: `E[aX + bY] = aE[X] + bE[Y]`, always, even for dependent variables. `E[XY] = E[X]E[Y]` needs independence (or just zero covariance).
* `Var(X) = E[(X − μ)²] = E[X²] − E[X]²`; `Var(aX + b) = a² Var X`.
* `Cov(X, Y) = E[XY] − E[X]E[Y]`; `Corr = Cov/(σ_X σ_Y) ∈ [−1, 1]` (Cauchy-Schwarz).
  `Var(X + Y) = Var X + Var Y + 2Cov(X, Y)`. For `n` i.i.d. terms `Var(mean) = σ²/n`.
* Covariance matrix `Σ = E[(x − μ)(x − μ)^T]`; for `y = Ax + b`: `E[y] = Aμ + b`, `Cov(y) = AΣA^T`.
* Zero correlation does **not** imply independence: `Y = X²` with symmetric `X` has `Cov = 0`.
* **Law of total expectation** `E[X] = E[E[X|Y]]`; **total variance** `Var X = E[Var(X|Y)] + Var(E[X|Y])`.
* **Jensen**: for convex `f`, `f(E[X]) ≤ E[f(X)]`; for concave `log`, `log E[X] ≥ E[log X]` (the ELBO, module 12).

## Worked example by hand

Fair die: `E = 3.5`, `E[X²] = 91/6 ≈ 15.1667`, `Var = 15.1667 − 12.25 = 2.9167`. Sum of two dice: mean 7, variance
`2 × 2.9167 = 5.8333` (independent).

Initialisation: `y = Σ_{i=1}^{n} w_i x_i` with independent zero-mean `w, x`: `Var(y) = n Var(w) Var(x)`. To keep
`Var(y) = Var(x)` choose `Var(w) = 1/n` (LeCun/Xavier-style); ReLU halves the second moment, so He init uses `2/n`.

```python run
import numpy as np
rng = np.random.default_rng(0)
faces = np.arange(1, 7)
print("die mean:", faces.mean(), " var:", round(float(faces.var()), 4))
x = rng.normal(size=100_000)
print("Cov(X, X^2):", round(float(np.cov(x, x ** 2)[0, 1]), 3), " but X^2 is fully determined by X")
A = np.array([[1.0, 2], [0, 1]])
Sigma = np.array([[1.0, 0.5], [0.5, 2]])
pts = rng.multivariate_normal([0, 0], Sigma, size=200_000) @ A.T
print("Cov(Ax) empirical:", np.round(np.cov(pts, rowvar=False), 2).tolist(), " A S A^T:", (A @ Sigma @ A.T).tolist())
print("Jensen: log E[X] >= E[log X] for X~U(0.1, 2):", end=" ")
u = rng.uniform(0.1, 2, 100_000)
print(round(float(np.log(u.mean())), 4), ">=", round(float(np.log(u).mean()), 4))
# variance propagation through 20 ReLU layers
for name, scale in [("var 1/n", 1.0), ("He 2/n", 2.0), ("var 0.5/n", 0.5)]:
    h = rng.normal(size=(128, 256))
    for _ in range(20):
        W = rng.normal(size=(256, 256)) * np.sqrt(scale / 256)
        h = np.maximum(0, h @ W)
    print(f"{name:10s} activation std after 20 ReLU layers: {h.std():.4f}")
```

He init keeps the scale steady; the others shrink geometrically (the second moment halves or quarters per layer, so after 20 layers it is `(1/2)^{20}` or `(1/4)^{20}` of the start, i.e. the **standard deviation** shrinks by `(1/2)^{10} ≈ 0.001` and `(1/4)^{10} ≈ 10^{−6}`).

## Where it is used in ML/AI

* Initialisation (Xavier/Glorot, He) and normalisation layers are variance-control arguments ([initialisation in AI 1](/learn/ml-foundations/10-neural-networks/05-initialization-vanishing-exploding)).
* Attention divides by `√d_k` because `q·k` is a sum of `d_k` unit-variance products, so its variance is `d_k` (module 13).
* Mini-batch gradients are averages: noise variance `∝ 1/B`, the basis of batch-size / learning-rate scaling rules.
* Bias-variance decomposition (module 09) and variance reduction in policy gradients (baselines, module 13).

## Exercise: variance of a portfolio of models

Two models' errors have variances 4 and 9 and correlation 0.5. Print the variance of their average `(e1 + e2)/2`, then of the average if they were uncorrelated.

```python exercise id=ensemble
import math
v1, v2, rho = 4.0, 9.0, 0.5
# TODO
print(0)
print(0)
```

```text expect id=ensemble
4.75
3.25
```

```python solution id=ensemble
import math
v1, v2, rho = 4.0, 9.0, 0.5
cov = rho * math.sqrt(v1 * v2)
print((v1 + v2 + 2 * cov) / 4)
print((v1 + v2) / 4)
```

By hand: `Cov = 0.5 × 2 × 3 = 3`, `(4 + 9 + 6)/4 = 4.75`; uncorrelated `13/4 = 3.25`. Ensembles help most when errors are decorrelated.

## Interview check

**Q: Does linearity of expectation need independence?**
> No; `E[X + Y] = E[X] + E[Y]` always. Independence is needed for `E[XY] = E[X]E[Y]` and for variances to add.

**Q: Give an example of zero correlation without independence.**
> `X ~ N(0,1)`, `Y = X²`: `Cov = E[X³] = 0`, yet `Y` is a function of `X`.

**Q: Why divide attention scores by `√d_k`?**
> With unit-variance components, `q·k` has variance `d_k`; scaling restores unit variance so the softmax does not saturate.

**Q: Derive He initialisation.**
> `Var(y) = n Var(w) E[x²]`, and for ReLU inputs `E[x²] = Var(pre-activation)/2`; keeping the variance constant needs `Var(w) = 2/n_in`.

**Q: How does variance of the mean scale with sample size?**
> `σ²/n` for i.i.d. samples, so the standard error is `σ/√n`: quadrupling data halves the error bar.
