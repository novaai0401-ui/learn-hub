---
title: Bayesian updating and conjugate priors
description: Prior, likelihood, posterior and predictive distributions, Beta-Bernoulli, Dirichlet-categorical, Gaussian-Gaussian and Gamma-Poisson conjugacy, pseudo-counts, credible intervals and Thompson sampling.
minutes: 15
objectives:
  - Update Beta, Dirichlet and Gaussian posteriors in closed form
  - Interpret prior hyperparameters as pseudo-counts
  - Use the posterior for prediction and for Thompson-sampling bandits
---

## Explain it like I'm 10

Imagine keeping a scoreboard for a new basketball player. Before any games you write "1 hit, 1 miss" as a polite starting
guess (that is your **prior**). Every real shot you watch, you add to the scoreboard. After 8 hits and 2 misses the board
says "9 hits, 3 misses", so you think they hit about 9 out of 12 times.

That is all a **conjugate prior** is: a belief shaped so that new evidence just adds to the counts, and the belief after
the update (the **posterior**) has the same shape as before, only sharper. The made-up starting counts are **pseudo-counts**.

## Formal statements

* Posterior `p(θ | D) ∝ p(D | θ) p(θ)`. **Posterior predictive** `p(x_new | D) = ∫ p(x_new | θ) p(θ | D) dθ`.
* A prior is **conjugate** to a likelihood if the posterior is in the same family.

| Likelihood | Prior | Posterior after data |
|---|---|---|
| Bernoulli, `k` successes in `n` | Beta(α, β) | Beta(α + k, β + n − k) |
| Categorical counts `c_j` | Dirichlet(α) | Dirichlet(α + c) |
| Poisson, sum `S` over `n` | Gamma(a, b) (rate b) | Gamma(a + S, b + n) |
| Normal, known `σ²` | N(μ_0, τ_0²) | precision `1/τ_n² = 1/τ_0² + n/σ²`, mean `τ_n²(μ_0/τ_0² + n x̄/σ²)` |

* Beta(α, β) mean `α/(α+β)`, mode `(α−1)/(α+β−2)`. Predictive for Beta-Bernoulli: `P(next = 1) = (α + k)/(α + β + n)`.
  With α = β = 1 that is **Laplace's rule of succession** `(k+1)/(n+2)`, i.e. add-one smoothing.
* Gaussian case: **precisions add**, and the posterior mean is a precision-weighted average of prior mean and data mean.
* A 95% **credible interval** holds 95% of posterior mass (a statement about `θ`), unlike a frequentist confidence interval (a statement about the procedure).

## Worked example by hand

Beta(1, 1) prior, 8 hits and 2 misses: posterior Beta(9, 3), mean `9/12 = 0.75`, predictive `P(hit) = 0.75`.
Gaussian: prior `N(0, 1)`, `σ² = 1`, four observations with mean 2: precision `1 + 4 = 5`, mean `(0 + 4·2)/5 = 1.6`, variance 0.2.

```python run
import numpy as np
rng = np.random.default_rng(0)
a, b = 1, 1
for outcome in [1, 1, 0, 1, 1, 1, 0, 1, 1, 1]:
    a, b = a + outcome, b + 1 - outcome
print("posterior Beta(", a, ",", b, ") mean:", round(a / (a + b), 4))
draws = rng.beta(a, b, 200_000)
lo, hi = np.quantile(draws, [0.025, 0.975])
print("95% credible interval:", round(float(lo), 3), round(float(hi), 3))
mu0, tau0sq, sigsq = 0.0, 1.0, 1.0
x = np.array([1.5, 2.5, 2.0, 2.0])
prec = 1 / tau0sq + len(x) / sigsq
print("Gaussian posterior mean, var:", round((mu0 / tau0sq + x.sum() / sigsq) / prec, 4), round(1 / prec, 4))
# Thompson sampling for a 3-armed Bernoulli bandit
true_p = np.array([0.3, 0.5, 0.6])
A, B = np.ones(3), np.ones(3)
pulls = np.zeros(3, dtype=int)
for t in range(2000):
    arm = int(np.argmax(rng.beta(A, B)))
    r = rng.random() < true_p[arm]
    A[arm] += r; B[arm] += 1 - r; pulls[arm] += 1
print("pulls per arm:", pulls.tolist(), " best arm gets most:", bool(pulls.argmax() == 2))
```

## Where it is used in ML/AI

* Smoothing: add-k smoothing in n-gram models is a Dirichlet prior ([count bigram](/learn/llm-internals/01-language-modelling/02-count-bigram)).
* Thompson sampling for bandits, recommendation exploration and adaptive A/B tests.
* Bayesian linear regression (Gaussian prior + Gaussian likelihood) and GPs (module 12) are conjugate Gaussian models.
* Latent Dirichlet allocation uses Dirichlet-categorical conjugacy in its Gibbs sampler.

## Exercise: update a Dirichlet

Prior Dirichlet(1, 1, 1) over 3 next-token choices; observed counts `[5, 0, 2]`. Print the posterior mean probabilities rounded to 4 decimals as a list, then the MLE probabilities.

```python exercise id=dirichlet
import numpy as np
alpha = np.array([1.0, 1, 1])
counts = np.array([5.0, 0, 2])
# TODO
print(0)
print(0)
```

```text expect id=dirichlet
[0.6, 0.1, 0.3]
[0.7143, 0.0, 0.2857]
```

```python solution id=dirichlet
import numpy as np
alpha = np.array([1.0, 1, 1])
counts = np.array([5.0, 0, 2])
post = alpha + counts
print(np.round(post / post.sum(), 4).tolist())
print(np.round(counts / counts.sum(), 4).tolist())
```

By hand: posterior `(6, 1, 3)/10`; MLE `(5, 0, 2)/7` assigns probability 0 to an unseen token, which gives infinite perplexity.

## Interview check

**Q: What is a conjugate prior and why use one?**
> A prior whose posterior stays in the same family for a given likelihood, giving closed-form updates and predictive distributions.

**Q: Interpret Beta(α, β).**
> As `α − 1` prior successes and `β − 1` prior failures (or `α`, `β` pseudo-counts for the mean); larger `α + β` means a stronger prior.

**Q: How does the posterior mean behave as data grows?**
> It moves from the prior mean toward the MLE; the prior's weight shrinks like `1/n`.

**Q: Credible interval vs confidence interval?**
> A credible interval contains `θ` with 95% posterior probability given the data; a confidence interval is produced by a procedure that covers the fixed true `θ` in 95% of repeated experiments.

**Q: How does Thompson sampling work?**
> Sample a parameter for each arm from its posterior, play the arm whose sample is best, update that arm's posterior. It balances exploration and exploitation automatically.
