---
title: Scenarios and ML system design
description: Debugging scenarios such as "your model overfits", "loss is NaN", "accuracy is great but users complain", worked end to end, plus a full ML system design question on fraud detection.
minutes: 28
objectives:
  - Work an overfitting scenario systematically with evidence
  - Triage training failures like NaN losses and flat curves
  - Structure an ML system design answer from requirements to monitoring
---

## Explain it like I'm 10

This page practises "what would you do?" questions: something is broken, or a system needs designing, and you work through it calmly in a sensible order.

Story: a doctor does not hand out random medicine; she checks symptoms and runs the simplest tests first. Debugging a model works the same way. "Loss is NaN"? Check the data first, then the maths (like log of zero), then the optimizer (like a too-high learning rate), then the code.

**System design** is like planning a school fair: who is it for and what must happen, how you will know it went well, what supplies you need, how it runs on the day, and how you will spot and fix problems. The worked example is a card-fraud detector.

Key idea: decide with costs, not a default cut-off. Flag a transaction when the chance of fraud times the money at risk exceeds the cost of bothering a customer.

Tiny example: with a 10-coin false-alarm cost, a 5% chance on a 300-coin purchase is an expected loss of 15 (flag it); 20% on a 20-coin purchase is 4 (let it through).

Words to know:

- **Triage**: checking the likeliest, cheapest causes first.
- **NaN**: "not a number", a broken value.
- **Learning curve**: error versus training-set size.
- **Feature store**: a shared service computing features identically for training and serving.
- **Point-in-time correct**: built only from data available at that moment.
- **Expected cost**: chance of a loss times its size.

## Scenario 1: "Your model overfits. What now?"

Do not list remedies at random. Work the problem:

1. **Confirm**: large train/validation gap on a validation set that is from the production distribution, with no leakage (otherwise you are fixing the wrong thing).
2. **Diagnose with a learning curve**: if the gap closes with more data, data is the lever.
3. **Cheapest effective fixes first**: regularization strength (weight decay, dropout), early stopping, augmentation, reduce capacity, ensembling, better features, more data, transfer learning.
4. **Measure each change** with the same split and several seeds.

The cell below runs that playbook on a deliberately overfit polynomial model.

```python run
import numpy as np
rng = np.random.default_rng(0)
f = lambda x: np.sin(3 * x)
def data(n): x = rng.uniform(-1, 1, n); return x, f(x) + rng.normal(0, 0.2, n)
x_tr, y_tr = data(25); x_va, y_va = data(500)
def feats(x, deg=12): return np.vander(x, deg + 1, increasing=True)
def fit(x, y, lam=0.0, deg=12):
    X = feats(x, deg); I = np.eye(X.shape[1]); I[0, 0] = 0          # do not penalize the intercept
    return np.linalg.solve(X.T @ X + lam * I, X.T @ y)
def mse(w, x, y, deg=12): return float(np.mean((feats(x, deg) @ w - y) ** 2))

w = fit(x_tr, y_tr)
print(f"baseline deg 12: train {mse(w, x_tr, y_tr):.3f}  val {mse(w, x_va, y_va):.3f}   <- overfit")
for lam in [1e-3, 1e-2, 1e-1, 1.0]:
    w = fit(x_tr, y_tr, lam)
    print(f"ridge lam={lam:<6} train {mse(w, x_tr, y_tr):.3f}  val {mse(w, x_va, y_va):.3f}")
w = fit(x_tr, y_tr, deg=4)
print(f"smaller model deg 4: train {mse(w, x_tr, y_tr, 4):.3f}  val {mse(w, x_va, y_va, 4):.3f}")
x_more, y_more = data(200)
w = fit(x_more, y_more)
print(f"8x more data, deg 12: train {mse(w, x_more, y_more):.3f}  val {mse(w, x_va, y_va):.3f}")
```

Every remedy closes the gap; more data does it without changing the model. The noise floor is 0.04.

## Scenario 2: "The loss is NaN after 200 steps."

Triage in this order: (1) data: NaN/inf in inputs or labels, division by zero in features; (2) numerics:
log of 0 (use fused log-softmax/BCE-with-logits), exp overflow, fp16 overflow (use bf16 or a grad
scaler); (3) optimization: LR too high, missing warmup, no gradient clipping, exploding gradients (log
gradient norms); (4) code: wrong loss target dtype or shape, dividing by a batch size of zero. Use
`torch.autograd.set_detect_anomaly(True)` to find the first op producing NaN.

## Scenario 3: "Training loss is flat from step 0."

LR far too low or too high, gradients not flowing (`requires_grad=False`, `detach()`, forgetting
`opt.step()` or `zero_grad` placement), all-dead ReLUs, labels shuffled independently of inputs, a
learning-rate scheduler at zero. Overfit one batch to separate data bugs from model bugs.

## Scenario 4: "Offline accuracy 95%, users say it is useless."

The metric does not reflect the task (accuracy on imbalanced data, average over easy cases), the test set
is not production (different time, region, device), the threshold is wrong for the use case, latency is
too high, or there is a feedback loop. Talk to users, sample failures, slice metrics by segment.

## System design: real-time card fraud detection

A structure that works for any ML design question:

