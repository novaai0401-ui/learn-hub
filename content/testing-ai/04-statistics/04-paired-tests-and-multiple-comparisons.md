---
title: Paired tests and multiple comparisons
description: "McNemar's exact test on flipped cases, and why testing twenty prompts or metrics finds a false winner."
minutes: 12
objectives:
  - Run an exact McNemar test
  - Correct for multiple comparisons
  - Avoid peeking
---

## Explain it like I'm 10

When two versions are tested on the same cases, only the cases where they disagree tell you which is better. McNemar's test uses just those cases. And if you compare many prompts or many scores, one will look like a winner by luck, so you must adjust for that.

It is like comparing two players taking the same 100 penalty shots. When both score or both miss, you learn nothing. Only shots where one scored and the other missed matter. And if you try 20 players, one will look great just by luck.

Tiny example: on 100 cases, version B fixes 8 cases and breaks 2. Only those 10 flips matter. Testing twenty prompts at a 5 percent false alarm level gives about one false winner on average, so you correct for it (Bonferroni or Benjamini-Hochberg) or confirm the winner once on fresh held-out cases.

Words to know:
- Paired test: comparing two versions on the same items.
- McNemar's test: a test that looks only at items where the versions disagree.
- Multiple comparisons: doing many tests at once, which raises false alarms.
- False positive: a result that looks real but is luck.
- Bonferroni: test each comparison at the false alarm level divided by how many you run.
- Benjamini-Hochberg: a method that controls the share of false winners.
- Peeking: checking results again and again and stopping when it looks good.

## McNemar: only flips carry information

For binary outcomes on the same cases, the cases where both pass or both fail say nothing about which is better. Let b be A-pass, B-fail and c the reverse. Under no difference each flip is a fair coin, so use an exact binomial test on b + c.

```python run
import math

def mcnemar(a, b):
    x = sum(1 for p, q in zip(a, b) if p and not q)
    y = sum(1 for p, q in zip(a, b) if q and not p)
    n, k = x + y, min(x, y)
    p = min(1.0, 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n) if n else 1.0
    return x, y, round(p, 4)

A = [1] * 180 + [1] * 12 + [0] * 3 + [0] * 5
B = [1] * 180 + [0] * 12 + [1] * 3 + [0] * 5
print(mcnemar(A, B))
```

Hand check: 12 against 3 flips. 2 × (1 + 15 + 105 + 455) / 32768 = 0.0352. Significant, though overall scores only moved from 96% to 91.5%.

## Many looks, false winners

With 20 prompt variants that are all the same, the chance that at least one "beats" the baseline at p < 0.05 is 1 - 0.95^20 = 64%. The same goes for 20 metrics or 20 slices.

```python run
import numpy as np

rng = np.random.default_rng(0)
sims, k, n = 4000, 20, 200
base = rng.binomial(n, 0.8, sims) / n
var = rng.binomial(n, 0.8, (sims, k)) / n
se = np.sqrt(2 * 0.8 * 0.2 / n)
z = (var - base[:, None]) / se
print("some variant wins, raw:", round(float((z > 1.96).any(axis=1).mean()), 2))
print("with Bonferroni:       ", round(float((z > 3.02).any(axis=1).mean()), 2))
```

The raw rate is under the 64% formula here because each one-sided test is at 2.5% and the variants share a baseline. It is still many times the intended 2.5%.

Fixes:

* **Bonferroni:** test at alpha/k. Simple and conservative.
* **Benjamini-Hochberg:** controls the false discovery rate, for many slices.
* **Select then confirm:** choose the best on dev, confirm it **once** on held-out. This is the cleanest for prompt tuning.
* **No peeking:** checking repeatedly and stopping when significant inflates false positives. Fix n up front or use sequential methods, which matters for online A/B tests.

## Peeking, measured

An A/A test with no true difference, checked at ten interim looks and stopped at the first |z| > 1.96:

