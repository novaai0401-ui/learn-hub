---
title: Hypothesis tests, p-values and confidence intervals
description: Null and alternative hypotheses, test statistics, p-values and what they are not, type I and II errors, power, z and t tests, the permutation test, confidence intervals and their correct interpretation, and multiple comparisons.
minutes: 17
objectives:
  - Run a z-test, a t-test and a permutation test and interpret the p-value correctly
  - Build and interpret a confidence interval
  - Explain power, type I/II errors and multiple-comparison corrections
---

## Explain it like I'm 10

Your friend says their coin is fair. You flip it 100 times and get 65 heads. Is the coin unfair, or were you just
lucky? A **hypothesis test** answers: "If the coin really were fair, how surprising would 65 heads be?" That surprise
number is the **p-value**. Getting 65 or more heads (or 35 or fewer) with a fair coin happens less than 1 time in 100, so you
start to doubt the "fair" story (the **null hypothesis**).

A **confidence interval** is a range of believable values: "the coin lands heads between 55% and 74% of the time" with a
method that is right 95 times out of 100.

Two ways to be wrong: shouting "unfair!" when it was fair (a **false alarm**, type I error), or missing a really unfair coin (type II).

## Formal statements

* `H_0` (null) vs `H_1` (alternative). A **test statistic** `T` measures departure from `H_0`.
  **p-value** = `P(T at least as extreme as observed | H_0)`. Reject if `p < α` (commonly 0.05).
* A p-value is **not** `P(H_0 | data)`, not the effect size, and not the probability the result is a fluke.
* Type I error rate `= α`; Type II `= β`; **power** `= 1 − β`, increasing with effect size, `n`, and `α`.
* **z-test** for a proportion: `z = (p̂ − p_0)/√(p_0(1−p_0)/n)`. Two-sample proportions use the pooled SE.
* **t-test**: `t = (x̄ − μ_0)/(s/√n)` with `n − 1` degrees of freedom; Welch's t-test for two groups with unequal variances.
* **Permutation test**: shuffle group labels many times; the p-value is the fraction of shuffles with a statistic as extreme as the observed one. Assumption-light.
* **Confidence interval** `θ̂ ± z_{1−α/2} SE`. Correct reading: 95% of intervals built this way contain the true `θ`.
  A 95% CI excludes `θ_0` iff the two-sided test rejects at 5%.
* **Multiple comparisons**: testing `m` hypotheses at `α` gives about `1 − (1−α)^m` chance of at least one false positive.
  Bonferroni uses `α/m` (controls family-wise error); Benjamini-Hochberg controls the false discovery rate.

## Worked example by hand

65 heads in 100: `z = (0.65 − 0.5)/√(0.25/100) = 0.15/0.05 = 3`. Two-sided p ≈ `2(1 − Φ(3)) ≈ 0.0027`.
95% CI (Wald) `0.65 ± 1.96·√(0.65·0.35/100) = 0.65 ± 0.0935 = [0.5565, 0.7435]`.

```python run
import math
import numpy as np
Phi = lambda z: 0.5 * (1 + math.erf(z / math.sqrt(2)))
k, n = 65, 100
z = (k / n - 0.5) / math.sqrt(0.25 / n)
print("z:", round(z, 4), " two-sided p:", round(2 * (1 - Phi(abs(z))), 4))
exact = sum(math.comb(n, i) for i in range(n + 1) if abs(i - 50) >= 15) / 2 ** n
print("exact binomial two-sided p:", round(exact, 4))
p = k / n; se = math.sqrt(p * (1 - p) / n)
print("95% CI:", round(p - 1.96 * se, 4), round(p + 1.96 * se, 4))
# permutation test for a difference in means
rng = np.random.default_rng(0)
a = rng.normal(0.0, 1, 40); b = rng.normal(0.5, 1, 40)
obs = b.mean() - a.mean()
pooled = np.concatenate([a, b])
perm = np.array([np.diff([g.mean() for g in np.split(rng.permutation(pooled), 2)])[0] for _ in range(4000)])
print("observed diff:", round(float(obs), 4), " permutation p:", round(float(np.mean(np.abs(perm) >= abs(obs))), 4))
# CI coverage by simulation
cover = 0
for _ in range(4000):
    s = rng.normal(10, 3, 30)
    half = 1.96 * s.std(ddof=1) / np.sqrt(30)
    cover += (s.mean() - half <= 10 <= s.mean() + half)
print("coverage of nominal 95% z-interval with n=30:", round(cover / 4000, 3))
print("P(>=1 false positive) in 20 tests at 0.05:", round(1 - 0.95 ** 20, 4))
```

Coverage is slightly under 95% because we used `1.96` instead of the `t_{29}` quantile (2.045).

## Where it is used in ML/AI

* Comparing two models on the same test set: paired tests (McNemar for classifiers, paired bootstrap for metrics).
* A/B tests of model launches (next lesson). Leaderboards with many submissions are a multiple-comparisons problem (test-set overfitting).
* Feature selection by univariate tests needs FDR control.

## Exercise: two-proportion z-test

Model A: 420 correct of 500. Model B: 445 correct of 500 (independent test sets). Using the pooled proportion, print `z` and the two-sided p-value, both to 4 decimals.

```python exercise id=ztest
import math
Phi = lambda z: 0.5 * (1 + math.erf(z / math.sqrt(2)))
ka, na, kb, nb = 420, 500, 445, 500
# TODO
print(0)
print(0)
```

```text expect id=ztest
2.3135
0.0207
```

```python solution id=ztest
import math
Phi = lambda z: 0.5 * (1 + math.erf(z / math.sqrt(2)))
ka, na, kb, nb = 420, 500, 445, 500
p = (ka + kb) / (na + nb)
se = math.sqrt(p * (1 - p) * (1 / na + 1 / nb))
z = (kb / nb - ka / na) / se
print(f"{z:.4f}")
print(f"{2 * (1 - Phi(abs(z))):.4f}")
```

By hand: `p = 0.865`, `SE = √(0.865·0.135·0.004) ≈ 0.0216`, `z ≈ 0.05/0.0216 ≈ 2.31`, p ≈ 0.02.

## Interview check

**Q: What exactly is a p-value?**
> The probability, assuming the null is true, of a test statistic at least as extreme as the one observed. It is not the probability that the null is true.

**Q: How do you interpret a 95% confidence interval?**
> The procedure produces intervals that contain the true parameter 95% of the time; any one interval either contains it or not.

**Q: What determines statistical power?**
> Effect size, sample size, noise variance and the significance level; power analysis picks `n` before the experiment.

**Q: Why are multiple comparisons dangerous and how do you correct?**
> The chance of some false positive grows quickly with the number of tests; use Bonferroni (`α/m`) for family-wise error or Benjamini-Hochberg for FDR, or pre-register a primary metric.

**Q: When use a permutation test?**
> When the distribution of the statistic under `H_0` is unknown or assumptions (normality) are doubtful; it only needs exchangeability under the null.
