---
title: The ML Test Score and model tests
description: "The four test areas from Google's rubric, slice tests, overfit-one-batch and other classic model checks."
minutes: 11
objectives:
  - Name the ML Test Score areas
  - Write slice and sanity tests for a model
---

## Explain it like I'm 10

The ML Test Score is a checklist from Google for how well a machine learning system is tested. It covers four areas: data, the model, the setup around it, and monitoring once it is live. This lesson also covers classic model checks, like testing the model on smaller slices of data.

It is like a health check for a school. You check the food, the teachers, the building, and whether someone watches for problems after the term starts. A weak score in any one area lowers the whole result.

Tiny example: a model is 92 percent accurate overall, but only 70 percent for users on old phones. A slice test finds that weak group. Another check trains on one small batch; if the model cannot even learn those 10 examples by heart, the code has a bug.

Words to know:
- ML Test Score: a rubric scoring how well ML systems are tested.
- Infrastructure: the pipelines and tools around a model.
- Monitoring: watching a live system for problems.
- Slice: a subgroup of the data, like one country or device.
- Overfit one batch: checking a model can memorise a tiny dataset.
- Rubric: a scoring checklist.

Breck et al., "The ML Test Score" (IEEE Big Data 2017), scores production readiness with 28 tests in four areas: **features and data**, **model development**, **infrastructure**, and **monitoring**. Each test earns a half point if run manually and a full point if automated, and the final score is the minimum across the areas, so no area can be neglected.

Sculley et al., "Hidden Technical Debt in Machine Learning Systems" (2015), explains why: the model is a small part of the system.

Classic checks:

| Test | Purpose |
|---|---|
| Overfit a tiny batch | Loss near zero shows that training code works |
| Beat a trivial baseline | Otherwise the model adds nothing |
| Slice metrics | Finds weak subgroups |
| Prediction invariants | Output in range, probabilities sum to 1 |
| Reproducible training | Same seed, same result within tolerance |
| Staleness | How much does performance fall with an older model? |
| Rollback tested | You have actually rolled back |

```python run
import numpy as np
from sklearn.dummy import DummyClassifier
from sklearn.linear_model import LogisticRegression

rng = np.random.default_rng(0)
n = 400
x = rng.normal(size=(n, 2))
slice_a = x[:, 1] > 1
y = ((x[:, 0] > 0) ^ slice_a).astype(int)     # the rule flips inside slice_a
m = LogisticRegression().fit(x, y)
base = DummyClassifier(strategy="most_frequent").fit(x, y)
print("model", round(m.score(x, y), 3), "baseline", round(base.score(x, y), 3))
pred = m.predict(x)
print("slice_a acc", round(float((pred[slice_a] == y[slice_a]).mean()), 3), "n", int(slice_a.sum()))
print("rest acc", round(float((pred[~slice_a] == y[~slice_a]).mean()), 3))
```

A fine overall score, and very bad accuracy in one slice.

## Exercise: minimum score

```python exercise id=score
# tests: {area: [status...]} where status is "auto" (1), "manual" (0.5) or "none" (0).
# Area score is the sum; the final score is the minimum across areas.
def ml_score(tests):
    return 0.0  # TODO

print(ml_score({"data": ["auto", "auto"], "model": ["auto", "manual"], "infra": ["manual"], "monitor": ["none", "auto"]}))
print(ml_score({"data": ["auto"], "model": ["auto"], "infra": ["auto"], "monitor": ["none"]}))
```
```python solution id=score
def ml_score(tests):
    w = {"auto": 1, "manual": 0.5, "none": 0}
    return min(sum(w[s] for s in v) for v in tests.values())

print(ml_score({"data": ["auto", "auto"], "model": ["auto", "manual"], "infra": ["manual"], "monitor": ["none", "auto"]}))
print(ml_score({"data": ["auto"], "model": ["auto"], "infra": ["auto"], "monitor": ["none"]}))
```
```text expect id=score
0.5
0
```

## Exercise: find the weak slice

```python exercise id=slices
# rows: (slice, correct 0/1). Return sorted slices with at least min_n rows whose accuracy
# is more than gap below the overall accuracy.
def weak(rows, gap=0.1, min_n=5):
    return []  # TODO

rows = [("a", 1)] * 9 + [("a", 0)] + [("b", 1)] * 3 + [("b", 0)] * 7 + [("c", 0)] * 2
print(weak(rows))
print(weak(rows, min_n=2))
```
```python solution id=slices
def weak(rows, gap=0.1, min_n=5):
    overall = sum(c for _, c in rows) / len(rows)
    by = {}
    for s, c in rows:
        by.setdefault(s, []).append(c)
    return sorted(s for s, v in by.items()
                  if len(v) >= min_n and sum(v) / len(v) < overall - gap)

rows = [("a", 1)] * 9 + [("a", 0)] + [("b", 1)] * 3 + [("b", 0)] * 7 + [("c", 0)] * 2
print(weak(rows))
print(weak(rows, min_n=2))
```
```text expect id=slices
['b']
['b', 'c']
```

## Interview check

**Q: What are the areas of the ML Test Score?**
> Features and data, model development, infrastructure, monitoring. The final score is the minimum area.

**Q: Why the minimum and not the sum?**
> All areas are needed. Great model tests do not offset no monitoring.

**Q: Why overfit a tiny batch?**
> It separates code bugs from model capacity. If it cannot memorise a few examples, the training loop is broken.

**Q: Why always compare with a baseline?**
> Accuracy of 95% means little if 95% of labels are one class.

**Q: How do you test a model before promoting it?**
> Offline metrics, slices, invariants, latency and size, compare with the current model, then shadow and canary.

