---
title: Data validation
description: "Schema, range and distribution checks on training and serving data, skew, and label leakage."
minutes: 12
objectives:
  - Write schema and range checks
  - Detect training-serving skew
  - Detect leakage with a simple test
---

## Explain it like I'm 10

A machine learning model is only as good as its data. Data validation checks that the data has the right columns, sensible values, and a similar spread to before. It also checks that training data and live data match, and that no answer is hiding inside the inputs.

It is like checking ingredients before cooking. Is it flour, not salt? Is the milk fresh? Is today's batch like last week's? And did someone accidentally leave the finished cake in the mixing bowl, so the recipe seems to work perfectly?

Tiny example: ages should be 0 to 120, but one row says 250. A column called "refund_issued" predicts "will ask for refund" almost perfectly, a sign of leakage because it is only known afterwards.

Words to know:
- Data validation: automatic checks on data quality.
- Schema: the expected columns and their types.
- Distribution: how values are spread out.
- Training data: the data the model learned from.
- Serving data: the data the model sees when used for real.
- Skew: a difference between training and serving data.
- Label leakage: the answer sneaking into the inputs.

Google's "Data Validation for Machine Learning" (Breck et al., 2019) and the "ML Test Score" treat data as code that needs tests: bad data is a leading cause of ML failures, and it raises no exception.

| Check | Catches |
|---|---|
| Schema (types, required columns) | Upstream column rename |
| Range and domain | Age of 400, new category |
| Missing rate | A broken join |
| Duplicates across splits | Inflated test score |
| Distribution against reference | Drift, unit changes (08/01) |
| Training-serving skew | Features computed differently online |
| Leakage | A feature that encodes the label |

```python run
SCHEMA = {"age": (int, 0, 120), "plan": (str, {"free", "pro"})}

def validate(rows):
    errs = []
    for i, r in enumerate(rows):
        for f, spec in SCHEMA.items():
            v = r.get(f)
            if not isinstance(v, spec[0]):
                errs.append((i, f, "type"))
            elif spec[0] is int and not spec[1] <= v <= spec[2]:
                errs.append((i, f, "range"))
            elif spec[0] is str and v not in spec[1]:
                errs.append((i, f, "domain"))
    return errs

print(validate([{"age": 30, "plan": "pro"}, {"age": 400, "plan": "pro"},
                {"age": "30", "plan": "gold"}]))
```

Tools you will meet: Great Expectations, TensorFlow Data Validation, Pandera, Deequ. For LLM data the same applies to RAG corpora and fine-tuning sets: empty chunks, encoding damage, duplicates, stale documents, PII.

## Leakage test

A simple probe: if one feature alone predicts the label almost perfectly, be suspicious.

```python run
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score

rng = np.random.default_rng(0)
n = 300
y = rng.integers(0, 2, n)
honest = y + rng.normal(0, 1.5, n)
leak = y + rng.normal(0, 0.01, n)          # e.g. "refund_processed_at" set after the outcome
for name, x in [("honest", honest), ("leak", leak)]:
    s = cross_val_score(LogisticRegression(), x.reshape(-1, 1), y, cv=5).mean()
    print(name, round(float(s), 2))
```

## Exercise: split overlap and skew

```python exercise id=dv
# Print the share of test rows also found in train, rounded to 4, then the features whose
# serving mean differs from the training mean by over tol (relative), sorted.
train = ["a", "b", "c", "d"]
test = ["c", "d", "e", "f", "g"]
tr_means = {"price": 100.0, "age": 40.0, "qty": 2.0}
sv_means = {"price": 10000.0, "age": 41.0, "qty": 2.5}

def overlap(train, test):
    return 0.0  # TODO

def skew(tr, sv, tol=0.1):
    return []  # TODO

print(round(overlap(train, test), 4))
print(skew(tr_means, sv_means))
```
```python solution id=dv
train = ["a", "b", "c", "d"]
test = ["c", "d", "e", "f", "g"]
tr_means = {"price": 100.0, "age": 40.0, "qty": 2.0}
sv_means = {"price": 10000.0, "age": 41.0, "qty": 2.5}

def overlap(train, test):
    s = set(train)
    return sum(t in s for t in test) / len(test)

def skew(tr, sv, tol=0.1):
    return sorted(k for k in tr if abs(sv[k] - tr[k]) / abs(tr[k]) > tol)

print(round(overlap(train, test), 4))
print(skew(tr_means, sv_means))
```
```text expect id=dv
0.4
['price', 'qty']
```

The `price` jump of 100 times is the signature of dollars becoming cents.

## Exercise: leakage suspects

```python exercise id=suspects
# avail: feature -> time it becomes known, relative to prediction at 0 (above 0 is after).
# auc: feature -> single-feature AUC. Return sorted features that arrive after 0 or have
# auc above limit.
def suspects(avail, auc, limit=0.98):
    return []  # TODO

avail = {"age": 0, "plan": -1, "ticket_code": 0, "refund_processed_at": 5}
auc = {"age": 0.6, "plan": 0.7, "ticket_code": 0.99, "refund_processed_at": 0.8}
print(suspects(avail, auc))
```
```python solution id=suspects
def suspects(avail, auc, limit=0.98):
    return sorted(f for f in avail if avail[f] > 0 or auc[f] > limit)

avail = {"age": 0, "plan": -1, "ticket_code": 0, "refund_processed_at": 5}
auc = {"age": 0.6, "plan": 0.7, "ticket_code": 0.99, "refund_processed_at": 0.8}
print(suspects(avail, auc))
```
```text expect id=suspects
['refund_processed_at', 'ticket_code']
```

## Interview check

**Q: Why validate data if the model trains fine?**
> Bad data fails silently. Training succeeds and accuracy falls later. Validation turns it into a loud pipeline failure.

**Q: What is training-serving skew?**
> Features computed differently online and offline, or different distributions. Share feature code, and compare logged serving features with training data.

**Q: How do you spot leakage?**
> Suspiciously high scores, one dominant feature, a feature available only after the outcome. Use time-based splits and review feature timing.

**Q: How does data validation apply to LLM apps?**
> Corpus checks for RAG (duplicates, empties, staleness, access tags), fine-tuning set checks, and prompt variable checks.

**Q: Why time-based splits?**
> A random split leaks the future. Time splits mimic deployment.

