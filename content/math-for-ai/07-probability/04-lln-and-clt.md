---
title: The law of large numbers and the central limit theorem
description: Weak and strong LLN, Markov and Chebyshev bounds, Hoeffding, the CLT and standard errors, when the CLT fails (heavy tails), and why these justify empirical risk, mini-batch SGD and confidence intervals.
minutes: 14
objectives:
  - State LLN and CLT precisely and simulate both
  - Bound tail probabilities with Markov, Chebyshev and Hoeffding
  - Explain where heavy tails break the usual intuition
---

## Explain it like I'm 10

Flip a coin 10 times and you might get 7 heads. Flip it 10,000 times and you will get very close to half heads. The
**law of large numbers** says: the more times you try, the closer your average gets to the true average.

The **central limit theorem** is even more surprising. Take any kind of randomness (dice, coin flips, waiting times), add
up lots of independent pieces, and the total always ends up looking like the bell curve. That is why the bell curve is everywhere:
many small effects added together.

Tiny example: one die is flat (each face equally likely). The sum of two dice already peaks at 7. The sum of 10 dice looks like a bell.

## Formal statements

For i.i.d. `X_1, …, X_n` with mean `μ` and variance `σ²`, sample mean `X̄_n`:

* **Weak LLN**: `P(|X̄_n − μ| > ε) → 0` for every `ε > 0`. **Strong LLN**: `X̄_n → μ` almost surely.
* **Markov**: `P(X ≥ a) ≤ E[X]/a` for `X ≥ 0`. **Chebyshev**: `P(|X − μ| ≥ kσ) ≤ 1/k²` (gives the weak LLN: `Var X̄ = σ²/n`).
* **Hoeffding** for `X_i ∈ [a, b]`: `P(|X̄ − μ| ≥ ε) ≤ 2 exp(−2nε²/(b − a)²)`. Basis of generalisation bounds.
* **CLT**: `√n (X̄_n − μ)/σ → N(0, 1)` in distribution. So `X̄ ≈ N(μ, σ²/n)` and the **standard error** is `σ/√n`.
* Needs finite variance. For heavy tails (Cauchy) the mean does not even exist and averages never settle.

## Worked example by hand

Coin, `n = 100`: `X̄` has mean 0.5 and SE `√(0.25/100) = 0.05`. So about 95% of experiments give between 40 and 60 heads.
Chebyshev with `k = 2` only promises at least 75%; the CLT is sharper but approximate.

```python run
import numpy as np
rng = np.random.default_rng(0)
for n in [10, 100, 2000]:
    means = (rng.random((1000, n)) < 0.5).mean(axis=1)
    print(f"n={n:>6}: mean of means {means.mean():.4f}, sd {means.std():.4f}, theory {np.sqrt(0.25 / n):.4f}")
# CLT: sums of exponential variables (skewed) become Gaussian
s = rng.exponential(1.0, size=(50_000, 30)).sum(axis=1)
z = (s - 30) / np.sqrt(30)
print("fraction |z|<1.96:", round(float((np.abs(z) < 1.96).mean()), 3), " (normal: 0.95)")
skew = lambda v: float(np.mean(((v - v.mean()) / v.std()) ** 3))
print("skewness of 1 exponential vs sum of 30:", round(skew(rng.exponential(size=50_000)), 2), round(skew(s), 2))
# heavy tails: Cauchy running means do not settle
c = rng.standard_cauchy(1_000_000)
print("Cauchy means of 4 big chunks:", [round(float(m), 2) for m in c.reshape(4, -1).mean(axis=1)])
# Hoeffding: samples needed for +-0.01 at 95%
eps, delta = 0.01, 0.05
print("Hoeffding n for accuracy +-1% w.p. 95%:", int(np.ceil(np.log(2 / delta) / (2 * eps ** 2))))
```

## Where it is used in ML/AI

* Empirical risk on a training set approximates the true risk (LLN); test-set accuracy has standard error `√(p(1−p)/n)`.
* A mini-batch gradient is an unbiased estimate of the full gradient with noise `∝ 1/√B`.
* Confidence intervals and A/B tests use the CLT (module 09). Monte Carlo integration error `σ/√N`.
* Heavy-tailed gradient noise and loss spikes in LLM training are why gradient clipping exists.

## Exercise: how big must the test set be?

You want the 95% CLT interval half-width `1.96·√(p(1−p)/n)` to be at most 0.01 for accuracy near `p = 0.9`. Print the minimal integer `n`.

```python exercise id=testsize
import math
p, half = 0.9, 0.01
# TODO
print(0)
```

```text expect id=testsize
3458
```

```python solution id=testsize
import math
p, half = 0.9, 0.01
print(math.ceil((1.96 / half) ** 2 * p * (1 - p)))
```

By hand: `196² × 0.09 = 38416 × 0.09 ≈ 3457.4`, so 3458.

## Interview check

**Q: State the CLT and its assumptions.**
> For i.i.d. variables with finite variance, the standardised sample mean converges in distribution to `N(0,1)`, so `X̄ ≈ N(μ, σ²/n)`.

**Q: LLN vs CLT?**
> LLN says the sample mean converges to the true mean; CLT describes the shape and size (`σ/√n`) of its fluctuations around it.

**Q: When does the CLT fail?**
> Infinite variance (Cauchy, some power laws), strong dependence, or tiny `n` with very skewed data.

**Q: Why does doubling the batch size not halve gradient noise?**
> Noise standard deviation scales like `1/√B`, so doubling `B` reduces it by only `√2`.

**Q: What does Hoeffding give you?**
> A non-asymptotic, distribution-free bound for bounded variables: `P(|X̄ − μ| ≥ ε) ≤ 2e^{−2nε²}` for `[0,1]` variables, used to size evaluation sets and in PAC bounds.
