---
title: Bagging and random forests
description: Bootstrap aggregation, why averaging de-correlated trees cuts variance, feature subsampling, out-of-bag error, and permutation importance.
minutes: 15
objectives:
  - Implement bagging with bootstrap samples
  - Explain why random feature subsets make forests work
  - Use out-of-bag error and permutation importance
---

## Explain it like I'm 10

A random forest is many decision trees voting together. One tree is jumpy, changing a lot with small changes in the data, but averaging many different trees gives a steady, strong model.

Story: guessing the sweets in a jar. One person can be far off; average 100 people's guesses and you are usually close, as long as they did not all copy one friend. Copying would make averaging useless.

So a forest makes its trees different on purpose. Each tree gets a different **bootstrap** sample, a lucky dip of the data with replacement (some rows twice, others left out). And at each question a tree may only look at a few random features. Rows a tree never saw give a free practice test, the **out-of-bag** score.

Tiny example: if each tree wobbles by 1.0 and trees are 30% alike, averaging 10 trees cuts the wobble to 0.37, and 1,000 trees to about 0.30, never below the 0.30 from their likeness.

To explain a forest, scramble one feature and see how much the score drops (**permutation importance**); for one prediction, **SHAP** splits the answer fairly among the features.

Words to know:

- **Bagging**: training models on bootstrap samples and averaging.
- **Bootstrap sample**: rows drawn with replacement; about 63% are distinct.
- **max_features**: how many features each split may consider.
- **Partial dependence**: average prediction as one feature changes.

```python setup
import numpy as np
def _best_split(X, y, feats):
    """Vectorized Gini search for binary y: sort the candidate columns once, score every cut with cumsums."""
    n = len(y); feats = np.asarray(list(feats)); p = y.mean(); parent = 2 * p * (1 - p)
    o = np.argsort(X[:, feats], axis=0, kind="stable")
    xs = np.take_along_axis(X[:, feats], o, 0); ys = y[o]          # (n, f) each
    nl = np.arange(1, n)[:, None]; cl = np.cumsum(ys, 0)[:-1]
    pl = cl / nl; pr = (ys.sum(0) - cl) / (n - nl)
    child = (nl * 2 * pl * (1 - pl) + (n - nl) * 2 * pr * (1 - pr)) / n
    child[xs[1:] == xs[:-1]] = np.inf                              # can only cut between distinct values
    k, c = np.unravel_index(np.argmin(child), child.shape)
    if parent - child[k, c] <= 1e-12:
        return (0.0, None, None)
    return (parent - child[k, c], int(feats[c]), (xs[k, c] + xs[k + 1, c]) / 2)

def grow(X, y, rng, max_features=None, imp=None, depth=0, max_depth=30):
    """Deep tree (default: grow until pure). imp accumulates weighted Gini decrease per feature."""
    d = X.shape[1]
    feats = rng.choice(d, max_features, replace=False) if max_features else range(d)
    gain, j, t = _best_split(X, y, feats) if depth < max_depth and 0 < y.mean() < 1 else (0, None, None)
    if j is None:
        return float(y.mean())
    if imp is not None: imp[j] += gain * len(y)
    m = X[:, j] <= t
    return (j, t, grow(X[m], y[m], rng, max_features, imp, depth + 1, max_depth),
                  grow(X[~m], y[~m], rng, max_features, imp, depth + 1, max_depth))

def tree_proba(node, X):
    out = np.empty(len(X))
    def walk(node, idx):
        if not isinstance(node, tuple): out[idx] = node; return
        j, t, l, r = node; m = X[idx, j] <= t
        walk(l, idx[m]); walk(r, idx[~m])
    walk(node, np.arange(len(X))); return out
```

## Bagging

**Bootstrap**: sample n rows *with replacement*. About 63.2% of distinct rows appear in each sample
(`1 - (1 - 1/n)ⁿ → 1 - 1/e`); the other 36.8% are **out-of-bag** (OOB). **Bagging** trains one deep,
low-bias, high-variance model per bootstrap sample and averages (regression) or votes (classification).

If B models each have variance σ² and pairwise correlation ρ, the average has variance
`ρσ² + (1 - ρ)σ²/B`. More trees kill the second term; only **lower correlation** shrinks the first.

## Random forest = bagging + feature subsampling

At each split a random forest considers only a random subset of features (`max_features`, default
`sqrt(d)` for classification). This prevents every tree from splitting on the same dominant feature,
de-correlates the trees, and lowers ρ. Forests rarely overfit as you add trees; they just plateau.

