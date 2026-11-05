---
title: Maximum likelihood and MAP estimation
description: Likelihood vs probability, deriving MLEs for Bernoulli and Gaussian, MSE as Gaussian MLE and cross-entropy as categorical MLE, MAP with Gaussian and Laplace priors as L2 and L1 regularisation, and MLE's properties and failure modes.
minutes: 17
objectives:
  - Derive closed-form MLEs by maximising the log-likelihood
  - Show that MSE and cross-entropy are negative log-likelihoods
  - Show that L2 and L1 regularisation are MAP with Gaussian and Laplace priors
---

AI 1 introduces MLE next to cross-entropy in [entropy, cross-entropy, KL, MLE](/learn/ml-foundations/02-math/04-entropy-cross-entropy-kl-mle). Here we derive the estimators and the MAP view of regularisation.

## Explain it like I'm 10

You find a coin and flip it 10 times: 7 heads. What is your best guess for how often it lands heads? Most people say
"7 out of 10". That gut answer is **maximum likelihood**: pick the explanation that makes what you saw most likely.

But what if you flipped it only twice and got 2 heads? Maximum likelihood says "it always lands heads", which feels silly,
because you know most coins are fair. Mixing in what you believed before (the **prior**) gives **MAP** (maximum a posteriori):
"probably a bit more heads than usual, but not always". Your belief before is like a gentle pull back toward normal.

## Formal statements

* **Likelihood** `L(θ) = p(data | θ)` is a function of `θ` with data fixed (not a distribution over `θ`).
  For i.i.d. data `log L(θ) = Σ_i log p(x_i | θ)`.
* **MLE** `θ̂ = argmax_θ Σ log p(x_i | θ)`. Set the derivative of the log-likelihood (the **score**) to zero.
  * Bernoulli: `ℓ(p) = k log p + (n−k) log(1−p)`, `ℓ' = k/p − (n−k)/(1−p) = 0` ⇒ `p̂ = k/n`.
  * Gaussian: `μ̂ = x̄`, `σ̂² = (1/n)Σ(x_i − x̄)²` (biased; the unbiased version divides by `n − 1`).
* **Losses are NLLs**: `y = f(x) + ε`, `ε ~ N(0, σ²)` ⇒ `−log L = (1/(2σ²)) Σ (y_i − f(x_i))² + const`: **MSE**.
  Laplace noise ⇒ **MAE**. Categorical labels ⇒ **cross-entropy**. Bernoulli ⇒ log loss.
* **MAP** `θ̂ = argmax_θ [log p(data | θ) + log p(θ)]`.
  Gaussian prior `θ ~ N(0, τ²I)` adds `‖θ‖²/(2τ²)`: **L2 / ridge / weight decay** with `λ = σ²/τ²`.
  Laplace prior adds `‖θ‖_1/b`: **L1 / lasso**.
* MLE is consistent and asymptotically efficient under regularity conditions, with `Var(θ̂) ≈ I(θ)⁻¹/n` (Fisher information `I(θ) = −E[∂² log p/∂θ²]`). It overfits with little data and can be degenerate (a Gaussian mixture component collapsing onto one point gives infinite likelihood).
* **Exponential family**: `p(x|η) = h(x) exp(η^T T(x) − A(η))` with natural parameter `η`, sufficient statistic `T(x)` and log-partition `A(η)`. Key facts: `∇A(η) = E[T(x)]` and `∇²A(η) = Cov[T(x)] ⪰ 0`, so `A` is convex and the NLL `A(η) − η^T T(x)` is convex in `η`; the MLE simply **matches moments** (`E_η̂[T] = mean of T(x_i)`); conjugate priors always exist. Bernoulli: `η = logit p`, `T(x) = x`, `A = log(1 + e^η)`, `A' = σ(η) = p`, `A'' = p(1−p)`. Gaussian (known σ), Poisson (`η = log λ`) and categorical (`η` = logits, `A` = log-sum-exp) are all members.
* **GLMs** model `η = w^T x` with the canonical link; the NLL gradient is always `X^T(μ − y)` (prediction minus label) and the Hessian `X^T diag(Var) X`, which is why linear, logistic, softmax and Poisson regression share one gradient formula and one Newton/IRLS solver.
* MAP is not invariant to reparameterisation and is a point estimate; the full Bayesian answer keeps the whole posterior.

## Worked example by hand

7 heads in 10 flips: `p̂_MLE = 0.7`. With a Beta(2, 2) prior (a gentle pull toward 0.5), the posterior is Beta(9, 5) and its
mode `(α−1)/(α+β−2) = 8/12 ≈ 0.6667`. With 2 heads in 2 flips: MLE 1.0, MAP `3/4 = 0.75`.

