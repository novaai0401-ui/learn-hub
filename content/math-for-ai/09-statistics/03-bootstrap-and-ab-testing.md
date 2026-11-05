---
title: The bootstrap and A/B testing
description: Bootstrap resampling for standard errors and percentile intervals on any metric (AUC, F1, BLEU), paired bootstrap for model comparison, A/B test design with sample-size formulas, peeking, novelty effects, guardrails and SRM checks.
minutes: 16
objectives:
  - Build bootstrap confidence intervals for arbitrary metrics
  - Size an A/B test from baseline rate, minimum detectable effect and power
  - Recognise peeking, sample-ratio mismatch and other A/B pitfalls
---

## Explain it like I'm 10

You have one bag of 100 sweets and want to know how much the "average sweetness" could vary if you had a different bag.
You cannot buy more bags. **Bootstrap** trick: pretend your bag *is* the whole shop. Make a new pretend bag by picking
100 sweets from yours *with replacement* (put each one back after picking, so some appear twice and some not at all).
Measure its average. Do this a thousand times. How spread out those averages are tells you how uncertain your real average is.

An **A/B test** is a fair race: half the visitors see the old button (A), half see the new one (B), chosen by coin flip so
nothing else differs. Then you check whether B's win is bigger than luck would explain.

## Formal statements

* **Bootstrap**: from data `x_1..x_n`, draw `B` resamples of size `n` with replacement, compute the statistic `θ̂*_b` on each.
  SE ≈ std of `θ̂*`; **percentile CI** = the 2.5% and 97.5% quantiles of `θ̂*`. Works for medians, AUC, F1, BLEU where no formula exists.
  Fails for extremes (the max), very small `n`, and dependent data (use block bootstrap for time series).
* **Paired bootstrap** for comparing models on the same test items: resample items, recompute the *difference* of metrics.
* **A/B sample size** for proportions (two-sided `α`, power `1−β`):
  `n per arm ≈ (z_{1−α/2} + z_{1−β})² · [p_1(1−p_1) + p_2(1−p_2)] / (p_2 − p_1)²`.
  With `α = 0.05`, power 0.8: `(1.96 + 0.84)² ≈ 7.84`.
* Pitfalls: **peeking** (stopping when p < 0.05 inflates false positives; use fixed horizons or sequential tests),
  **sample ratio mismatch** (a chi-square test on assignment counts; a mismatch means a bug), novelty/primacy effects, network
  interference, Simpson's paradox across segments, too many metrics. Use guardrail metrics (latency, errors) and CUPED (variance reduction with pre-period covariates).

## Worked example by hand

Baseline conversion 10%, want to detect 11% (MDE 1 point). `n ≈ 7.84 × (0.09 + 0.0979)/0.0001 ≈ 14,731` per arm (14,749 with the more precise `z_{0.8} = 0.8416`, as in the cell).
Halving the MDE quadruples `n`.

```python run
import numpy as np
rng = np.random.default_rng(0)
def roc_auc_score(y, s):
    # AUC = P(score of a random positive > score of a random negative), via ranks (Mann-Whitney U)
    r = np.argsort(np.argsort(s)) + 1
    npos = y.sum(); nneg = len(y) - npos
    return (r[y == 1].sum() - npos * (npos + 1) / 2) / (npos * nneg)
y = rng.integers(0, 2, 300)
score_a = y * 0.8 + rng.normal(0, 1, 300)
score_b = y * 1.0 + rng.normal(0, 1, 300)
auc_a, auc_b = roc_auc_score(y, score_a), roc_auc_score(y, score_b)
diffs, aucs = [], []
for _ in range(500):
    idx = rng.integers(0, 300, 300)
    a = roc_auc_score(y[idx], score_a[idx]); b = roc_auc_score(y[idx], score_b[idx])
    aucs.append(a); diffs.append(b - a)
lo, hi = np.quantile(aucs, [0.025, 0.975])
print(f"AUC A {auc_a:.3f}, 95% bootstrap CI [{lo:.3f}, {hi:.3f}]")
dlo, dhi = np.quantile(diffs, [0.025, 0.975])
print(f"paired AUC difference B-A {auc_b - auc_a:.3f}, CI [{dlo:.3f}, {dhi:.3f}]")
# A/B sample size
p1, p2 = 0.10, 0.11
n = (1.96 + 0.8416) ** 2 * (p1 * (1 - p1) + p2 * (1 - p2)) / (p2 - p1) ** 2
print("n per arm:", int(np.ceil(n)))
# peeking inflates false positives: A/A test checked after every 500 users
def z_p(ka, kb, m):
    p = (ka + kb) / (2 * m); se = np.sqrt(2 * p * (1 - p) / m)
    return abs(kb - ka) / m / se > 1.96
false_pos_peek = false_pos_fixed = 0
for _ in range(400):
    A = rng.random(10_000) < 0.1; B = rng.random(10_000) < 0.1
    checks = [z_p(A[:m].sum(), B[:m].sum(), m) for m in range(500, 10_001, 500)]
    false_pos_peek += any(checks); false_pos_fixed += checks[-1]
print("A/A false-positive rate, fixed horizon:", false_pos_fixed / 400, " with peeking:", false_pos_peek / 400)
```

