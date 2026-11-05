---
title: Cross-validation, early stopping and dropout
description: k-fold, stratified, group and time-series cross-validation implemented, nested CV, early stopping with patience, and dropout with inverted scaling.
minutes: 17
objectives:
  - Implement k-fold, stratified and time-series splits and map them to the scikit-learn splitters
  - Implement early stopping with patience and best-weight restore
  - Implement inverted dropout and explain train vs eval mode
---

## Explain it like I'm 10

Three everyday tools for honest scores and less overfitting.

- **Cross-validation**: with little data, one practice quiz is a noisy test. Cut the data into 5 slices; train on 4, quiz on the fifth, and rotate until every slice has been the quiz once, like every child taking a turn as quizmaster. Average the scores. For time-based data, only ever quiz on the future. If those scores also pick your settings, the best one is too rosy; **nested** cross-validation wraps another round around the choosing.
- **Early stopping**: practising piano helps, until you start memorising your own mistakes. Check the quiz score after each round, remember your best, and stop once it has not improved for a few rounds, returning to that best version.
- **Dropout**: in training, randomly sit some team members out each play, so nobody relies on one star. Survivors' outputs are scaled up so the total stays the same. In the real match everyone plays.

Tiny example: quiz losses 1.0, 0.8, 0.7, 0.72, 0.69, 0.71, 0.70. Number the rounds 0, 1, 2 and so on, as the code does. Best is round 4 (0.69); rounds 5 and 6 fail to beat it, so with patience 2 you stop at round 6 and restore round 4.

Words to know:

- **Fold**: one slice in cross-validation.
- **Stratified / group / time-series split**: keep class shares, keep a person together, respect time order.
- **Patience**: non-improving rounds allowed before stopping.
- **Inverted dropout**: scaling survivors up in training so testing needs no change.
- **Train / eval mode**: dropout switched on or off.

## k-fold cross-validation

Split the data into k folds. Train k times, each time validating on a different fold, and average.
Every example is used for validation exactly once, so the estimate uses all the data and comes with a
spread (the std across folds). k = 5 or 10 is typical. Cost: k trainings.

| Splitter | Use when |
|---|---|
| `KFold(shuffle=True)` | i.i.d. data |
| `StratifiedKFold` | classification, especially imbalanced (the default in `cross_val_score` for classifiers) |
| `GroupKFold` | several rows per user or patient |
| `TimeSeriesSplit` | temporal data: train on the past, validate on the next block, expanding window |
| leave-one-out | tiny datasets (n trainings, high variance estimate) |

**Nested CV**: when you tune hyperparameters with CV, the best CV score is optimistic (you selected
it). An outer CV loop around the whole tuning procedure gives an unbiased estimate.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 300                                                   # synthetic binary task, 30% positives, 5 features
y = (rng.uniform(size=n) < 0.3).astype(int)
X = rng.normal(size=(n, 5)) + 1.2 * y[:, None] * np.array([1, 0.5, 0, 0, 0])

def fit_score(Xtr, ytr, Xva, yva, steps=300, lr=0.5):   # scaler fitted on the TRAIN fold + logistic regression
    mu, sd = Xtr.mean(0), Xtr.std(0); Xtr = (Xtr - mu) / sd; Xva = (Xva - mu) / sd
    w = np.zeros(Xtr.shape[1]); b = 0.0
    for _ in range(steps):
        p = 1 / (1 + np.exp(-(Xtr @ w + b)))
        w -= lr * Xtr.T @ (p - ytr) / len(ytr); b -= lr * np.mean(p - ytr)
    return float(np.mean((Xva @ w + b > 0) == yva))

def kfold(n, k, seed=0):
    folds = np.array_split(np.random.default_rng(seed).permutation(n), k)
    for i in range(k):
        yield np.concatenate([folds[j] for j in range(k) if j != i]), folds[i]
def stratified_kfold(y, k, seed=0):                      # deal each class's rows round-robin into k folds
    r = np.random.default_rng(seed); fold_of = np.empty(len(y), int)
    for c in np.unique(y):
        idx = r.permutation(np.flatnonzero(y == c)); fold_of[idx] = np.arange(len(idx)) % k
    for i in range(k):
        yield np.flatnonzero(fold_of != i), np.flatnonzero(fold_of == i)

for name, splits in [("plain 5-fold     ", kfold(n, 5)), ("stratified 5-fold", stratified_kfold(y, 5))]:
    scores, pos = [], []
    for tr, va in splits:
        scores.append(fit_score(X[tr], y[tr], X[va], y[va])); pos.append(int(y[va].sum()))
    print(name, "acc", round(float(np.mean(scores)), 3), "+/-", round(float(np.std(scores)), 3), " positives per fold", pos)

