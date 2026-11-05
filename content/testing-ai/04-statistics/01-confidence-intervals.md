---
title: Confidence intervals for pass rates
description: "Why the normal approximation fails near 100%, the Wilson interval, and the rule of three for zero failures."
minutes: 13
objectives:
  - Compute Wald and Wilson intervals
  - Say what a confidence interval means
  - Use the rule of three
---

## Explain it like I'm 10

A score from a test set is only an estimate. A confidence interval is a range that probably contains the true value. Small test sets give wide ranges. Some simple formulas give silly ranges near 100 percent, so this lesson uses a better one called the Wilson interval.

It is like guessing how many sweets in a big jar are red by grabbing a handful. Grab 10 and you get a rough guess; grab 1,000 and you get a close one. The range says how far off you might be.

Tiny example: 50 out of 50 answers pass. That does not prove the true rate is 100 percent. The rule of three says the failure rate is probably below 3 divided by 50, which is 6 percent.

Words to know:
- Confidence interval: a range likely to contain the true value.
- Pass rate: the share of cases that succeed.
- Normal approximation: a simple formula that breaks near 0 or 100 percent.
- Wilson interval: a better formula for rates.
- Rule of three: with zero failures in n tries, the failure rate is probably under 3 divided by n.
- Lower bound: the bottom of the range, often used for a pass gate.

## A score without an interval is a rumour

90 of 100 passing and 9 of 10 passing are both "90%". They are very different evidence. Treat each case as a Bernoulli trial: the number of passes is binomial, with standard error sqrt(p(1-p)/n).

The simple **Wald** interval, p +/- 1.96 SE, misbehaves near 0 and 1, exactly where pass rates live. At 10 of 10 it gives a zero-width interval, as if you were certain. The **Wilson** interval inverts the test properly and behaves there:

center = (p + z²/2n) / (1 + z²/n)
half = z * sqrt(p(1-p)/n + z²/4n²) / (1 + z²/n)

```python run
import math

def wald(k, n, z=1.96):
    p = k / n
    h = z * math.sqrt(p * (1 - p) / n)
    return p - h, p + h

def wilson(k, n, z=1.96):
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return c - h, c + h

for k, n in [(9, 10), (90, 100), (10, 10), (200, 200)]:
    w, s = wald(k, n), wilson(k, n)
    print(f"{k}/{n}: wald [{w[0]:.3f}, {w[1]:.3f}]  wilson [{s[0]:.3f}, {s[1]:.3f}]")
```

**What 95% means.** The procedure covers the true rate in about 95% of repeated experiments. It does not mean a 95% probability for this specific interval, which is a Bayesian credible interval's claim. It also assumes your dataset is a fair sample of what you care about. A biased golden set gives a tight interval around the wrong number.

**Independence:** ten paraphrases of one question are not ten trials. Near-duplicates shrink the real n, so resample at the level of a group (the next lesson).

## Rule of three

Zero failures in n trials: the 95% upper bound on the failure rate is about 3/n, because (1-p)^n = 0.05 gives p ≈ 3/n. So 100 clean red-team runs only show the failure rate is probably under 3%. For a claim of under 0.1% you need about 3,000 clean runs.

## Exercise: Wilson lower bound gate

```python exercise id=wil
# Ship only if the Wilson 95% lower bound is at least the threshold.
import math

def gate(k, n, threshold, z=1.96):
    return False  # TODO: compute lower bound; print nothing

print(gate(95, 100, 0.85))
print(gate(19, 20, 0.85))
print(gate(10, 10, 0.85))
print(gate(1000, 1000, 0.99))
```
```python solution id=wil
import math

def gate(k, n, threshold, z=1.96):
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return c - h >= threshold

print(gate(95, 100, 0.85))
print(gate(19, 20, 0.85))
print(gate(10, 10, 0.85))
print(gate(1000, 1000, 0.99))
```
```text expect id=wil
True
False
False
True
```

## Exercise: exact bound versus rule of three

```python exercise id=rule
# Exact 95% upper bound with zero failures solves (1-p)^n = 0.05.
# Return (exact, 3/n), both rounded to 4.
def bounds(n):
    return 0.0, 0.0  # TODO

print(bounds(20))
print(bounds(100))
print(bounds(1000))
```
```python solution id=rule
def bounds(n):
    return round(1 - 0.05 ** (1 / n), 4), round(3 / n, 4)

print(bounds(20))
print(bounds(100))
print(bounds(1000))
```
```text expect id=rule
(0.1391, 0.15)
(0.0295, 0.03)
(0.003, 0.003)
```

The approximation is slightly conservative, and it only gets tight as n grows.

## Interview check

**Q: Why not use the normal approximation?**
> It collapses near 0 and 1: at 100% it gives zero width. Wilson stays sensible for small n and extreme p, and pass rates live there.

**Q: 100 of 100 passed. What can you claim?**
> With 95% confidence, a failure rate under roughly 3%. Not zero. That is the rule of three.

**Q: Your n is 1,000 but they are paraphrases of 50 questions. What is your n?**
> Nearer 50. Correlated cases give far less information. Cluster and resample by source question.

**Q: Gate on the point estimate or the lower bound?**
> The lower bound for "is it good enough", so small samples cannot pass by luck. For comparison with a baseline, use a paired test.

**Q: What does an interval not cover?**
> Dataset bias, judge bias, and future drift. It only captures sampling noise.

