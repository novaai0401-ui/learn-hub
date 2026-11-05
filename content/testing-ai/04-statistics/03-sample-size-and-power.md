---
title: Sample size and power
description: "How many eval cases you need to estimate a rate or detect a regression, and how many repeats per case."
minutes: 13
objectives:
  - Compute n for an interval width
  - Compute n to detect a difference at given power
  - Choose between more cases and more repeats
---

## Explain it like I'm 10

How many test cases do you need? Enough to measure the score precisely, and enough to notice if a change made things worse. Power is the chance your test will notice a real change of a given size.

It is like spotting whether a coin is unfair. If it lands heads 60 percent of the time, ten flips will not tell you; a few hundred probably will. Smaller differences need many more flips.

Tiny example: to notice a drop from 90 percent to 85 percent, you need hundreds of cases, not 20. Testing both versions on the same cases helps, because you only need to watch the cases that changed. Running each case several times helps less than adding new cases.

Words to know:
- Sample size: how many cases you test.
- Power: the chance of detecting a real difference.
- Effect size: how big the change is.
- Regression: something getting worse after a change.
- Repeats: running the same case several times.
- Pairing: testing both versions on the same cases to cut noise.

## To estimate a rate

Margin of error e at rate p: n = z² p(1-p) / e². For p = 0.9, e = 0.03: 3.84 × 0.09 / 0.0009 ≈ 385. To halve the margin you need **four times** the cases.

## To detect a difference

Two errors matter: a false alarm (alpha, usually 5%) and missing a real regression (beta; power = 1 - beta, usually 80%). For independent samples:

n per arm = (z_alpha/2 + z_beta)² (p1q1 + p2q2) / d²

To detect 90% to 85% at 80% power: (1.96 + 0.84)² × (0.09 + 0.1275) / 0.0025 ≈ 683 per arm. Detecting 90% to 89% needs over 20 times as many. So **decide the smallest effect you care about first**. A 50-case suite only sees big regressions, which is still useful.

Paired designs need fewer, as you only "pay" for cases that flip. The next lesson uses that.

```python run
import math

def n_rate(p, e, z=1.96):
    return math.ceil(z * z * p * (1 - p) / (e * e))

def n_diff(p1, p2, za=1.96, zb=0.8416):
    return math.ceil((za + zb) ** 2 * (p1 * (1 - p1) + p2 * (1 - p2)) / (p1 - p2) ** 2)

print(n_rate(0.9, 0.03), n_rate(0.9, 0.015))
print(n_diff(0.90, 0.85), n_diff(0.90, 0.89))
```

Verify the formula by simulation. This is a good habit for any statistical claim:

```python run
import numpy as np

rng = np.random.default_rng(0)
n, sims = 683, 4000
a = rng.binomial(n, 0.90, sims) / n
b = rng.binomial(n, 0.85, sims) / n
pool = (a + b) / 2
se = np.sqrt(2 * pool * (1 - pool) / n)
print("empirical power", round(float(np.mean((a - b) / se > 1.96)), 2))
```

## Cases or repeats?

Two sources of variance: *between cases* (hard and easy) and *within a case* (sampling noise). More distinct cases lowers both; repeats only lower the second. With a fixed budget, prefer new cases. Repeat when: a specific case is critical (safety), you are measuring stability itself, or cases are expensive to label while runs are cheap. Agent benchmarks run repeats for this reason (`agents` 12/02 covers pass@k and pass^k).

## Exercise: how many clean runs?

```python exercise id=clean
# Smallest n such that n consecutive clean runs give (1 - fail_rate)^n <= alpha.
# That n is enough to claim, at confidence 1-alpha, the true failure rate is below fail_rate.
import math

def clean_runs(fail_rate, alpha=0.05):
    return 0  # TODO

print(clean_runs(0.03))
print(clean_runs(0.01))
print(clean_runs(0.001))
```
```python solution id=clean
import math

def clean_runs(fail_rate, alpha=0.05):
    return math.ceil(math.log(alpha) / math.log(1 - fail_rate))

print(clean_runs(0.03))
print(clean_runs(0.01))
print(clean_runs(0.001))
```
```text expect id=clean
99
299
2995
```

## Exercise: what pairing buys

```python exercise id=npair
# Unpaired n per arm, as above. Paired cases needed for McNemar, where p10 and p01 are the
# flip rates: (za + zb)^2 * (p10 + p01) / (p10 - p01)^2. Both rounded up.
import math

def n_diff(p1, p2, za=1.96, zb=0.8416):
    return 0  # TODO

def n_paired(p10, p01, za=1.96, zb=0.8416):
    return 0  # TODO

print(n_diff(0.90, 0.85))
print(n_paired(0.06, 0.01))
```
```python solution id=npair
import math

def n_diff(p1, p2, za=1.96, zb=0.8416):
    return math.ceil((za + zb) ** 2 * (p1 * (1 - p1) + p2 * (1 - p2)) / (p1 - p2) ** 2)

def n_paired(p10, p01, za=1.96, zb=0.8416):
    return math.ceil((za + zb) ** 2 * (p10 + p01) / (p10 - p01) ** 2)

print(n_diff(0.90, 0.85))
print(n_paired(0.06, 0.01))
```
```text expect id=npair
683
220
```

Both describe a 5-point drop. If only 7% of cases flip, 220 paired cases do the work of 683 per arm.

## Interview check

**Q: How many eval cases do you need?**
> It depends on the effect you must detect. About 385 for +/-3 points at 90%; about 680 per arm to detect a 5-point drop unpaired; many fewer when paired. Name the effect first.

**Q: What does halving the margin of error cost?**
> Four times the data, because error scales with 1/sqrt(n).

**Q: What is power?**
> The probability of detecting a real effect of a given size. A small suite has low power, so a green result says little about small regressions.

**Q: More cases or more repeats?**
> More cases, usually. Repeats reduce only within-case noise, and they suit critical cases and stability measures.

**Q: Do slices change the sample size?**
> Yes. Each slice you want to gate needs enough cases by itself, so plan for the smallest slice.

