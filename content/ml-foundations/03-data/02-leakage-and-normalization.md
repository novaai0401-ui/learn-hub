---
title: Data leakage and normalization
description: The kinds of leakage that make models look great offline and fail in production, and standardization, min-max scaling and why scale matters for gradient descent.
minutes: 15
objectives:
  - Recognize target, train-test and temporal leakage
  - Fit preprocessing on training data only, with pipelines
  - Explain why feature scaling speeds up gradient descent
---

## Explain it like I'm 10

Two practical traps sit between your data and an honest model.

**Leakage** is when the model is accidentally shown the answer. A teacher writes exam answers faintly on the homework; students score 100%, then fail the real exam. In data, this happens when a column only exists after the event you predict (like "reason for cancelling" when predicting who cancels), or when you prepare data using the test rows too. Offline scores look wonderful, then collapse in real use.

**Normalization** puts features on similar scales. Describe people by height in metres (about 1.5) and salary in coins (about 50,000), and distance-based methods think only salary matters, while gradient descent zig-zags down a long, thin valley. Rescaling each feature to "steps from average" makes the valley round.

Tiny example: training values 10, 20, 30, 40 have average 25 and spread about 11.2. A new 50 becomes (50 - 25) / 11.2, about 2.24, always using the training average and spread.

Words to know:

- **Leakage**: training information unavailable at prediction time.
- **Target leakage**: a feature secretly containing the answer.
- **Standardization**: subtract the mean, divide by the standard deviation.
- **Min-max scaling**: squeeze values into 0 to 1.
- **Pipeline**: preprocessing bundled with the model, refit correctly each time.
- **Condition number**: how stretched the loss valley is.

## Leakage

**Leakage** is information in training that will not be available at prediction time. Symptoms:
suspiciously high validation scores, one feature with enormous importance, a big offline-online gap.

| Kind | Example |
|---|---|
| **Target leakage** | predicting "will churn" with a feature "cancellation_reason"; "days in hospital" to predict admission |
| **Train-test contamination** | fitting the scaler, imputer, PCA or feature selection on all data before splitting |
| **Temporal leakage** | random split on time series; features computed with future data (rolling means that include the target day) |
| **Group leakage** | the same patient's scans in train and test |
| **Duplicate leakage** | near-duplicate rows across splits (common in scraped text and images) |

The demo below shows the most famous one: selecting features using all the labels on pure noise,
then cross-validating. The "model" looks predictive though the data is random.

```python run
import numpy as np
rng = np.random.default_rng(0)
X = rng.normal(size=(100, 2000))       # pure noise
y = rng.integers(0, 2, size=100)       # random labels: true accuracy is 50%

def select_k(X, y, k=20):              # univariate filter: top-|correlation| features (like SelectKBest)
    Xc = X - X.mean(0); yc = y - y.mean()
    corr = np.abs(Xc.T @ yc) / (np.linalg.norm(Xc, axis=0) * np.linalg.norm(yc))
    return np.argsort(-corr)[:k]

def fit_predict(Xtr, ytr, Xte, steps=200, lr=0.5):   # tiny logistic regression
    w = np.zeros(Xtr.shape[1]); b = 0.0
    for _ in range(steps):
        p = 1 / (1 + np.exp(-(Xtr @ w + b)))
        w -= lr * Xtr.T @ (p - ytr) / len(ytr); b -= lr * np.mean(p - ytr)
    return (Xte @ w + b > 0).astype(int)

folds = np.array_split(np.random.default_rng(1).permutation(100), 5)
def cv(leaky):
    cols_all = select_k(X, y)                         # chosen with ALL labels, test folds included
    accs = []
    for i in range(5):
        te = folds[i]; tr = np.concatenate([folds[j] for j in range(5) if j != i])
        cols = cols_all if leaky else select_k(X[tr], y[tr])   # honest: select inside the fold
        accs.append(np.mean(fit_predict(X[tr][:, cols], y[tr], X[te][:, cols]) == y[te]))
    return float(np.mean(accs))
print("leaky CV accuracy: ", round(cv(True), 2))
print("honest CV accuracy:", round(cv(False), 2))
```

The leaky version reports about 0.76 on labels that are coin flips. The honest version, which selects
features inside each training fold, lands at 0.59: with only 100 rows, one fold's accuracy has a
standard error of about sqrt(0.25/20) ≈ 0.11, so 0.59 is consistent with chance. The gap is the leak.