1. **Requirements**: decision per transaction in under 100 ms; fraud rate about 0.1%; false positives annoy customers (declined cards), misses cost money; labels (chargebacks) arrive weeks later.
2. **Metric**: business cost = cost_FN·FN + cost_FP·FP; offline proxy PR-AUC and recall at a fixed FPR; online: fraud loss rate, decline rate, customer complaints.
3. **Data and labels**: transactions, card and merchant history, device, geography. Labels delayed and noisy (not all fraud is reported). Split **by time**.
4. **Features**: velocity aggregates (transactions in the last 1 h / 24 h per card), amount vs the card's usual, merchant risk, distance from last transaction, device novelty. Computed point-in-time correct, from a feature store shared by training and serving.
5. **Model**: gradient-boosted trees (fast, strong on tabular data), class weights, calibrated probabilities; rules engine in front for hard constraints; maybe a sequence or graph model later.
6. **Serving**: online scoring service with a p99 latency budget, features from a low-latency store, thresholds per segment, a "review" band sent to human analysts.
7. **Feedback and retraining**: analyst decisions and chargebacks become labels; retrain weekly; watch for adversarial drift (fraudsters adapt).
8. **Monitoring**: feature drift (PSI), score distribution, decline rate, latency, delayed-label precision/recall; canary deployment and rollback.

The decision rule is a small, exact calculation; interviewers often ask for it.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 200_000
y = (rng.random(n) < 0.001).astype(int)
score = np.clip(rng.normal(0.2, 0.12, n) + y * rng.normal(0.45, 0.15, n), 0, 1)
amount = rng.lognormal(3.5, 1.0, n)
cost_fp = 5.0                                   # support call, annoyed customer
def total_cost(t):
    flag = score >= t
    missed = amount[(y == 1) & ~flag].sum()     # we lose the transaction amount on a miss
    return missed + cost_fp * ((y == 0) & flag).sum(), int(flag.sum())
for t in [0.4, 0.5, 0.6, 0.7]:
    c, flagged = total_cost(t)
    print(f"threshold {t}: cost {c:,.0f}  flagged {flagged}")
best = min(np.arange(0.3, 0.9, 0.01), key=lambda t: total_cost(t)[0])
print("cost-optimal threshold:", round(float(best), 2))
```

The best threshold comes from costs, not from 0.5. In production you would make it amount-aware: flag
when `p · amount > cost_fp`.

## Exercise: the expected-cost decision rule

Flag a transaction when `p * amount > cost_fp`. Print the indices of transactions to flag.

```python exercise id=costrule
import numpy as np
p = np.array([0.01, 0.2, 0.05, 0.6, 0.002])
amount = np.array([1000.0, 20.0, 300.0, 5.0, 50000.0])
cost_fp = 10.0
# TODO
print([])
```

```text expect id=costrule
[2, 4]
```
```python solution id=costrule
import numpy as np
p = np.array([0.01, 0.2, 0.05, 0.6, 0.002])
amount = np.array([1000.0, 20.0, 300.0, 5.0, 50000.0])
cost_fp = 10.0
print(np.nonzero(p * amount > cost_fp)[0].tolist())
```

By hand: expected losses are 10, 4, 15, 3 and 100, so flag indices 2 and 4 (index 0 is exactly 10, not more).

## Exercise: triage order

Sort these NaN-loss checks into the order recommended above (data, numerics, optimization, code) and
print them.

```python exercise id=triage
checks = {"lower the learning rate": "optimization", "check inputs for inf": "data",
          "use BCEWithLogitsLoss": "numerics", "check the target dtype": "code"}
order = ["data", "numerics", "optimization", "code"]
# TODO: print the checks sorted by their category's position in `order`
print([])
```

```text expect id=triage
['check inputs for inf', 'use BCEWithLogitsLoss', 'lower the learning rate', 'check the target dtype']
```
```python solution id=triage
checks = {"lower the learning rate": "optimization", "check inputs for inf": "data",
          "use BCEWithLogitsLoss": "numerics", "check the target dtype": "code"}
order = ["data", "numerics", "optimization", "code"]
print(sorted(checks, key=lambda c: order.index(checks[c])))
```

## Interview check

**Q: Your model overfits. Walk me through what you do.**
> Confirm the gap on a representative, leak-free validation set; plot learning curves to see whether data would help; then apply the cheapest effective fixes (regularization, early stopping, augmentation, smaller model, ensembling, more or better data, transfer learning), measuring each with fixed splits and multiple seeds.

**Q: How do you structure an ML system design answer?**
> Requirements and constraints, the metric (offline proxy and online business metric), data and labels, features (point-in-time correct), model choice and baseline, training pipeline, serving architecture and latency, feedback loop and retraining, monitoring and rollout. State trade-offs at each step.

**Q: How do you handle labels that arrive weeks later?**
> Train on matured windows only, use proxy or early signals for monitoring, sample and label manually for fresh estimates, and account for the delay in validation splits (a gap between train end and validation start).

**Q: How do you pick the decision threshold for a fraud model?**
> From the expected cost: flag when p × loss_if_fraud > cost_of_false_positive, using calibrated probabilities, validated on a time-based holdout and revisited as costs or the fraud rate change.

**Q: Fraudsters adapt to your model. What do you do?**
> Retrain frequently, monitor drift and the score distribution, keep a rules layer for fast response, use features that are expensive to fake (device, network, behavioural history), explore anomaly detection for unseen patterns, and run periodic red-team reviews.
