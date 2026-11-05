---
title: Gradient boosting
description: Boosting as gradient descent in function space, a gradient-boosted regressor built from stumps, shrinkage, AdaBoost in brief, and what XGBoost, LightGBM and CatBoost add.
minutes: 18
objectives:
  - Implement gradient boosting for squared error
  - Explain residuals as negative gradients
  - Tune learning rate, number of trees and depth with early stopping
---

## Explain it like I'm 10

Gradient boosting builds a strong model from many weak ones, added one at a time, each fixing the mistakes the earlier ones left. It is the usual winner on spreadsheet-style data.

Story: a team paints a wall to match a picture. The first painter covers it in one average colour. The second looks only at where it still differs and paints a light correction; the third corrects what is still wrong, and so on. Each is unskilled, but together they get very close. Painting each correction lightly (the **learning rate**) stops anyone overdoing it.

Where the picture stops working: add painters forever and they start copying smudges and dust in the picture, which is overfitting. So you watch a separate check picture and stop when it stops improving.

Tiny example: true values 1, 2, 5, 8. Start at the average, 4. Leftover errors are -3, -2, 1, 4. A one-question tree says "left about -2.5, right about +2.5". Adding half of that gives 2.75, 2.75, 5.25, 5.25: closer.

Words to know:

- **Weak learner / stump**: a very simple model, like a one-split tree.
- **Residual**: truth minus current prediction.
- **Negative gradient**: the residual's general form for any loss.
- **Shrinkage**: how much of each new tree to add.
- **Early stopping**: stop when validation loss stops improving.
- **Histogram binning**: bucketing values to search splits fast.
- **Hessian**: the loss's curvature, which XGBoost also uses.

## The idea

Build an additive model `F(x) = F₀ + η h₁(x) + η h₂(x) + ...` one weak learner at a time. Each new tree
`h_m` is fitted to the **negative gradient of the loss** with respect to the current predictions:

`r_i = -∂L(y_i, F(x_i)) / ∂F(x_i)`

For squared error `L = ½(y - F)²`, the negative gradient is `y - F`: the **residual**. So "fit the
residuals" is gradient descent where each step is a tree. For log loss the negative gradient is
`y - p`. `η` (shrinkage, learning rate) scales each tree's contribution; smaller η needs more trees but
generalizes better.

## From scratch with stumps

```python run
import numpy as np
rng = np.random.default_rng(0)
x = np.sort(rng.uniform(0, 6, 120)); y = np.sin(x) + rng.normal(0, 0.2, 120)
xv = np.sort(rng.uniform(0, 6, 300)); yv = np.sin(xv) + rng.normal(0, 0.2, 300)

def fit_stump(x, r):
    best = (np.inf, None, 0.0, 0.0)
    for t in np.unique(x)[:-1]:
        m = x <= t
        lv, rv = r[m].mean(), r[~m].mean()
        sse = ((r[m] - lv) ** 2).sum() + ((r[~m] - rv) ** 2).sum()
        if sse < best[0]:
            best = (sse, t, lv, rv)
    _, t, lv, rv = best
    return lambda q: np.where(q <= t, lv, rv)

def boost(x, y, n_rounds, lr):
    F0 = y.mean(); trees = []
    F = np.full_like(y, F0)
    for _ in range(n_rounds):
        r = y - F                     # negative gradient of squared error
        h = fit_stump(x, r)
        F = F + lr * h(x); trees.append(h)
    return lambda q: F0 + lr * sum(h(q) for h in trees)

for rounds in [1, 10, 50, 200]:
    f = boost(x, y, rounds, 0.3)
    print(f"rounds {rounds:<4} train MSE {np.mean((f(x) - y)**2):.4f}  val MSE {np.mean((f(xv) - yv)**2):.4f}")
```

Each stump alone is a terrible model (one step). Summed, they trace the sine curve. Training error keeps
falling with rounds; validation error bottoms out, so in practice you use **early stopping** on a
validation set to pick the number of rounds.

## The knobs

| Hyperparameter | Effect |
|---|---|
| `n_estimators` | more rounds: lower bias, eventually overfits. Use early stopping |
| `learning_rate` (η) | 0.01 to 0.3. Lower is better but needs more trees |
| `max_depth` / `num_leaves` | 3 to 8. Depth sets the order of feature interactions |
| `subsample`, `colsample` | row and column sampling per tree (stochastic GB): regularizes |
| `min_child_weight`, `lambda`, `alpha` | leaf regularization |

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 1500                                                     # 4 features, non-linear boundary, noisy labels
X = rng.normal(size=(n, 4))
logit = 2 * np.sin(2 * X[:, 0]) + X[:, 1] ** 2 - 1 + X[:, 2] * X[:, 3]
y = (rng.uniform(size=n) < 1 / (1 + np.exp(-2 * logit))).astype(float)
tr, va, te = slice(0, 900), slice(900, 1200), slice(1200, 1500)

