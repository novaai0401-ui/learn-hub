---
title: Bootstrap CI gate
description: "Percentile bootstrap for any metric, a paired bootstrap for a prompt change, and a three-outcome CI gate."
minutes: 14
objectives:
  - Implement a percentile bootstrap
  - Bootstrap paired differences
  - Build a gate with pass, fail and inconclusive
---

## Explain it like I'm 10

The bootstrap is a way to estimate uncertainty for almost any score without hard formulas. You build many pretend test sets by picking cases from your real set at random, with repeats allowed, and see how much the score moves. A gate then decides: pass, fail, or not sure yet.

It is like checking how steady a class average is. Pull names out of a hat, putting each name back after, make a new pretend class of the same size, and work out its average. Do it 1,000 times. The spread of those averages shows the wobble.

Tiny example: a new prompt beats the old one by 3 points. You compare both prompts on the same cases, resampling the same cases for both. The range of the gain is from 1 to 5 points, all above zero, so the gate says pass. If it were from minus 1 to 7, it says unsure.

Words to know:
- Bootstrap: resampling your data with replacement to measure uncertainty.
- Percentile: the value below which a given share of results fall.
- Paired: comparing two versions on the exact same cases.
- CI gate: a release check based on a confidence interval.
- Inconclusive: not enough evidence either way.
- Block bootstrap: resampling whole groups so related cases stay together.

## The idea

Formulas exist for proportions, not for "mean of a judge score over a clustered dataset". The **bootstrap** treats your sample as a stand-in for the population: resample with replacement, recompute the metric, and read the spread. It assumes the sample is representative and that the statistic is reasonably smooth. It handles means well and extreme quantiles (p99 on small n) poorly.

For a prompt change, **resample cases, keeping each pair together**. Both prompts ran on the same cases, so hard cases cancel out and the difference is much tighter than comparing two separate intervals.

```python run
import numpy as np

rng = np.random.default_rng(0)
n = 200
hardness = rng.random(n)                     # shared between A and B
a = (hardness < 0.80).astype(float)
b = (hardness < 0.84).astype(float)
b[:6] = 0.0                                   # the new prompt breaks a few

def ci(x, B=2000, seed=1):
    r = np.random.default_rng(seed)
    idx = r.integers(0, len(x), (B, len(x)))
    return np.percentile(x[idx].mean(axis=1), [2.5, 97.5])

d = b - a
print("A", round(float(a.mean()), 3), "B", round(float(b.mean()), 3))
print("CI of A", np.round(ci(a), 3).tolist())
print("CI of B", np.round(ci(b), 3).tolist())
print("paired CI of B-A", np.round(ci(d), 3).tolist())
```

## A gate with three outcomes

A binary gate either blocks harmless noise or lets real regressions through. Declare a **non-inferiority margin** m, the drop you accept (say 2 points):

* lower bound of (B - A) above -m: **pass**
* upper bound below -m: **fail**, a real regression
* straddles -m: **inconclusive**, so run more cases or request a human review

```python run
import numpy as np

def gate(a, b, margin=0.02, B=2000, seed=0):
    d = np.asarray(b, float) - np.asarray(a, float)
    r = np.random.default_rng(seed)
    idx = r.integers(0, len(d), (B, len(d)))
    lo, hi = np.percentile(d[idx].mean(axis=1), [2.5, 97.5])
    verdict = "pass" if lo > -margin else "fail" if hi < -margin else "inconclusive"
    return verdict, round(float(lo), 3), round(float(hi), 3)

same = [1] * 500
better = [1] * 450 + [0] * 50
print(gate([1] * 450 + [0] * 50, same))
print(gate(same, [1] * 400 + [0] * 100))
print(gate([1] * 25, [1] * 24 + [0]))
```

The last case is a good warning: one failure in 25 gives a bootstrap interval of [-0.12, 0], so "inconclusive" is the honest result. Note that when no bootstrap sample can show a difference, for example 0 changed cases, the interval is [0, 0], which is degenerate rather than proof of no change.

