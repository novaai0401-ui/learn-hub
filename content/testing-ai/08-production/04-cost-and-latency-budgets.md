---
title: Cost and latency budgets
description: "Cost per task, p95 and TTFT budgets, and tests that fail when the budget breaks."
minutes: 11
objectives:
  - Compute cost per task from token usage
  - Gate on percentiles, not averages
  - Test for runaway loops
---

## Explain it like I'm 10

AI features cost money per use and can be slow. A budget sets limits, like cost per task or how long most users wait, and tests fail when the limit is broken, just like a broken feature.

It is like pocket money for a school trip: 100 rupees per child, and the bus must leave by 3 pm. If lunch costs 130, or the bus leaves at 4, the trip plan fails, even if everyone had fun.

Tiny example: 100 requests. 95 finish within 2 seconds and 5 take 6 seconds. The p95 is 2 seconds, inside the budget. The first word appears after 0.4 seconds. One task uses three model calls costing 1, 2 and 2 cents, so 5 cents per task.

Words to know:
- Budget: an agreed limit on cost or time.
- Cost per task: the total spend to finish one user's job.
- Latency: how long a user waits.
- p95: the time within which 95 percent of requests finish.
- TTFT: time to first token, how long until the first word appears.
- Budget gate: a test that fails when a limit is broken.

Optimisation techniques are in `agents` 11/04. Here, budgets become tests.

**Budget per task, not per call.** An agent makes many calls, and retries count. Track input, cached and output tokens, because providers price them differently, and check the current price list rather than hardcoding it.

**Percentiles:** means hide the tail. Gate on p95 or p99, and for streaming also on **time to first token**, as that is what people feel.

```python run
import numpy as np

PRICE = {"in": 3.0, "out": 15.0}                 # illustrative dollars per million tokens

def cost(usage):
    return (usage["in"] * PRICE["in"] + usage["out"] * PRICE["out"]) / 1e6

rng = np.random.default_rng(0)
lat = rng.lognormal(mean=0.5, sigma=0.8, size=2000)
print("mean", round(float(lat.mean()), 2), "p50", round(float(np.percentile(lat, 50)), 2),
      "p95", round(float(np.percentile(lat, 95)), 2))
print("cost", round(cost({"in": 2000, "out": 500}), 4))
```

In eval runs, assert:

* cost per task under budget, by p95;
* max steps and max tokens enforced: script a looping fake and assert it stops;
* token growth with long input (LLM10 Unbounded Consumption);
* cache hit rate does not collapse, as a prompt change at the top of the prompt can break prompt-cache prefixes.

## Exercise: budget gate

```python exercise id=budget
# runs: list of dicts with cost and latency. Nearest-rank p95: sort, take index
# ceil(0.95*n)-1. Return a sorted list of violations from: "cost" if p95 cost > max_cost,
# "latency" if p95 latency > max_lat.
import math

def p95(v):
    return 0.0  # TODO

def check(runs, max_cost, max_lat):
    return []  # TODO

runs = [{"c": 0.01, "l": 1.0} for _ in range(18)] + [{"c": 0.5, "l": 1.2}, {"c": 0.6, "l": 9.0}]
print(p95([r["c"] for r in runs]))
print(check(runs, 0.1, 5.0))
print(check(runs, 1.0, 5.0))
```
```python solution id=budget
import math

def p95(v):
    s = sorted(v)
    return s[math.ceil(0.95 * len(s)) - 1]

def check(runs, max_cost, max_lat):
    out = []
    if p95([r["c"] for r in runs]) > max_cost:
        out.append("cost")
    if p95([r["l"] for r in runs]) > max_lat:
        out.append("latency")
    return sorted(out)

runs = [{"c": 0.01, "l": 1.0} for _ in range(18)] + [{"c": 0.5, "l": 1.2}, {"c": 0.6, "l": 9.0}]
print(p95([r["c"] for r in runs]))
print(check(runs, 0.1, 5.0))
print(check(runs, 1.0, 5.0))
```
```text expect id=budget
0.5
['cost']
[]
```

## Exercise: cost per task

```python exercise id=pertask
# PRICE is dollars per million tokens. tasks: id -> list of calls (input, output, cached),
# and failed retries are calls too. Return {id: dollars rounded to 4}.
PRICE = {"in": 3.0, "out": 15.0, "cached": 0.3}

def per_task(tasks):
    return {}  # TODO

print(per_task({"t1": [(1000, 100, 0)], "t2": [(1000, 100, 9000), (1000, 100, 0)]}))
```
```python solution id=pertask
PRICE = {"in": 3.0, "out": 15.0, "cached": 0.3}

def per_task(tasks):
    return {t: round(sum(i * PRICE["in"] + o * PRICE["out"] + c * PRICE["cached"]
                         for i, o, c in calls) / 1e6, 4)
            for t, calls in tasks.items()}

print(per_task({"t1": [(1000, 100, 0)], "t2": [(1000, 100, 9000), (1000, 100, 0)]}))
```
```text expect id=pertask
{'t1': 0.0045, 't2': 0.0117}
```

## Interview check

**Q: Why cost per task and not per call?**
> One user task may mean many calls and retries. The per-task number is what the business pays.

**Q: Why gate on p95?**
> Means hide the tail, and agents have heavy tails from loops and retries.

**Q: What is TTFT and why track it?**
> Time to first token. With streaming it drives perceived speed more than total time.

**Q: How do you test for runaway cost?**
> Script a looping model, and assert the step and token caps fire. Add long-input tests.

**Q: How can a prompt edit raise cost?**
> It adds tokens, and changing early text can invalidate cached prefixes.