```python run
import numpy as np
rng = np.random.default_rng(0)
print("distinct fraction in one bootstrap of 10000 rows:", round(len(np.unique(rng.integers(0, 10000, 10000))) / 10000, 3))

# 8 features: x0 dominates, x1..x3 help a little, x4..x7 are noise
n = 500
X = rng.normal(size=(n, 8))
y = (1.5 * X[:, 0] + 0.6 * X[:, 1] + 0.6 * X[:, 2] + 0.6 * X[:, 3] + rng.normal(0, 1, n) > 0).astype(float)
Xtr, ytr, Xte, yte = X[:300], y[:300], X[300:], y[300:]

def forest(max_features, B=25, seed=0):
    r = np.random.default_rng(seed); trees, oob_sum, oob_cnt = [], np.zeros(300), np.zeros(300)
    for _ in range(B):
        idx = r.integers(0, 300, 300)                       # bootstrap sample
        t = grow(Xtr[idx], ytr[idx], r, max_features); trees.append(t)
        oob = np.setdiff1d(np.arange(300), idx)             # rows this tree never saw
        oob_sum[oob] += tree_proba(t, Xtr[oob]); oob_cnt[oob] += 1
    test_p = np.mean([tree_proba(t, Xte) for t in trees], axis=0)
    seen = oob_cnt > 0
    oob_acc = np.mean((oob_sum[seen] / oob_cnt[seen] >= 0.5) == ytr[seen])
    corr = np.corrcoef([tree_proba(t, Xte) for t in trees[:10]])[np.triu_indices(10, 1)].mean()
    return np.mean((test_p >= 0.5) == yte), oob_acc, corr

single = np.mean((tree_proba(grow(Xtr, ytr, rng), Xte) >= 0.5) == yte)
print(f"single deep tree   test {single:.3f}")
for name, mf in [("bagging (all 8)", None), ("random forest (3)", 3)]:
    acc, oob, rho = forest(mf)
    print(f"{name:<18} test {acc:.3f}  OOB {oob:.3f}  mean tree correlation {rho:.2f}")
```

The cells in this lesson use a small vectorized CART builder (hidden setup cell, so each cell stays
short): `grow(X, y, rng, max_features)` builds a deep Gini tree on binary labels, considering
`max_features` random columns at each split, and `tree_proba(tree, X)` returns leaf probabilities. It is
the from-scratch tree of the previous lesson with the threshold search done by `cumsum` instead of a
Python loop.

What the output shows (by hand, the distinct fraction of a bootstrap is 1 - 1/e ≈ 0.632; this sample
gives 0.635):

* one deep tree overfits: 0.745 on test;
* averaging 25 bootstrapped trees lifts that to 0.840 (bagging) and 0.810 (random forest, 3 of 8 features
  per split);
* feature subsampling lowers the mean correlation between trees' predictions from 0.38 to 0.33. That is
  the ρ in `ρσ² + (1 - ρ)σ²/B`. On this small problem the gain from lower ρ is offset by weaker
  individual trees, so the forest is not better here; with many correlated strong features it usually is.
* the OOB accuracy (about 0.71) is lower than this test split's. Each row's OOB vote uses only the ~9
  trees that did not see it, and 300 rows give a standard error of about 0.025. Across other seeds,
  OOB and test agree to within a few points.

The production version (static; importing `sklearn.ensemble` takes over 10 s in the browser):

```python
from sklearn.ensemble import RandomForestClassifier
rf = RandomForestClassifier(n_estimators=300, max_features="sqrt", min_samples_leaf=1,
                            oob_score=True, n_jobs=-1, random_state=0).fit(Xtr, ytr)
rf.oob_score_, rf.score(Xte, yte), rf.feature_importances_
```

The **OOB score** evaluates each row only with trees that did not see it: a free validation estimate.

## Feature importance done right

Impurity importance (`feature_importances_`) is biased towards high-cardinality features. **Permutation
importance**: shuffle one feature's column in the validation set and measure the score drop.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 600
signal = rng.normal(size=n)
noise_id = rng.permutation(n).astype(float)          # unique-valued noise, like a row id
y = (signal + 0.5 * rng.normal(size=n) > 0).astype(float)
X = np.column_stack([signal, noise_id])
Xtr, ytr, Xva, yva = X[:400], y[:400], X[400:], y[400:]

imp = np.zeros(2); trees = []
for b in range(15):
    idx = rng.integers(0, 400, 400)
    trees.append(grow(Xtr[idx], ytr[idx], rng, imp=imp))     # imp collects each feature's Gini decrease
predict = lambda X: np.mean([tree_proba(t, X) for t in trees], axis=0) >= 0.5
print("impurity importance   [signal, id]:", np.round(imp / imp.sum(), 3))

base = np.mean(predict(Xva) == yva); drops = []
for j in range(2):
    d = []
    for _ in range(5):                                        # n_repeats=5
        Xp = Xva.copy(); Xp[:, j] = rng.permutation(Xp[:, j])
        d.append(base - np.mean(predict(Xp) == yva))
    drops.append(np.mean(d))