```python run
import numpy as np

rng = np.random.default_rng(0)
sims, looks, per_look = 4000, 10, 50
x = rng.normal(0, 1, (sims, looks * per_look))
cum = np.cumsum(x, axis=1)[:, per_look - 1::per_look]
z = cum / np.sqrt(per_look * np.arange(1, looks + 1))
print("false positive, last look only:", round(float((np.abs(z[:, -1]) > 1.96).mean()), 3))
print("false positive, any of 10 looks:", round(float((np.abs(z) > 1.96).any(axis=1).mean()), 3))
```

The nominal 5% becomes about 20%. If you must look early, use a **group sequential** design (Pocock, or O'Brien-Fleming, which spends little alpha early) or **always-valid** inference such as mSPRT, which gives a p-value you may check at any time at the price of some power.

## Exercise: Benjamini-Hochberg

```python exercise id=bh
# Sort p-values ascending. Find the largest rank i (1-based) with p_i <= i/m * q.
# All p-values with rank <= i are discoveries. Return their original indices, sorted.
def bh(ps, q=0.05):
    return []  # TODO

print(bh([0.01, 0.04, 0.03, 0.2]))
print(bh([0.001, 0.008, 0.039, 0.041, 0.042, 0.06, 0.074, 0.205]))
print(bh([0.5, 0.6]))
```
```python solution id=bh
def bh(ps, q=0.05):
    order = sorted(range(len(ps)), key=lambda i: ps[i])
    m, cut = len(ps), 0
    for rank, i in enumerate(order, 1):
        if ps[i] <= rank / m * q:
            cut = rank
    return sorted(order[:cut])

print(bh([0.01, 0.04, 0.03, 0.2]))
print(bh([0.001, 0.008, 0.039, 0.041, 0.042, 0.06, 0.074, 0.205]))
print(bh([0.5, 0.6]))
```
```text expect id=bh
[0]
[0, 1]
[]
```

## Exercise: stopping rules

```python exercise id=peek
# ps: p-values at successive looks. Return the index of the first look with p < alpha,
# or None. Then correct(ps, alpha) repeats it at alpha / number of planned looks.
def stop_at(ps, alpha=0.05):
    return None  # TODO

def correct(ps, alpha=0.05):
    return None  # TODO

print(stop_at([0.2, 0.04, 0.03, 0.008]), correct([0.2, 0.04, 0.03, 0.008]))
print(stop_at([0.2, 0.04, 0.03, 0.02]), correct([0.2, 0.04, 0.03, 0.02]))
```
```python solution id=peek
def stop_at(ps, alpha=0.05):
    return next((i for i, p in enumerate(ps) if p < alpha), None)

def correct(ps, alpha=0.05):
    return stop_at(ps, alpha / len(ps))

print(stop_at([0.2, 0.04, 0.03, 0.008]), correct([0.2, 0.04, 0.03, 0.008]))
print(stop_at([0.2, 0.04, 0.03, 0.02]), correct([0.2, 0.04, 0.03, 0.02]))
```
```text expect id=peek
1 3
1 None
```

Dividing alpha by the looks is a crude, conservative version of what group sequential designs do properly.

## Interview check

**Q: Why McNemar and not a two-proportion test?**
> The same cases ran through both, so samples are paired. McNemar uses only flips, which is more powerful and correctly models the dependence.

**Q: You tried 20 prompts and one is significantly better. Ship it?**
> Not yet. That is what chance predicts. Confirm it once on untouched held-out data or correct for 20 comparisons.

**Q: Bonferroni or Benjamini-Hochberg?**
> Bonferroni controls any false positive, so it suits a few decisions. BH controls the false discovery rate and keeps power across many slices.

**Q: What is peeking?**
> Repeatedly testing while collecting data and stopping on significance. It inflates false positives. Fix n or use sequential tests.

**Q: Statistical versus practical significance?**
> With enough data a 0.1-point change is significant yet meaningless. Gate on a margin agreed with the business, not on p alone.