# 1) histogram binning (LightGBM / HistGradientBoosting): 32 quantile bins per feature, computed once
edges = [np.quantile(X[tr, j], np.linspace(0, 1, 33)[1:-1]) for j in range(4)]
B = np.column_stack([np.searchsorted(edges[j], X[:, j]) for j in range(4)])   # bin index 0..31

def fit_tree(Bt, g, h, depth=2, lam=1.0):
    """Newton tree: split gain and leaf value from gradient sums G and Hessian sums H (XGBoost formula)."""
    G, H = g.sum(), h.sum()
    if depth == 0:
        return -G / (H + lam)                               # leaf weight w* = -G / (H + lambda)
    best = (0.0, None, None)
    for j in range(Bt.shape[1]):
        gl = np.cumsum(np.bincount(Bt[:, j], g, 32))[:-1]; hl = np.cumsum(np.bincount(Bt[:, j], h, 32))[:-1]
        gain = gl**2 / (hl + lam) + (G - gl)**2 / (H - hl + lam) - G**2 / (H + lam)
        k = int(np.argmax(gain))
        if gain[k] > best[0]: best = (gain[k], j, k)
    if best[1] is None:
        return -G / (H + lam)
    _, j, k = best; m = Bt[:, j] <= k
    return (j, k, fit_tree(Bt[m], g[m], h[m], depth - 1, lam), fit_tree(Bt[~m], g[~m], h[~m], depth - 1, lam))

def predict_tree(t, Bq):
    if not isinstance(t, tuple): return np.full(len(Bq), t)
    j, k, l, r = t; m = Bq[:, j] <= k; out = np.empty(len(Bq))
    out[m] = predict_tree(l, Bq[m]); out[~m] = predict_tree(r, Bq[~m]); return out

logloss = lambda F, y: float(np.mean(np.logaddexp(0, F) - y * F))
S = {"tr": tr, "va": va, "te": te}
p0 = y[tr].mean(); F = {s: np.full(len(y[S[s]]), np.log(p0 / (1 - p0))) for s in S}   # F0 = log-odds of the base rate
lr, best, best_round, patience = 0.1, np.inf, 0, 10
for m in range(1, 301):
    p = 1 / (1 + np.exp(-F["tr"]))
    t = fit_tree(B[tr], p - y[tr], p * (1 - p))            # gradient and Hessian of log loss w.r.t. F
    for s in F: F[s] += lr * predict_tree(t, B[S[s]])
    v = logloss(F["va"], y[va])
    if v < best - 1e-4: best, best_round = v, m
    if m % 25 == 0 or m == 1: print(f"round {m:>3}  train loss {logloss(F['tr'], y[tr]):.4f}  val loss {v:.4f}")
    if m - best_round >= patience:
        print(f"early stop at round {m}: best val loss {best:.4f} at round {best_round}"); break
print("test accuracy:", round(float(np.mean((F["te"] > 0) == y[te])), 3))
```

This is a miniature of what XGBoost, LightGBM and `HistGradientBoostingClassifier` do, in three ideas:

1. **Histogram binning.** Each feature is bucketed once into 32 quantile bins (scikit-learn HGB and LightGBM default to 255, plus a bin for missing values in HGB; XGBoost `max_bin=256`).
   A split search is then a `bincount` plus `cumsum` over 32 bins instead of a sort over all rows.
2. **Second-order (Newton) trees.** For log loss with raw score F, the gradient is `g = p - y` and the
   Hessian is `h = p(1 - p)`. A leaf's optimal value is `w* = -G / (H + λ)` and a split's gain is
   `G_L²/(H_L+λ) + G_R²/(H_R+λ) - G²/(H+λ)`, with G and H the sums of g and h. That is the XGBoost
   objective, without its γ per-leaf penalty and ½ factor.
3. **Shrinkage and early stopping.** Each tree is scaled by η = 0.1. Training stops when validation loss
   has not improved for 10 rounds. Here it stopped at round 85, keeping the best round, 75.

The boosting starts from F₀ = the log-odds of the base rate, and its first loss of 0.66 is just below
the entropy of the labels. The production calls (static; importing `sklearn.ensemble` takes over 10 s in
the browser):

```python
from sklearn.ensemble import HistGradientBoostingClassifier
hgb = HistGradientBoostingClassifier(learning_rate=0.1, max_iter=300, max_leaf_nodes=31,
                                     l2_regularization=1.0, max_bins=255,
                                     early_stopping=True, validation_fraction=0.15,
                                     n_iter_no_change=10, categorical_features="from_dtype",
                                     random_state=0).fit(Xtr, ytr)