print("permutation importance [signal, id]:", np.round(drops, 3), " (validation accuracy", round(float(base), 3), ")")
```

The real API: `sklearn.inspection.permutation_importance(model, X_val, y_val, n_repeats=5,
random_state=0)` returns `importances_mean` and `importances_std`.

The random id gets 17% of the impurity importance because, with 400 distinct values, it can be split many
ways to memorize the training set, and every such split is credited as a Gini decrease. Permutation
importance on held-out data scores it about 0.04 against 0.36 for the signal: the small non-zero drop is
the noise those memorizing splits inject into validation predictions, not real information.

## Explaining single predictions: SHAP and partial dependence

Permutation importance is **global** (how much the model relies on a feature overall). Interviewers also
ask about **local** explanations: why did the model give *this* customer *this* score?

**Shapley values** (SHAP) come from cooperative game theory. Feature j's value is its marginal
contribution `v(S ∪ {j}) - v(S)`, averaged over all orders in which features could be added. Here
`v(S)` is the expected prediction when the features in S are fixed to this row's values and the rest
are drawn from background data (the "interventional" definition). They are the unique attribution with
**efficiency**: base value + Σ SHAP = the prediction. Exact computation is exponential in the number of
features, so libraries approximate it (KernelSHAP), or compute it exactly in polynomial time for trees
(TreeSHAP). **Partial dependence** is the average prediction as one feature is swept, with the others
kept as in the data.

```python run
import itertools, math
import numpy as np
rng = np.random.default_rng(0)
X = rng.normal(size=(500, 3))
f = lambda X: 2 * X[:, 0] + X[:, 1] * X[:, 2]            # a model with an interaction

def value(S, x, background):                             # v(S): average prediction with features in S fixed to x
    Xb = background.copy(); Xb[:, list(S)] = x[list(S)]
    return f(Xb).mean()

def shapley(x, background):                              # exact: average marginal contribution over all orderings
    d = len(x); phi = np.zeros(d)
    for j in range(d):
        others = [k for k in range(d) if k != j]
        for size in range(d):
            for S in itertools.combinations(others, size):
                w = math.factorial(size) * math.factorial(d - size - 1) / math.factorial(d)
                phi[j] += w * (value(S + (j,), x, background) - value(S, x, background))
    return phi

x = np.array([1.0, 2.0, 3.0])
phi = shapley(x, X)
print("SHAP values:", np.round(phi, 3))
print("base value + sum of SHAP =", round(float(f(X).mean() + phi.sum()), 3), " model output =", float(f(x[None])[0]))

grid = np.array([-2.0, 0.0, 2.0])                        # partial dependence of feature 0
pdp = [value((0,), np.array([g, 0, 0]), X) for g in grid]
print("partial dependence on x0 at -2, 0, 2:", [f"{v:.2f}" for v in pdp])
```

The additive term gets exactly `2 · (x₀ - mean(x₀)) = 2 · (1 + 0.126) = 2.251`. The interaction `x₁x₂ = 6`
is split between the two features that create it (2.88 + 3.118 ≈ 6), and the values add up to the
prediction, 8.0. Caveats to name in an interview: with correlated features, the interventional
definition evaluates the model on unrealistic combinations; explanations describe the **model**, not
causality in the world; and SHAP on a leaky feature will happily "explain" the leak. Real code:
`shap.TreeExplainer(model).shap_values(X)` and
`sklearn.inspection.PartialDependenceDisplay.from_estimator(model, X, [0])`.

## Exercise: bootstrap fraction

For n = 50, compute the theoretical expected fraction of distinct rows in a bootstrap sample,
`1 - (1 - 1/n)**n`, and the limit `1 - 1/e`. Print both rounded to 4.

```python exercise id=boot
import math
n = 50
# TODO
print(0.0, 0.0)
```

```text expect id=boot
0.6358 0.6321
```
```python solution id=boot
import math
n = 50
print(round(1 - (1 - 1 / n) ** n, 4), round(1 - 1 / math.e, 4))
```

## Exercise: variance of an average

Trees each have variance 1.0 and pairwise correlation 0.3. Print the variance of the average of B
trees, `rho + (1 - rho) / B`, for B = 1, 10, 100, 1000, rounded to 4.

```python exercise id=bagvar
rho = 0.3
# TODO
print([0.0])
```

```text expect id=bagvar
[1.0, 0.37, 0.307, 0.3007]
```
```python solution id=bagvar
rho = 0.3
print([round(rho + (1 - rho) / B, 4) for B in [1, 10, 100, 1000]])
```

The floor is ρ = 0.3: more trees cannot beat correlation, which is why feature subsampling matters.

## Interview check

**Q: How does a random forest differ from bagged trees?**
> Both train deep trees on bootstrap samples and average. A random forest also samples a random subset of features at each split, which de-correlates trees so averaging removes more variance.

**Q: Why doesn't adding more trees overfit a random forest?**
> Each tree is trained independently; adding trees only reduces the variance term of the average towards ρσ². Test error plateaus. Individual trees can overfit, but the ensemble does not get worse with more of them (just slower).

**Q: What is out-of-bag error?**
> Each tree leaves out about 37% of rows. Predicting each row using only trees that did not train on it gives an almost-free validation estimate, close to cross-validation.

**Q: Random forest vs gradient boosting?**
> RF: parallel, deep trees, reduces variance, robust with little tuning. Boosting: sequential, shallow trees fitting residuals, reduces bias, usually more accurate on tabular data but needs tuning (learning rate, rounds, early stopping) and can overfit.

**Q: How do you get reliable feature importance?**
> Permutation importance on a validation set, or SHAP values. Impurity importance is biased towards continuous and high-cardinality features. Correlated features split importance between them under all methods.
