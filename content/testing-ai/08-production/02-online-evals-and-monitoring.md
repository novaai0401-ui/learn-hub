---
title: Online evals and production monitoring
description: "Sampling traces for scoring, implicit feedback, alerting, and the feedback loop into the golden set."
minutes: 12
objectives:
  - Design sampled online evaluation
  - Choose leading and lagging signals
  - Close the production-to-dataset loop
---

## Explain it like I'm 10

After launch, you keep testing on real traffic. You score a sample of real conversations, watch signals from users like thumbs down or rephrasing, raise alerts when scores drop, and feed interesting failures back into your test set.

It is like a restaurant after opening. The chef tastes a few plates from the kitchen each hour, watches for diners leaving food, and if two hours in a row look bad, rings the manager. Bad dishes become new things to practise.

Tiny example: you score 5 percent of chats. The pass rate drops below 90 percent in two windows in a row, so an alert fires. If you deliberately sampled more complaint chats, you reweight them so the overall number is not too gloomy.

Words to know:
- Online eval: scoring live production traffic.
- Trace: the record of one request through the system.
- Sampling: scoring a portion instead of everything.
- Implicit feedback: signals from user behaviour, not explicit ratings.
- Alert: an automatic warning sent to people.
- Window: a block of time, like one hour, that scores are grouped in.
- Reweight: adjusting for a sample that over-represents some cases.

Tracing basics are in `rag` 12/04, `agents` 11/03 and `langchain` 10/03. Here we focus on quality.

| Signal | Type | Note |
|---|---|---|
| Latency, errors, tokens | Immediate | Standard SLOs |
| Refusal rate, empty answers, tool errors | Immediate proxy | Cheap, deterministic |
| Sampled judge score | Delayed by minutes | Costs money, so sample |
| Thumbs, edits, retries, escalation | User signal | Biased: few people respond |
| Resolution, conversion | Lagging | The truth, but slow |

**Sampling:** a random sample for unbiased estimates, plus targeted sampling of risky traces (thumbs-down, low retrieval scores, new topics) for finding bugs. Do not mix the two when estimating the rate, or reweight.

```python run
import math

def wilson_low(k, n, z=1.96):
    p = k / n
    d = 1 + z * z / n
    return (p + z * z / (2 * n) - z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d

def alert(windows, slo=0.85, min_n=30):
    for name, k, n in windows:
        state = "low-n" if n < min_n else ("ALERT" if wilson_low(n - k, n) > 1 - slo else "ok")
        print(name, f"{k}/{n}", state)

alert([("09:00", 90, 100), ("10:00", 8, 10), ("11:00", 70, 100), ("12:00", 75, 100)])
```

The test: the lower bound of the failure rate exceeds the budget, so a small unlucky window does not page anyone. Require two consecutive windows or use burn rate for noisy signals.

## Closing the loop

1. A failed trace is reviewed and labelled.
2. It enters the golden set in a new version.
3. A fix must pass it.
4. Monitors track that category.

Mind privacy: traces hold user data. Apply redaction, retention limits, access control, and clear purpose rules. Online judges also send user text to another model, which is a data-processing decision.

## Exercise: consecutive-window alert

```python exercise id=burn
# rates: failure rate per window. Return indices at which an alert fires: when this
# window and the previous one both exceed limit. Do not re-fire until a window is back
# under the limit.
def fires(rates, limit):
    return []  # TODO

print(fires([0.1, 0.3, 0.4, 0.5, 0.1, 0.3, 0.1, 0.3, 0.3], 0.2))
```
```python solution id=burn
def fires(rates, limit):
    out, active = [], False
    for i in range(1, len(rates)):
        if rates[i] <= limit:
            active = False
        elif rates[i - 1] > limit and not active:
            out.append(i)
            active = True
    return out

print(fires([0.1, 0.3, 0.4, 0.5, 0.1, 0.3, 0.1, 0.3, 0.3], 0.2))
```
```text expect id=burn
[2, 8]
```

## Exercise: reweight a targeted sample

```python exercise id=ht
# strata: list of (passed, sampled, sampling_rate). Each sampled trace stands for
# 1/rate production traces (Horvitz-Thompson). Return (naive rate, weighted rate), rounded to 4.
def estimate(strata):
    return 0.0, 0.0  # TODO

print(estimate([(90, 100, 0.01), (10, 50, 0.5)]))
```
```python solution id=ht
def estimate(strata):
    naive = sum(p for p, _, _ in strata) / sum(n for _, n, _ in strata)
    w = sum(p / r for p, _, r in strata) / sum(n / r for _, n, r in strata)
    return round(naive, 4), round(w, 4)

print(estimate([(90, 100, 0.01), (10, 50, 0.5)]))
```
```text expect id=ht
(0.6667, 0.8931)
```

Mixing in the thumbs-down sample without weights reports 67% for a system near 89%.

## Interview check

**Q: How do you evaluate in production with no labels?**
> Sample traces for judges, use deterministic proxies and user signals, and collect human labels on a sample.

**Q: Why are thumbs unreliable?**
> Low response rate and selection bias: angry users click. They are good for finding cases, weak for estimating a rate.

**Q: What is the right sampling design?**
> Random for estimation, targeted for discovery, kept separate or reweighted.

**Q: How do you avoid noisy alerts?**
> Minimum sample sizes, confidence bounds, multiple windows, burn-rate alerting.

**Q: How do online failures reach offline evals?**
> Triage, label, add to a new dataset version, write the check, gate the fix.

