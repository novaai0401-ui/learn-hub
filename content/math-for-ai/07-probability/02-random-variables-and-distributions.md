---
title: Random variables and the distributions ML uses
description: Discrete and continuous random variables, PMF, PDF and CDF, Bernoulli, binomial, categorical, Poisson, uniform, Gaussian (univariate and multivariate), exponential, Beta and Dirichlet, and joint, marginal and conditional distributions.
minutes: 17
objectives:
  - Use PMFs, PDFs and CDFs correctly, including why a density can exceed 1
  - Know the mean, variance and ML role of the core distributions
  - Marginalise and condition a multivariate Gaussian
---

## Explain it like I'm 10

A **random variable** is a number that comes out of a chance event: the number on a die, tomorrow's temperature.

* If it can only be certain separate values (1, 2, …, 6), it is **discrete**, and its **distribution** is a table:
  each value and its chance. For a fair die every value has 1/6.
* If it can be any value in a range (like height), it is **continuous**. Then the chance of *exactly* 150.000… cm is 0,
  so instead we draw a curve (the **density**) and the chance of a range is the area under the curve over that range.
* The famous bell-shaped curve is the **Gaussian** (or normal) distribution: most values near the middle, fewer far away.
  Heights of kids in a school look like this.

Different chance situations have their own favourite shapes, and AI uses a handful of them all the time.

## Formal statements

* Discrete: **PMF** `p(x) = P(X = x)`, `Σ p(x) = 1`. Continuous: **PDF** `p(x) ≥ 0`, `∫ p = 1`; `p(x)` can exceed 1 (it is a density, not a probability).
* **CDF** `F(x) = P(X ≤ x)`, non-decreasing from 0 to 1; `p = F'` for continuous variables. Inverse CDF sampling: `X = F⁻¹(U)`, `U ~ Uniform(0,1)`.

| Distribution | Support | Mean | Variance | ML role |
|---|---|---|---|---|
| Bernoulli(p) | {0,1} | p | p(1−p) | binary labels, dropout masks |
| Binomial(n,p) | 0..n | np | np(1−p) | counts of successes, A/B conversions |
| Categorical(π) | 1..K | | | class labels, next-token distribution |
| Poisson(λ) | 0,1,… | λ | λ | count data, arrivals |
| Uniform(a,b) | [a,b] | (a+b)/2 | (b−a)²/12 | init, random search |
| Normal(μ,σ²) | ℝ | μ | σ² | noise, init, VAEs, diffusion |
| Exponential(λ) | [0,∞) | 1/λ | 1/λ² | waiting times |
| Beta(α,β) | [0,1] | α/(α+β) | | prior on a probability |
| Dirichlet(α) | simplex | α/Σα | | prior on a categorical, topic models |

* Normal density `p(x) = (2πσ²)^{−1/2} exp(−(x−μ)²/(2σ²))`. Multivariate `N(μ, Σ)`:
  `p(x) = (2π)^{−d/2} |Σ|^{−1/2} exp(−½(x−μ)^T Σ⁻¹ (x−μ))`.
* **Joint, marginal, conditional**: `p(x) = ∫ p(x, y) dy`, `p(y|x) = p(x, y)/p(x)`.
* Gaussian conditioning: for `[x; y] ~ N([μ_x; μ_y], [[Σ_xx, Σ_xy], [Σ_yx, Σ_yy]])`,
  `y | x ~ N(μ_y + Σ_yx Σ_xx⁻¹(x − μ_x), Σ_yy − Σ_yx Σ_xx⁻¹ Σ_xy)`. This is the whole of GP regression (module 12).

## Worked example by hand

Uniform(0, 0.5) has density 2 on its support: a density above 1, yet `P(0 ≤ X ≤ 0.25) = 2 × 0.25 = 0.5`.
Standard normal: `P(|Z| ≤ 1.96) ≈ 0.95`. Bivariate normal with unit variances and correlation 0.8: `E[y | x = 1] = 0.8`,
`Var(y | x) = 1 − 0.64 = 0.36`.