## Where it is used in ML/AI

* Error bars on offline metrics and LLM eval scores (paired bootstrap over prompts).
* Online launches of rankers, recommenders and LLM features are A/B tested with guardrails ([benchmarks](/learn/llm-internals/12-multimodal-and-evaluation/02-perplexity-and-benchmarks)).
* Bagging (bootstrap aggregating) uses the same resampling to train ensembles.

## Exercise: bootstrap the median

For the data below, take 2000 bootstrap resamples with `rng = np.random.default_rng(42)` (use `rng.integers(0, n, n)` for each), and print the bootstrap standard error of the median to 3 decimals.

```python exercise id=boot-median
import numpy as np
x = np.array([3.1, 2.4, 5.6, 4.4, 3.9, 6.2, 2.8, 4.0, 3.3, 7.5])
rng = np.random.default_rng(42)
# TODO
print(0)
```

```text expect id=boot-median
0.650
```

```python solution id=boot-median
import numpy as np
x = np.array([3.1, 2.4, 5.6, 4.4, 3.9, 6.2, 2.8, 4.0, 3.3, 7.5])
rng = np.random.default_rng(42)
n = len(x)
meds = [np.median(x[rng.integers(0, n, n)]) for _ in range(2000)]
print(f"{np.std(meds):.3f}")
```

## Exercise: size an A/B test

Baseline click rate 5%, minimum detectable lift to 5.5%, `α = 0.05` two-sided, power 0.8 (`z = 1.96` and `0.8416`). Print the required users per arm (round up).

```python exercise id=ab-size
import math
p1, p2 = 0.05, 0.055
# TODO
print(0)
```

```text expect id=ab-size
31232
```

```python solution id=ab-size
import math
p1, p2 = 0.05, 0.055
print(math.ceil((1.96 + 0.8416) ** 2 * (p1 * (1 - p1) + p2 * (1 - p2)) / (p2 - p1) ** 2))
```

## Interview check

**Q: How does the bootstrap work and when does it fail?**
> Resample the data with replacement to approximate the sampling distribution of a statistic. It fails for extreme-value statistics, tiny samples, and dependent data unless adapted (block bootstrap).

**Q: How do you compare two models' F1 on one test set with error bars?**
> Paired bootstrap: resample test items, compute F1 for both on each resample, take quantiles of the difference.

**Q: How do you size an A/B test?**
> From baseline rate, minimum detectable effect, `α` and power: `n ≈ (z_α/2 + z_β)² · (p1q1 + p2q2)/Δ²` per arm. Halving the MDE needs 4× users.

**Q: Why is peeking at an A/B test a problem?**
> Each look is another chance for noise to cross the threshold, so the false-positive rate grows well beyond `α`. Use a fixed horizon, alpha-spending, or always-valid sequential tests.

**Q: What is sample ratio mismatch?**
> The observed split of users between arms differs significantly from the design (e.g. 50/50), signalling assignment or logging bugs; results are untrustworthy until fixed.