def time_series_split(n, n_splits):                      # expanding window, like sklearn's TimeSeriesSplit
    size, off = n // (n_splits + 1), n % (n_splits + 1)    # the remainder goes to the first train block
    for i in range(1, n_splits + 1):
        end = off + i * size
        yield np.arange(0, end), np.arange(end, end + size)
for tr, va in time_series_split(12, 3):
    print("time split train", tr.tolist(), "val", va.tolist())
```

Plain k-fold gave folds with 11 to 22 positives; stratified folds get 15 or 16 each. The time splits are
an expanding window with test size `n // (n_splits + 1)`, the same indices scikit-learn's
`TimeSeriesSplit(n_splits=3)` returns. The splitters and the leak-free scaler-inside-the-fold pattern,
in real scikit-learn (static here; importing sklearn costs seconds in the browser):

```python
from sklearn.model_selection import (cross_val_score, StratifiedKFold, GroupKFold,
                                     TimeSeriesSplit, GridSearchCV)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression

pipe = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))   # scaler refit per fold
scores = cross_val_score(pipe, X, y, cv=StratifiedKFold(5, shuffle=True, random_state=0))
cross_val_score(pipe, X, y, groups=user_ids, cv=GroupKFold(5))

# Nested CV: the inner GridSearchCV tunes, the outer loop scores the whole tuning procedure
inner = GridSearchCV(pipe, {"logisticregression__C": [0.01, 0.1, 1, 10]}, cv=3)
outer_scores = cross_val_score(inner, X, y, cv=5)
```

### Nested CV, demonstrated

On pure-noise labels, try 30 "hyperparameter settings" and report the best 5-fold CV score. Then do the
same tuning **inside** each fold of an outer CV:

```python run
import numpy as np
rng = np.random.default_rng(0)
X = rng.normal(size=(120, 50)); y = rng.integers(0, 2, 120)   # pure noise: true accuracy is 0.5
configs = [rng.choice(50, 5, replace=False) for _ in range(30)] # 30 "hyperparameter settings" (feature subsets)

def acc(cols, tr, va):                                          # nearest-centroid classifier
    m0, m1 = X[tr][y[tr] == 0][:, cols].mean(0), X[tr][y[tr] == 1][:, cols].mean(0)
    d0 = ((X[va][:, cols] - m0) ** 2).sum(1); d1 = ((X[va][:, cols] - m1) ** 2).sum(1)
    return np.mean((d1 < d0) == y[va])
def cv(idx, cols, k=5):
    f = np.array_split(idx, k)
    return np.mean([acc(cols, np.concatenate(f[:i] + f[i + 1:]), f[i]) for i in range(k)])

idx = rng.permutation(120)
best_inner = max(cv(idx, c) for c in configs)                  # tune on CV, report the best CV score
outer, folds = [], np.array_split(idx, 5)
for i in range(5):                                              # nested: tuning happens inside each outer fold
    tr = np.concatenate(folds[:i] + folds[i + 1:])
    chosen = max(configs, key=lambda c: cv(tr, c))
    outer.append(acc(chosen, tr, folds[i]))
print("best CV score after tuning (optimistic):", round(float(best_inner), 3))
print("nested CV estimate:                     ", round(float(np.mean(outer)), 3))
```

The tuned model's best CV score, 0.60, is pure selection bias: the maximum of 30 noisy estimates of
0.5. The nested estimate, 0.533, is close to the truth, within the roughly ±0.05 noise of 120 rows.
Two follow-ups interviewers ask. **Which model do you ship?** Nested CV evaluates the **procedure**
(tune, then fit). To ship, run that procedure once on all the data; the nested score is the estimate
for it. **Is it expensive?** Yes, k_outer × k_inner × n_configs fits. With lots of data, a single
held-out test set used once does the same job.

## Early stopping

Track validation loss each epoch. Keep the weights from the best epoch; stop when it has not improved
for `patience` epochs; restore the best weights. It is cheap regularization: the number of steps acts
like a capacity limit (for linear models it is close to L2).

```python run
import numpy as np
rng = np.random.default_rng(0)
n, d = 22, 20                                       # barely more rows than features, noisy labels
X = rng.normal(size=(n, d)); w_true = np.zeros(d); w_true[:3] = [1.0, -1.0, 0.5]
y = X @ w_true + rng.normal(0, 1.0, n)
Xv = rng.normal(size=(300, d)); yv = Xv @ w_true + rng.normal(0, 1.0, 300)

w = np.zeros(d); best = (np.inf, None, -1); patience, bad = 20, 0
for epoch in range(2000):
    w -= 0.02 * 2 / n * X.T @ (X @ w - y)
    val = np.mean((Xv @ w - yv) ** 2)
    if val < best[0] - 1e-6:
        best = (val, w.copy(), epoch); bad = 0
    else:
        bad += 1
        if bad >= patience:
            break
w = best[1]                                         # restore best weights
print("stopped at epoch", epoch, " best epoch", best[2], " best val MSE", round(float(best[0]), 4))
print("train MSE at best:", round(float(np.mean((X @ w - y) ** 2)), 4))
print("val MSE if we had trained 2000 epochs instead: about 5.2 (it keeps fitting noise)")
```