```python run
import math
import numpy as np
rng = np.random.default_rng(0)
Phi = lambda z: 0.5 * (1 + math.erf(z / math.sqrt(2)))       # standard normal CDF
print("P(|Z|<=1.96):", round(Phi(1.96) - Phi(-1.96), 4))
print("Binomial(10, 0.3) P(X=3):", round(math.comb(10, 3) * 0.3 ** 3 * 0.7 ** 7, 4))
print("Poisson(4) P(X=2):", round(math.exp(-4) * 4 ** 2 / math.factorial(2), 4))
u = rng.random(200_000)
expo = -np.log(1 - u) / 2.0                                    # inverse-CDF sampling of Exponential(2)
print("inverse-CDF Exponential(2) mean:", round(float(expo.mean()), 3), " expected 0.5")
cov = np.array([[1.0, 0.8], [0.8, 1.0]])
S = rng.multivariate_normal([0, 0], cov, size=400_000)
near = np.abs(S[:, 0] - 1.0) < 0.02
print("E[y|x~1]:", round(float(S[near, 1].mean()), 2), " Var(y|x~1):", round(float(S[near, 1].var()), 2))
L = np.linalg.cholesky(cov)
Z = rng.normal(size=(100_000, 2)) @ L.T                        # sampling via mu + L z
print("Cholesky samples covariance:", np.round(np.cov(Z, rowvar=False), 2).tolist())
```

## Where it is used in ML/AI

* Output heads are distributions: Bernoulli (sigmoid), categorical (softmax), Gaussian (regression with MSE, module 08).
* Reparameterisation `z = μ + σ ⊙ ε`, `ε ~ N(0, I)` in VAEs and diffusion (module 12).
* Dirichlet / Beta priors for smoothing counts (Laplace smoothing is a Beta(1,1)/Dirichlet(1) prior).
* Weight initialisation: Xavier/He draw from uniform or normal with variance tied to fan-in.

## Exercise: binomial tail

A model is right 70% of the time, independently, on 10 questions. Print `P(at least 9 right)` to 4 decimals, computed from the binomial PMF.

```python exercise id=binom
import math
n, p = 10, 0.7
# TODO
print(0)
```

```text expect id=binom
0.1493
```

```python solution id=binom
import math
n, p = 10, 0.7
print(f"{sum(math.comb(n, k) * p ** k * (1 - p) ** (n - k) for k in (9, 10)):.4f}")
```

By hand: `10·0.7⁹·0.3 + 0.7^10 ≈ 0.1211 + 0.0282 = 0.1493`.

## Exercise: Gaussian conditioning

For `[x, y]` with means `[1, 2]`, variances `4` and `9`, covariance `3`, print `E[y | x = 3]` and `Var(y | x)`.

```python exercise id=gauss-cond
mx, my, vxx, vyy, vxy = 1.0, 2.0, 4.0, 9.0, 3.0
x = 3.0
# TODO
print(0)
print(0)
```

```text expect id=gauss-cond
3.5
6.75
```

```python solution id=gauss-cond
mx, my, vxx, vyy, vxy = 1.0, 2.0, 4.0, 9.0, 3.0
x = 3.0
print(my + vxy / vxx * (x - mx))
print(vyy - vxy ** 2 / vxx)
```

By hand: `2 + 0.75·2 = 3.5`, `9 − 9/4 = 6.75`.

## Interview check

**Q: Can a PDF be greater than 1?**
> Yes; it is a density. Only its integral over a region is a probability (`Uniform(0, 0.5)` has density 2).

**Q: What distribution does a softmax output represent?**
> A categorical distribution over classes; cross-entropy is its negative log-likelihood.

**Q: How do you sample from a multivariate Gaussian?**
> Factor `Σ = LL^T` (Cholesky) and return `μ + Lz` with `z ~ N(0, I)`.

**Q: Mean and variance of Bernoulli and binomial?**
> Bernoulli `p`, `p(1−p)`; binomial `np`, `np(1−p)` (sum of `n` independent Bernoullis).

**Q: What is inverse-CDF sampling?**
> If `U ~ Uniform(0,1)`, then `F⁻¹(U)` has CDF `F`. Used for exponentials, and conceptually for sampling the next token from cumulative probabilities.