The fix is always the same: put every fitted step inside a `Pipeline` so it is refit within each fold.
The real scikit-learn code (static here; the cell above is a numpy re-implementation of the same thing):

```python
from sklearn.feature_selection import SelectKBest, f_classif
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline

X_leaky = SelectKBest(f_classif, k=20).fit_transform(X, y)              # WRONG: saw every label
leaky  = cross_val_score(LogisticRegression(max_iter=1000), X_leaky, y, cv=5).mean()
honest = cross_val_score(make_pipeline(SelectKBest(f_classif, k=20),
                                       LogisticRegression(max_iter=1000)), X, y, cv=5).mean()
```

## Normalization

**Standardization** (z-score): `x' = (x - μ) / σ`, giving mean 0 and std 1. **Min-max**: `(x - min)/(max - min)`
to [0, 1], sensitive to outliers. **Robust scaling** uses median and IQR.

Why it matters:
* **Gradient descent**: features on wildly different scales make the loss surface a long thin valley. The gradient points across the valley, so you need a tiny learning rate and many steps. Scaled features make it round.
* **Distance-based models** (k-NN, k-means, SVM with RBF): an unscaled "salary" swamps "age".
* **Regularization** penalizes all weights equally, which only makes sense if features share a scale.
* Trees do **not** need scaling: splits are invariant to monotone transforms.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 200
X = np.column_stack([rng.normal(0, 1, n), rng.normal(0, 100, n)])   # second feature 100x bigger
y = X @ np.array([2.0, 0.03]) + rng.normal(0, 0.1, n)

def gd_steps(X, y, lr, tol=1e-3, max_steps=20000):
    w = np.zeros(X.shape[1])
    for step in range(max_steps):
        g = 2 / len(y) * X.T @ (X @ w - y)
        if np.linalg.norm(g) < tol:
            return step
        w -= lr * g
    return max_steps

lr_raw = 1 / np.linalg.eigvalsh(2 / n * X.T @ X).max()      # largest stable-ish step
Xs = (X - X.mean(0)) / X.std(0)
lr_s = 1 / np.linalg.eigvalsh(2 / n * Xs.T @ Xs).max()
print("steps unscaled:", gd_steps(X, y, lr_raw), "(hit the 20000-step cap; it needs about 95000)")
print("steps scaled:  ", gd_steps(Xs, y - y.mean(), lr_s))
```

The condition number (ratio of the largest to smallest curvature) dictates how many steps gradient
descent needs; standardization brings it near 1.

## Exercise: scale with training statistics

Standardize `X_test` using the mean and std of `X_train` (not its own). Print the scaled test values
rounded to 2 decimals.

```python exercise id=scale
import numpy as np
X_train = np.array([10.0, 20.0, 30.0, 40.0])
X_test = np.array([25.0, 50.0])
# TODO
print(np.round(X_test, 2))
```

```text expect id=scale
[0.   2.24]
```
```python solution id=scale
import numpy as np
X_train = np.array([10.0, 20.0, 30.0, 40.0])
X_test = np.array([25.0, 50.0])
mu, sd = X_train.mean(), X_train.std()
print(np.round((X_test - mu) / sd, 2))
```

## Interview check

**Q: Your model has 99% validation AUC on a hard problem. What do you check?**
> Leakage. Look at feature importances for a single dominant feature, check whether any feature is created after the target event, confirm preprocessing was fitted inside the split, check duplicates and group/time overlap between splits, and test on a truly out-of-time sample.

**Q: Should you fit the scaler before or after splitting?**
> After, on the training data only, then apply it to validation and test. In cross-validation, inside each fold via a Pipeline. The scaler's statistics are learned parameters.

**Q: Why does feature scaling help gradient descent?**
> The learning rate is limited by the steepest direction (largest Hessian eigenvalue) while progress along the flattest direction is proportional to the smallest one, so the steps needed scale with the condition number. Standardization makes curvature similar in all directions.

**Q: Do decision trees need normalization?**
> No. A split threshold on x is equivalent to one on any monotone transform of x. Gradient-boosted trees are scale invariant for the same reason.

**Q: Standardization vs min-max?**
> Standardization is the default for linear models and neural nets and is less distorted by outliers than min-max. Min-max is used when a bounded range is needed (pixel intensities to [0, 1]). Use robust scaling with heavy outliers.
