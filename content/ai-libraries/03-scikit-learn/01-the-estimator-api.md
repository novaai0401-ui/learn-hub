---
title: "The estimator API: fit, predict, transform"
description: The one contract every scikit-learn object follows, why it is designed that way, and how hyperparameters differ from learned attributes.
minutes: 14
objectives:
  - Use fit, predict, predict_proba, transform and score correctly
  - Tell constructor hyperparameters from learned attributes with a trailing underscore
  - Explain get_params, set_params and clone
---

## Explain it like I'm 10

**What it is for:** scikit-learn (imported as `sklearn`) is a toolbox of ready-made machine-learning methods for
tables of data, such as "will this customer leave?" from a spreadsheet.

**Analogy:** every tool in the box has the same two buttons. **fit** means "study these examples", like a student
reading worked answers. **predict** means "now answer new questions". Some tools have a **transform** button instead,
which means "tidy this data up", like a pencil sharpener: it does not answer anything, it just changes the input.
Because every tool has the same buttons, you can swap one for another without rewriting your program.

**Tiny example:** `model.fit(hours_studied, passed)` learns from past students, then
`model.predict([[6]])` guesses whether a student who studied 6 hours will pass.

Words: **features** (usually `X`) are the input columns; the **target** or **label** (`y`) is the answer column;
a **hyperparameter** is a setting you choose before training, like how strict the model should be.

## The contract

scikit-learn's API paper (Buitinck et al., 2013) describes three interfaces, which every object follows:

| Interface | Methods | Examples |
|---|---|---|
| Estimator | `fit(X, y=None)` returns `self` | everything |
| Predictor | `predict(X)`, often `predict_proba`, `decision_function`, `score` | `LogisticRegression`, `RandomForestClassifier` |
| Transformer | `transform(X)`, `fit_transform(X)` | `StandardScaler`, `OneHotEncoder`, `PCA` |

Design rules that interviewers probe:

* **The constructor only stores hyperparameters.** No validation or work happens in `__init__`, so `clone` and
  grid search can rebuild an estimator from `get_params()`.
* **Learned state ends in an underscore**: `coef_`, `classes_`, `mean_`, `n_features_in_`. If it has no underscore,
  you set it. If it has one, `fit` set it.
* **`fit` returns `self`**, so `model.fit(X, y).predict(X2)` chains.
* `X` is 2-D, shape `(n_samples, n_features)`. A single sample is `[[...]]`, not `[...]`.

```python run
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.base import clone

X = np.array([[1.0], [2.0], [3.0], [4.0], [5.0], [6.0]])   # hours studied
y = np.array([0, 0, 0, 1, 1, 1])                            # passed?

clf = LogisticRegression(C=1.0)
print(clf.get_params()["C"], hasattr(clf, "coef_"))
clf.fit(X, y)
print(clf.classes_.tolist(), clf.n_features_in_, round(float(clf.coef_[0, 0]), 4) > 0)
print(clf.predict([[2.0], [5.5]]).tolist())
print(np.round(clf.predict_proba([[3.5]]), 4).tolist())
print(round(clf.score(X, y), 4))

sc = StandardScaler().fit(X)
print(sc.mean_.tolist(), np.round(sc.transform([[3.5]]), 4).tolist())

fresh = clone(clf)                    # same hyperparameters, no learned state
print(hasattr(fresh, "coef_"), fresh.get_params()["C"])
```

`predict_proba` at 3.5 is 0.5 for each class, because 3.5 is exactly halfway between the two groups and the data
is symmetric around it.

## fit_transform and why it exists

`fit_transform(X)` equals `fit(X).transform(X)` but can be faster (PCA computes both at once). Use it **only on
training data**. On test data you call `transform` alone, so the test set never influences the learned statistics.

## Exercise: a minimal estimator of your own

Write `MeanClassifier`, a `BaseEstimator` and `ClassifierMixin` subclass. `fit` stores `classes_` and the per-class
feature means as `means_`. `predict` returns the class whose mean is nearest (Euclidean). `ClassifierMixin` then
gives you `score` for free.

```python exercise id=meanclf
import numpy as np
from sklearn.base import BaseEstimator, ClassifierMixin

class MeanClassifier(ClassifierMixin, BaseEstimator):
    def fit(self, X, y):
        # TODO: set self.classes_ and self.means_ (shape: n_classes x n_features)
        return self

    def predict(self, X):
        # TODO
        return np.zeros(len(X), dtype=int)

X = np.array([[0, 0], [1, 0], [0, 1], [5, 5], [6, 5], [5, 6]], dtype=float)
y = np.array([0, 0, 0, 1, 1, 1])
m = MeanClassifier().fit(X, y)
print(np.round(m.means_, 4).tolist())
print(m.predict(np.array([[1.0, 1.0], [4.0, 4.0]])).tolist())
print(m.score(X, y))
```

```text expect id=meanclf
[[0.3333, 0.3333], [5.3333, 5.3333]]
[0, 1]
1.0
```

```python solution id=meanclf
import numpy as np
from sklearn.base import BaseEstimator, ClassifierMixin

class MeanClassifier(ClassifierMixin, BaseEstimator):
    def fit(self, X, y):
        self.classes_ = np.unique(y)
        self.means_ = np.array([X[y == c].mean(axis=0) for c in self.classes_])
        return self

    def predict(self, X):
        d = ((X[:, None, :] - self.means_[None, :, :]) ** 2).sum(-1)
        return self.classes_[d.argmin(axis=1)]

X = np.array([[0, 0], [1, 0], [0, 1], [5, 5], [6, 5], [5, 6]], dtype=float)
y = np.array([0, 0, 0, 1, 1, 1])
m = MeanClassifier().fit(X, y)
print(np.round(m.means_, 4).tolist())
print(m.predict(np.array([[1.0, 1.0], [4.0, 4.0]])).tolist())
print(m.score(X, y))
```

The mixin goes **first** in the bases (`ClassifierMixin, BaseEstimator`). Recent scikit-learn versions rely on that
order for tags.

## Interview check

**Q: Why must `__init__` not validate or transform its arguments?**
> `clone`, `get_params` and `set_params` rebuild estimators from the constructor arguments. Grid search sets parameters with `set_params` and refits. If `__init__` changed the values, a clone would differ from the original. Validation belongs in `fit`.

**Q: What does the trailing underscore mean?**
> The attribute was learned by `fit`, such as `coef_`, `classes_` or `feature_names_in_`. `check_is_fitted` uses those attributes to decide whether the estimator is fitted, and raises `NotFittedError` otherwise.

**Q: Difference between `predict_proba` and `decision_function`?**
> `predict_proba` returns calibrated-looking probabilities per class, summing to 1. `decision_function` returns raw scores, such as signed distance to the hyperplane or logits. Not every model has both. For ranking and ROC AUC either works; for thresholds you trust, calibrate with `CalibratedClassifierCV`.

**Q: Why is `X` always 2-D?**
> Consistency: rows are samples, columns are features, for every estimator. A 1-D array is ambiguous (one sample with many features, or many samples with one feature), so sklearn raises an error and asks you to reshape.

**Q: What does `clone` give you?**
> A new, unfitted estimator with the same hyperparameters, deep-copied. Cross-validation clones the estimator for each fold so no learned state leaks between folds.