## Exercise: block bootstrap by group

```python exercise id=block
# Cases sharing a group are correlated: resample GROUPS with replacement, then take all
# their rows. Return the 2.5 and 97.5 percentiles of the mean, rounded to 3.
import numpy as np

def group_ci(groups, scores, B=2000, seed=0):
    return 0.0, 0.0  # TODO: rng = np.random.default_rng(seed)

groups = np.array([g for g in range(10) for _ in range(10)])
scores = np.array([1.0 if g < 8 else 0.0 for g in groups])
lo, hi = group_ci(groups, scores)
print(lo <= 0.8 <= hi)
print(hi - lo > 0.3)     # far wider than an iid bootstrap would give on n=100
print(lo, hi)
```
```python solution id=block
import numpy as np

def group_ci(groups, scores, B=2000, seed=0):
    rng = np.random.default_rng(seed)
    ug = np.unique(groups)
    rows = {g: scores[groups == g] for g in ug}
    means = []
    for _ in range(B):
        pick = rng.choice(ug, len(ug))
        means.append(np.concatenate([rows[g] for g in pick]).mean())
    lo, hi = np.percentile(means, [2.5, 97.5])
    return round(float(lo), 3), round(float(hi), 3)

groups = np.array([g for g in range(10) for _ in range(10)])
scores = np.array([1.0 if g < 8 else 0.0 for g in groups])
lo, hi = group_ci(groups, scores)
print(lo <= 0.8 <= hi)
print(hi - lo > 0.3)     # far wider than an iid bootstrap would give on n=100
print(lo, hi)
```
```text expect id=block
True
True
0.5 1.0
```

## Exercise: paired versus unpaired

```python exercise id=paired
# Return the width of a 95% percentile bootstrap CI for mean(b) - mean(a).
# paired=True resamples one index array for both. paired=False draws separate indices.
import numpy as np

def width(a, b, paired, B=2000, seed=0):
    return 0.0  # TODO

a = np.array([0] * 30 + [1] * 10 + [1] * 120 + [0] * 40, float)
b = np.array([1] * 30 + [0] * 10 + [1] * 120 + [0] * 40, float)
print(round(float((b - a).mean()), 3))
print(width(a, b, True) < width(a, b, False))
print(width(a, b, False) / width(a, b, True) > 1.5)
```
```python solution id=paired
import numpy as np

def width(a, b, paired, B=2000, seed=0):
    r = np.random.default_rng(seed)
    n = len(a)
    i = r.integers(0, n, (B, n))
    j = i if paired else r.integers(0, n, (B, n))
    lo, hi = np.percentile(b[j].mean(axis=1) - a[i].mean(axis=1), [2.5, 97.5])
    return float(hi - lo)

a = np.array([0] * 30 + [1] * 10 + [1] * 120 + [0] * 40, float)
b = np.array([1] * 30 + [0] * 10 + [1] * 120 + [0] * 40, float)
print(round(float((b - a).mean()), 3))
print(width(a, b, True) < width(a, b, False))
print(width(a, b, False) / width(a, b, True) > 1.5)
```
```text expect id=paired
0.1
True
True
```

## Interview check

**Q: Why a bootstrap and not a formula?**
> It works for any statistic and data shape, including clustered data and composite scores, with one simple routine.

**Q: Why is paired bootstrapping tighter?**
> Each case's hardness affects both prompts and cancels in the difference, so only the real change remains.

**Q: What are the bootstrap's limits?**
> It cannot invent what the sample lacks: rare failures absent from the set never appear. It is weak for extreme quantiles and very small n.

**Q: Why a three-outcome gate?**
> Too little data is not evidence of safety or harm. "Inconclusive" routes to more cases or a human, instead of a random verdict.

**Q: What is a non-inferiority margin?**
> The largest drop you will accept, stated up front. It turns "did it change?" into a business decision: is it no worse than m?

