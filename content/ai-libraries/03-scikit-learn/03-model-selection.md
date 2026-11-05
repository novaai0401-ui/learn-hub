---
title: Model selection, cross-validation and search
description: train_test_split, KFold and StratifiedKFold, cross_validate, GridSearchCV and RandomizedSearchCV, and how to choose a metric honestly.
minutes: 15
objectives:
  - Choose the right splitter for the data (stratified, grouped, time series)
  - Run a grid search over a pipeline and read best_params_
  - Keep a final untouched test set
---

## Explain it like I'm 10

**What it is for:** deciding which model and which settings work best, without fooling yourself.

**Analogy:** a spelling bee coach. If the coach tests you only on the words you practised, you look perfect, but you
have just memorised them. A fair test uses new words. **Cross-validation** is the coach splitting the word list into
5 piles, practising on 4 and testing on the 5th, then rotating, so every word gets used for testing once. The average
of the 5 scores is a fair estimate.

**Grid search** is trying every combination of settings, like trying every flavour of ice cream with every topping,
and keeping the best tasting. The **test set** is a final exam that you lock in a drawer and open only once at the end.

**Tiny example:** `cross_val_score(model, X, y, cv=5)` gives 5 scores, one per pile.

## Splitters

| Splitter | Use when |
|---|---|
| `KFold(shuffle=True, random_state=0)` | regression, i.i.d. rows |
| `StratifiedKFold` | classification, keeps class ratios in each fold (the default for classifiers when `cv=int`) |
| `GroupKFold` / `StratifiedGroupKFold` | rows from the same user or document must stay together |
| `TimeSeriesSplit` | data has time order; always train on the past, test on the future |

Picking the wrong splitter is the most common way to get an inflated score. If the same patient appears in train and
test, the model learns the patient, not the disease.

```python run
import numpy as np
from sklearn.model_selection import StratifiedKFold, GroupKFold, TimeSeriesSplit

y = np.array([0] * 8 + [1] * 4)
for tr, te in StratifiedKFold(n_splits=4, shuffle=True, random_state=0).split(np.zeros(12), y):
    print("test class counts", np.bincount(y[te]).tolist())

groups = np.array([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6])
for tr, te in GroupKFold(n_splits=3).split(np.zeros(12), y, groups):
    assert not set(groups[tr]) & set(groups[te])
print("groups never overlap")

for tr, te in TimeSeriesSplit(n_splits=3).split(np.zeros(12)):
    print("train up to", tr.max(), "test", te.min(), "-", te.max())
```

## Search over a pipeline

```python run
import numpy as np
from sklearn.datasets import make_classification
from sklearn.model_selection import GridSearchCV, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression

X, y = make_classification(n_samples=300, n_features=8, n_informative=4, random_state=0)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)

pipe = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
grid = GridSearchCV(pipe, {"logisticregression__C": [0.01, 0.1, 1, 10]}, cv=5, scoring="roc_auc")
grid.fit(X_tr, y_tr)
print(grid.best_params_)
print(round(grid.best_score_, 2), round(grid.score(X_te, y_te), 2))   # CV AUC on train folds, then the one test look
print(len(grid.cv_results_["mean_test_score"]))
```

`refit=True` (the default) retrains the best configuration on all of `X_tr`, so `grid` itself predicts.
`grid.score(X_te, ...)` is the single honest look at the test set.

`RandomizedSearchCV` samples `n_iter` combinations from distributions (for example `scipy.stats.loguniform(1e-3, 1e2)`).
It beats a grid when only a few hyperparameters matter, which is the usual case. `HalvingGridSearchCV` (still
behind `sklearn.experimental.enable_halving_search_cv`) spends more data on promising candidates. For large spaces,
use Optuna.

## Metrics

Use `accuracy` only when classes are balanced and errors cost the same. Otherwise use `roc_auc`, `average_precision`
(better for rare positives), `f1`, or a cost-weighted metric. For LLM-based classifiers, the same tools apply: run
your prompt as an estimator over a labelled set and compute these metrics.

## Imbalanced classes, calibration and thresholds

**Explain it like I'm 10:** if 99 of 100 emails are fine and 1 is fraud, a lazy guard who says "fine" every time is
right 99% of the time and catches nothing. Accuracy hides that. You need to ask "of the real fraud, how much did we
catch?" (**recall**) and "of what we flagged, how much was really fraud?" (**precision**).

Three separate levers, which interviewers like to see kept apart:

* **Reweighting** (`class_weight="balanced"`, or `sample_weight`) makes rare-class errors cost more during training. It
  moves the decision boundary, but the resulting `predict_proba` is no longer calibrated: it overstates the rare class.
* **Calibration** (`CalibratedClassifierCV(method="sigmoid" | "isotonic")`, fitted on held-out folds) makes predicted
  probabilities match observed frequencies. Check it with `calibration_curve` or the Brier score.
* **Threshold choice**: `predict` uses 0.5. Pick the threshold from costs or a precision target instead, with
  `TunedThresholdClassifierCV` (scikit-learn 1.5+) or by hand as in the SciPy optimize lesson.

Evaluate with `average_precision` (PR-AUC) or recall at a fixed precision, and resample (SMOTE from imbalanced-learn)
only **inside** the pipeline, so each CV fold resamples its own training part.