```python run
import numpy as np
k, n = 7, 10
p = np.linspace(0.001, 0.999, 999)
ll = k * np.log(p) + (n - k) * np.log(1 - p)
print("grid MLE:", round(float(p[ll.argmax()]), 3))
log_prior = np.log(p) + np.log(1 - p)              # Beta(2,2) up to a constant
print("grid MAP:", round(float(p[(ll + log_prior).argmax()]), 3), " formula:", round(8 / 12, 3))
rng = np.random.default_rng(0)
x = rng.normal(5.0, 2.0, size=20)
print("Gaussian MLE mean:", round(float(x.mean()), 4), " var (1/n):", round(float(x.var()), 4), " var (1/(n-1)):", round(float(x.var(ddof=1)), 4))
# ridge = MAP with a Gaussian prior; compare closed form with sklearn
X = rng.normal(size=(30, 3)); y = X @ np.array([1.0, -2.0, 0.5]) + rng.normal(scale=0.5, size=30)
lam = 3.0
w_map = np.linalg.solve(X.T @ X + lam * np.eye(3), X.T @ y)
# ridge = ordinary least squares on data augmented with sqrt(lam) * I "prior pseudo-observations" at 0
Xa = np.vstack([X, np.sqrt(lam) * np.eye(3)]); ya = np.concatenate([y, np.zeros(3)])
w_aug = np.linalg.lstsq(Xa, ya, rcond=None)[0]
print("MAP closed form:", np.round(w_map, 4), " augmented lstsq:", np.round(w_aug, 4))
# MSE is the Gaussian NLL up to constants
f = X @ w_map
nll = 0.5 * np.sum((y - f) ** 2) / 0.25 + len(y) * 0.5 * np.log(2 * np.pi * 0.25)
# exponential family: derivatives of the Bernoulli log-partition A(eta) = log(1 + e^eta) give mean and variance
A = lambda eta: np.log1p(np.exp(eta)); eta, h = 0.8, 1e-4
p_ = 1 / (1 + np.exp(-eta))
print("A'(eta):", round(float((A(eta + h) - A(eta - h)) / (2 * h)), 4), " p:", round(float(p_), 4),
      " A''(eta):", round(float((A(eta + h) - 2 * A(eta) + A(eta - h)) / h ** 2), 4), " p(1-p):", round(float(p_ * (1 - p_)), 4))
print("Gaussian NLL - const = SSE/(2 sigma^2):", round(float(nll - len(y) * 0.5 * np.log(2 * np.pi * 0.25)), 4), round(float(np.sum((y - f) ** 2) / 0.5), 4))
```

## Where it is used in ML/AI

* Training any probabilistic model by minimising NLL: LLM pretraining is MLE of next-token probabilities.
* Weight decay is MAP with a Gaussian prior (with AdamW, decoupled; see [AdamW](/learn/llm-internals/06-train-tiny-gpt/03-adamw-schedule-clipping)).
* Label smoothing and dropout have Bayesian readings; Laplace smoothing in n-gram models is MAP/posterior mean with a Dirichlet prior.

## Exercise: Poisson MLE

Counts `[2, 4, 3, 0, 6]` come from a Poisson(λ). Derive `λ̂` (set `d/dλ Σ(x_i log λ − λ) = 0`), print it, then print the maximised log-likelihood `Σ(x_i log λ̂ − λ̂ − log x_i!)` to 4 decimals.

```python exercise id=poisson-mle
import math
x = [2, 4, 3, 0, 6]
# TODO
print(0)
print(0)
```

```text expect id=poisson-mle
3.0
-10.7630
```

```python solution id=poisson-mle
import math
x = [2, 4, 3, 0, 6]
lam = sum(x) / len(x)
print(lam)
print(f"{sum(xi * math.log(lam) - lam - math.log(math.factorial(xi)) for xi in x):.4f}")
```

By hand: `Σx_i/λ − n = 0` ⇒ `λ̂ = x̄ = 15/5 = 3`.

## Interview check

**Q: Why is MSE the "right" loss for regression?**
> It is the negative log-likelihood under additive Gaussian noise with constant variance; with heavy-tailed noise, MAE (Laplace) or Huber is better.

**Q: Show that L2 regularisation is MAP.**
> With prior `w ~ N(0, τ²I)`, `−log p(w) = ‖w‖²/(2τ²) + c`; adding it to the Gaussian NLL gives ridge with `λ = σ²/τ²`.

**Q: Is the Gaussian MLE of the variance unbiased?**
> No; `(1/n)Σ(x − x̄)²` has expectation `(n−1)σ²/n`. Using `n − 1` (Bessel's correction) fixes the bias.

**Q: When does MLE fail?**
> Small data (overfitting, `p̂ = 1` after two heads), unbounded likelihoods (collapsing mixture components), misspecified models, and non-identifiable parameters.

**Q: Difference between MAP and full Bayesian inference?**
> MAP keeps only the posterior mode; Bayesian inference integrates over the posterior, giving uncertainty and predictive distributions, and is invariant to reparameterisation.