hgb.n_iter_                    # rounds actually used

import xgboost as xgb          # pip install xgboost (not available in this browser runtime)
clf = xgb.XGBClassifier(n_estimators=1000, learning_rate=0.05, max_depth=6, subsample=0.8,
                        colsample_bytree=0.8, reg_lambda=1.0, tree_method="hist",
                        early_stopping_rounds=50, eval_metric="logloss")
clf.fit(Xtr, ytr, eval_set=[(Xva, yva)])
```

## AdaBoost, XGBoost, LightGBM, CatBoost

* **AdaBoost** (1995): reweights misclassified examples each round; equivalent to gradient boosting with exponential loss.
* **XGBoost**: second-order (Newton) steps using gradient and Hessian, regularized leaf weights, sparsity-aware splits, column blocks for speed.
* **LightGBM**: histogram binning, leaf-wise growth (`num_leaves`), GOSS sampling, very fast on big data.
* **CatBoost**: ordered target statistics for categorical features (avoids target leakage), symmetric trees.
* scikit-learn's `HistGradientBoosting*` is LightGBM-style, handles NaN and categorical features natively.

```python
# Static: LightGBM with early stopping
import lightgbm as lgb
model = lgb.LGBMClassifier(n_estimators=5000, learning_rate=0.03, num_leaves=31, subsample=0.8,
                           subsample_freq=1, colsample_bytree=0.8)
model.fit(X_tr, y_tr, eval_set=[(X_va, y_va)], callbacks=[lgb.early_stopping(100)])
```

For tabular data, gradient-boosted trees are still the default winner over neural nets in most
benchmarks and competitions.

## Exercise: one boosting round by hand

With squared error, initial prediction F0 = mean(y), and a stump that predicts the mean residual on
each side of `x <= 2`, print the predictions after one round with lr = 0.5, rounded to 3.

```python exercise id=boost1
import numpy as np
x = np.array([1.0, 2.0, 3.0, 4.0])
y = np.array([1.0, 2.0, 5.0, 8.0])
lr = 0.5
# TODO
print(np.round(np.zeros(4), 3))
```

```text expect id=boost1
[2.75 2.75 5.25 5.25]
```
```python solution id=boost1
import numpy as np
x = np.array([1.0, 2.0, 3.0, 4.0])
y = np.array([1.0, 2.0, 5.0, 8.0])
lr = 0.5
F = np.full(4, y.mean())
r = y - F
m = x <= 2
h = np.where(m, r[m].mean(), r[~m].mean())
print(np.round(F + lr * h, 3))
```

By hand: mean 4, residuals -3, -2, 1, 4; left mean -2.5, right mean 2.5; F = 4 ± 1.25.

## Interview check

**Q: Explain gradient boosting.**
> An additive ensemble built stage-wise: start from a constant, and at each round fit a small tree to the negative gradient of the loss with respect to the current predictions (the residuals for MSE), add it scaled by a learning rate, repeat. It is gradient descent in function space.

**Q: Bagging vs boosting?**
> Bagging trains independent high-variance models in parallel on bootstrap samples and averages to reduce variance. Boosting trains weak, high-bias models sequentially, each correcting the previous errors, reducing bias. Boosting is more accurate when tuned but more prone to overfitting and noise.

**Q: How do you stop gradient boosting from overfitting?**
> Early stopping on a validation set to choose the number of rounds, a small learning rate, shallow trees, row and column subsampling, minimum leaf sizes and L1/L2 on leaf weights.

**Q: What does XGBoost add to classic gradient boosting?**
> Second-order Taylor expansion of the loss (gradient and Hessian) to compute optimal leaf weights and split gains, explicit regularization on leaf count and weights, sparsity-aware split finding, and systems optimizations (column blocks, cache awareness, parallel split search).

**Q: Why do trees still beat neural nets on tabular data?**
> Tabular features are heterogeneous, often non-smooth and include uninformative columns; trees handle irregular, axis-aligned patterns and are robust to useless features, while MLPs are biased towards smooth functions and need more tuning and data.