```python run
import numpy as np
from sklearn.datasets import make_classification
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.metrics import recall_score, precision_score, average_precision_score

X, y = make_classification(n_samples=2000, weights=[0.95], n_features=6, n_informative=3, random_state=0)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, stratify=y, random_state=0)
for cw in [None, "balanced"]:
    m = LogisticRegression(class_weight=cw, max_iter=1000).fit(X_tr, y_tr)
    p = m.predict(X_te); s = m.predict_proba(X_te)[:, 1]
    print(cw, "accuracy", round(float((p == y_te).mean()), 3), "recall", round(recall_score(y_te, p), 2),
          "precision", round(precision_score(y_te, p, zero_division=0), 2),
          "mean P(pos)", round(float(s.mean()), 3), "true rate", round(float(y_te.mean()), 3))
```

Read the output carefully. Unweighted, the model **never predicts the positive class** (recall 0, precision reported as
0 because nothing was flagged), yet its accuracy is about 95%, which is exactly the lazy guard. Its mean predicted
probability matches the true rate, so its probabilities are calibrated even though `predict` at 0.5 is useless: a lower
threshold would fix it. With `balanced` weights, recall jumps to about 0.7 at a low precision (about 0.1), and the mean
predicted probability of the positive class rises to about 0.42 against a true rate of 0.05. That gap is the
miscalibration reweighting causes.

### Exercise: precision, recall and F1 by hand

Write `prf(y_true, y_pred)` for the positive class 1, returning `(precision, recall, f1)` rounded to 3 places (0.0 when
a denominator is 0), and check it against scikit-learn.

```python exercise id=prf
from sklearn.metrics import precision_recall_fscore_support

def prf(y_true, y_pred):
    # TODO
    return None

y_true = [1, 0, 1, 1, 0, 0, 0, 1, 0, 0]
y_pred = [1, 0, 0, 1, 1, 0, 0, 0, 0, 1]
print(prf(y_true, y_pred))
p, r, f, _ = precision_recall_fscore_support(y_true, y_pred, average="binary")
print(prf(y_true, y_pred) == (round(p, 3), round(r, 3), round(f, 3)))
```

```text expect id=prf
(0.5, 0.5, 0.5)
True
```

```python solution id=prf
from sklearn.metrics import precision_recall_fscore_support

def prf(y_true, y_pred):
    tp = sum(t == 1 and p == 1 for t, p in zip(y_true, y_pred))
    fp = sum(t == 0 and p == 1 for t, p in zip(y_true, y_pred))
    fn = sum(t == 1 and p == 0 for t, p in zip(y_true, y_pred))
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return round(precision, 3), round(recall, 3), round(f1, 3)

y_true = [1, 0, 1, 1, 0, 0, 0, 1, 0, 0]
y_pred = [1, 0, 0, 1, 1, 0, 0, 0, 0, 1]
print(prf(y_true, y_pred))
p, r, f, _ = precision_recall_fscore_support(y_true, y_pred, average="binary")
print(prf(y_true, y_pred) == (round(p, 3), round(r, 3), round(f, 3)))
```

By hand: true positives at positions 0 and 3 (2), false positives at 4 and 9 (2), false negatives at 2 and 7 (2), so
precision = recall = 2/4 = 0.5 and F1 = 0.5.

## Exercise: k-fold by hand

Implement `kfold_indices(n, k)` without shuffling: fold sizes differ by at most one, and the first `n % k` folds get
the extra sample (this is exactly scikit-learn's `KFold` rule). Print each fold's test indices for `n=7, k=3`.
Then check that your folds equal `KFold(3)`.

```python exercise id=kfold
from sklearn.model_selection import KFold
import numpy as np

def kfold_indices(n, k):
    folds = []
    # TODO: return a list of lists of test indices
    return folds

mine = kfold_indices(7, 3)
print(mine)
ref = [te.tolist() for _, te in KFold(3).split(np.zeros(7))]
print(mine == ref)
```

```text expect id=kfold
[[0, 1, 2], [3, 4], [5, 6]]
True
```

```python solution id=kfold
from sklearn.model_selection import KFold
import numpy as np

def kfold_indices(n, k):
    folds, start = [], 0
    for i in range(k):
        size = n // k + (1 if i < n % k else 0)
        folds.append(list(range(start, start + size)))
        start += size
    return folds

mine = kfold_indices(7, 3)
print(mine)
ref = [te.tolist() for _, te in KFold(3).split(np.zeros(7))]
print(mine == ref)
```

## Interview check

**Q: Why keep a separate test set if you already cross-validate?**
> The grid search chooses hyperparameters using the CV scores, so `best_score_` is optimistically biased. It is the maximum of several noisy estimates. An untouched test set, or nested cross-validation, gives an unbiased estimate of the chosen configuration.

**Q: When would `StratifiedKFold` still give you a wrong estimate?**
> When rows are not independent: the same user, document or patient in several rows, or time-ordered data. Use `GroupKFold` or `TimeSeriesSplit`. Otherwise near-duplicates end up in both train and test.

**Q: Grid or random search?**
> Random search, when there are more than two or three hyperparameters. Bergstra and Bengio (2012) showed that random sampling explores the important dimensions better for the same budget. Grids are fine for one or two parameters with a few values.

**Q: 2% of your labels are positive. How do you train and evaluate?**
> Stratified splits; PR-AUC or recall at a required precision instead of accuracy; `class_weight="balanced"` or resampling inside the pipeline to move the boundary; then recalibrate with `CalibratedClassifierCV` if you need trustworthy probabilities, because reweighting inflates them; finally choose the threshold from costs (`TunedThresholdClassifierCV` or a sweep). In a grid search with several metrics, set `refit="average_precision"` so the right metric picks the winner.

**Q: How would you evaluate an LLM prompt like a model?**
> Treat the prompt plus model as an estimator: a fixed labelled dataset, a held-out split you do not tune on, standard metrics (accuracy, F1, calibration), and comparisons between prompt versions on the same split. You can wrap it in a sklearn-compatible class so `cross_validate` and metrics work unchanged.
