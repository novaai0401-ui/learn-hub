---
title: "Drift: PSI and KS"
description: "Kinds of drift, Population Stability Index and the Kolmogorov-Smirnov test implemented, and drift on text."
minutes: 14
objectives:
  - Distinguish data, concept and prediction drift
  - Implement PSI and KS
  - Know the limits of drift alerts
---

## Explain it like I'm 10

Drift is when the data a model sees in real life slowly changes from what it was trained on, so it may get worse. PSI and KS are two ways to measure how much a set of numbers has shifted.

It is like a shop that stocked umbrellas for a rainy town. If the weather slowly turns sunny, sales change even though the shop did not. You compare this month's weather chart with last year's to spot the shift.

Tiny example: last year 50 percent of users were under 30; this month 75 percent are. PSI turns such differences across buckets into one number; a common rule of thumb treats above 0.25 as a big shift. KS compares the two whole spreads and reports the biggest gap between them.

Words to know:
- Drift: a change over time in data or behaviour.
- Data drift: inputs changing.
- Concept drift: the link between inputs and right answers changing.
- PSI: population stability index, a score for how much bucketed data shifted.
- KS test: Kolmogorov-Smirnov, a test of whether two sets of numbers come from the same spread.
- Bucket: a range used to group values, like ages 20 to 29.

## Kinds of drift

| Kind | What changed | Example |
|---|---|---|
| Data (covariate) | P(x) | New user group |
| Concept | P(y\|x) | "Sick" changes meaning, fraud tactics change |
| Label | P(y) | Seasonal class balance |
| Prediction | P(ŷ) | Refusals rise |
| Upstream | The provider's model | A silent model change |

Inputs can drift with no harm, and concept drift can hurt with no input change, so drift is an alarm for investigation, not a proof of damage.

## PSI

Bin a baseline, compare proportions: PSI = sum (a - e) ln(a / e). Common rule of thumb: under 0.1 stable, 0.1 to 0.25 moderate, over 0.25 significant. These thresholds are industry conventions rather than theorems. Use baseline quantile bins, and floor empty bins to avoid log(0).

## KS

The two-sample KS statistic is the largest gap between empirical CDFs. For large samples, it rejects at 5% when D > 1.36 sqrt((n+m)/(nm)).

```python run
import numpy as np

def psi(base, cur, bins=10, eps=1e-4):
    edges = np.quantile(base, np.linspace(0, 1, bins + 1))
    edges[0], edges[-1] = -np.inf, np.inf
    e = np.histogram(base, edges)[0] / len(base)
    a = np.histogram(cur, edges)[0] / len(cur)
    e, a = np.clip(e, eps, None), np.clip(a, eps, None)
    return float(np.sum((a - e) * np.log(a / e)))

def ks(a, b):
    v = np.sort(np.concatenate([a, b]))
    fa = np.searchsorted(np.sort(a), v, side="right") / len(a)
    fb = np.searchsorted(np.sort(b), v, side="right") / len(b)
    return float(np.max(np.abs(fa - fb)))

rng = np.random.default_rng(0)
base = rng.normal(0, 1, 5000)
for name, cur in [("same", rng.normal(0, 1, 5000)),
                  ("small shift", rng.normal(0.2, 1, 5000)),
                  ("big shift", rng.normal(1, 1, 5000)),
                  ("wider", rng.normal(0, 1.5, 5000))]:
    crit = 1.36 * np.sqrt(2 / 5000)
    d = ks(base, cur)
    print(f"{name:12} PSI {psi(base, cur):.3f}  KS {d:.3f}  reject {d > crit}")
```

**Large n makes KS oversensitive:** with millions of rows, trivial shifts are significant, as the "small shift" row shows: KS rejects while PSI stays under 0.1. PSI does not grow with n in that way, so track an effect size and alert on it. Its own weakness is the opposite end: on small windows, sampling noise alone inflates PSI, so calibrate thresholds on your own history. PSI is a symmetrised KL divergence; Jensen-Shannon and Wasserstein distance are common bounded or unbinned alternatives.

## Drift on LLM traffic

Text has no single column. Monitor proxies: prompt length, language mix, topic clusters, embedding centroid distance, tool-call mix, refusal rate, retrieved-score distribution, judge pass rate, thumbs-down. Run PSI on each. Population drift in embeddings can be tested by training a classifier to separate old from new traffic: if it can, they differ (the domain classifier approach).

## Exercise: PSI by hand

```python exercise id=psi
# expected and actual are bin proportions. Implement PSI with a floor eps on each bin.
import math

def psi(expected, actual, eps=1e-4):
    return 0.0  # TODO

print(round(psi([0.5, 0.5], [0.25, 0.75]), 4))
print(round(psi([0.5, 0.5], [0.5, 0.5]), 4))
print(round(psi([0.9, 0.1, 0.0], [0.8, 0.1, 0.1]), 4))
```
```python solution id=psi
import math

def psi(expected, actual, eps=1e-4):
    s = 0.0
    for e, a in zip(expected, actual):
        e, a = max(e, eps), max(a, eps)
        s += (a - e) * math.log(a / e)
    return s

print(round(psi([0.5, 0.5], [0.25, 0.75]), 4))
print(round(psi([0.5, 0.5], [0.5, 0.5]), 4))
print(round(psi([0.9, 0.1, 0.0], [0.8, 0.1, 0.1]), 4))
```
```text expect id=psi
0.2747
0.0
0.7019
```

The third result is dominated by the empty baseline bin: (0.1 - 0.0001) x ln(0.1 / 0.0001) is about 0.69, so a new category alone flags significant drift, and the floor eps affects the size of the answer.

## Exercise: two-sample KS

```python exercise id=ks
# Return (D rounded to 4, D > 1.36 * sqrt((n+m)/(n*m))).
import math

def ks(a, b):
    return 0.0, False  # TODO

print(ks([1, 2, 3, 4], [3, 4, 5, 6]))
print(ks(list(range(300)), list(range(60, 360))))
```
```python solution id=ks
import math

def ks(a, b):
    n, m = len(a), len(b)
    d = max(abs(sum(x <= v for x in a) / n - sum(x <= v for x in b) / m) for v in a + b)
    return round(d, 4), d > 1.36 * math.sqrt((n + m) / (n * m))

print(ks([1, 2, 3, 4], [3, 4, 5, 6]))
print(ks(list(range(300)), list(range(60, 360))))
```
```text expect id=ks
(0.5, False)
(0.2, True)
```

The same size of gap, or smaller, is rejected once n is large.

## Interview check

**Q: Data drift versus concept drift?**
> Data drift changes P(x). Concept drift changes P(y|x), the relationship. Concept drift needs labels or outcomes to detect.

**Q: PSI or KS?**
> KS is a test for continuous data, sensitive with large n. PSI is an effect size on bins, fine for categories too. I alert on effect size.

**Q: What are the PSI rule-of-thumb thresholds?**
> Under 0.1 stable, 0.1 to 0.25 watch, over 0.25 act. They are conventions, so calibrate on your history.

**Q: How do you monitor drift for an LLM with no labels?**
> Proxies: length, language, topics, embeddings, tool mix, refusal rate, sampled judge scores, user feedback.

**Q: Drift alert fires. What next?**
> Check for a pipeline bug first, then which segment moved, whether quality actually fell, then sample into the golden set and consider a change.