## Dropout

During training, zero each activation with probability p and scale the survivors by `1/(1-p)`
(**inverted dropout**), so the expected activation is unchanged and inference needs no rescaling. At
evaluation, dropout is off. It prevents co-adaptation of neurons and behaves like training an
ensemble of thinned networks. Typical p: 0.1 in transformers, 0.5 in old fully connected layers.

This is why you must call `model.train()` and `model.eval()` in PyTorch: dropout and batch norm behave
differently in the two modes. Forgetting `eval()` gives noisy, worse predictions.

```python run
import numpy as np
def dropout(a, p, training, rng):
    if not training or p == 0:
        return a
    mask = rng.random(a.shape) >= p
    return a * mask / (1 - p)
rng = np.random.default_rng(0)
a = np.ones(100000)
out = dropout(a, 0.3, True, rng)
print("fraction zeroed:", round(float(np.mean(out == 0)), 3), " mean preserved:", round(float(out.mean()), 3))
print("eval mode unchanged:", np.array_equal(dropout(a, 0.3, False, rng), a))
```

## Exercise: k-fold indices

Implement `kfold(n, k)` without shuffling: fold i is a contiguous block (use `np.array_split`). Print
each validation fold as a list for n=7, k=3.

```python exercise id=kfold
import numpy as np
def kfold(n, k):
    # TODO: yield (train_idx, val_idx)
    yield np.arange(n), np.arange(n)
for tr, va in kfold(7, 3):
    print(va.tolist(), len(tr))
```

```text expect id=kfold
[0, 1, 2] 4
[3, 4] 5
[5, 6] 5
```
```python solution id=kfold
import numpy as np
def kfold(n, k):
    folds = np.array_split(np.arange(n), k)
    for i in range(k):
        yield np.concatenate([folds[j] for j in range(k) if j != i]), folds[i]
for tr, va in kfold(7, 3):
    print(va.tolist(), len(tr))
```

## Exercise: early stopping logic

Given a list of validation losses, return the epoch you would restore and the epoch training stops at,
with patience 2 (stop after 2 consecutive epochs without a new best).

```python exercise id=earlystop
val = [1.0, 0.8, 0.7, 0.72, 0.69, 0.71, 0.70, 0.75]
def early_stop(val, patience):
    # TODO: return (best_epoch, stop_epoch)
    return 0, 0
print(early_stop(val, 2))
```

```text expect id=earlystop
(4, 6)
```
```python solution id=earlystop
val = [1.0, 0.8, 0.7, 0.72, 0.69, 0.71, 0.70, 0.75]
def early_stop(val, patience):
    best, best_e, bad = float("inf"), -1, 0
    for e, v in enumerate(val):
        if v < best:
            best, best_e, bad = v, e, 0
        else:
            bad += 1
            if bad >= patience:
                return best_e, e
    return best_e, len(val) - 1
print(early_stop(val, 2))
```

## Interview check

**Q: Why use k-fold CV instead of one validation split?**
> With limited data, one split gives a noisy estimate that depends on which rows landed where. k-fold uses every row for validation once, averages k estimates and reports their spread, at k times the cost. With large data a single held-out set is fine.

**Q: How do you cross-validate a time-series model?**
> Forward chaining (TimeSeriesSplit): train on an expanding (or rolling) window of the past and validate on the following block, optionally with a gap to avoid leakage from lagged features. Never shuffle across time.

**Q: What is nested cross-validation for?**
> Unbiased performance estimation when hyperparameters are tuned by CV. The inner loop picks hyperparameters; the outer loop evaluates the entire tuning procedure on folds the inner loop never saw.

**Q: How does dropout work, and why scale by 1/(1-p)?**
> Each unit is zeroed with probability p during training. Scaling survivors by 1/(1-p) keeps the expected activation equal to the no-dropout value, so at inference you simply turn dropout off. It regularizes by preventing co-adaptation, like averaging an ensemble of subnetworks.

**Q: Why is early stopping a form of regularization?**
> Training longer lets weights grow and fit noise; stopping at the validation optimum limits effective capacity. For linear least squares with GD from zero, early stopping approximates L2 regularization with λ about 1/(ηt).
