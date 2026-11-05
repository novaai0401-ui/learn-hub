---
title: Boosting, random forests and the milestones of the 1990s and 2000s
description: AdaBoost, random forests, Deep Blue, the Netflix Prize and 2006 deep belief nets, with a weak-learner ensemble that beats every single learner.
minutes: 13
objectives:
  - Explain why an ensemble of weak learners beats one learner
  - Compare a decision stump, a deep tree, a random forest and AdaBoost, each written in numpy
  - Place Deep Blue, the Netflix Prize and deep belief nets on the timeline
---

## Explain it like I'm 10

Ask one friend how many sweets are in a jar and they might be way off. Ask a hundred friends and take the average, and
you usually get very close, because their mistakes cancel out. That is an **ensemble**: many simple models voting.

**Boosting** is a smarter version: the second friend pays special attention to the jars the first friend got wrong, the
third to what the first two got wrong, and so on. A **decision tree** is a model that asks yes/no questions in a row
("is it bigger than 5? is it red?"). A **stump** is a tree with only one question. A **random forest** is many trees, each
trained on a random slice of the data, voting together.

Now the full adult version.

## The ensemble era

| Year | Milestone | Why it matters |
|---|---|---|
| 1995 to 1997 | AdaBoost (Freund and Schapire) | Combines weak learners, reweighting misclassified examples; won the Godel Prize |
| 1997 | Deep Blue beats Kasparov | Brute-force search plus hand-tuned evaluation, not learning; symbolic AI's last big public win |
| 2001 | Random forests (Breiman) | Bagged decision trees with random feature subsets; still a top tabular baseline |
| 2006 to 2009 | Netflix Prize | 10% improvement in recommendations won by a blend of hundreds of models; showed the power of ensembles and data |
| 2006 | Deep belief nets (Hinton, Osindero, Teh) | Layer-wise pretraining made deep nets trainable again; the term "deep learning" took off |
| 2011 | IBM Watson wins Jeopardy! | A pipeline of many statistical components with search |
| 2014 to 2016 | XGBoost (Chen and Guestrin) | Gradient-boosted trees; dominated Kaggle tabular contests |

Gradient-boosted trees (XGBoost, LightGBM, CatBoost) are still the default for **tabular** data in 2026. Deep learning
won perception and language, not spreadsheets. That is a good interview point.

```python run
import numpy as np
rng = np.random.default_rng(0)

def make_moons(n, noise):                      # two interleaved half-circles, like sklearn's make_moons
    t = rng.uniform(0, np.pi, n)
    lab = rng.integers(0, 2, n)
    x = np.where(lab == 0, np.cos(t), 1 - np.cos(t))
    yy = np.where(lab == 0, np.sin(t), 0.5 - np.sin(t))
    return np.c_[x, yy] + rng.normal(0, noise, (n, 2)), lab

X, y = make_moons(400, 0.3)
Xtr, ytr, Xte, yte = X[:200], y[:200], X[200:], y[200:]

def best_split(X, y, w, feats):
    # best single threshold by weighted error, vectorised with cumulative sums over sorted values
    best = (np.inf, 0, 0.0, 0, 0)
    for f in feats:
        order = np.argsort(X[:, f], kind="stable"); xs, ys, ws = X[order, f], y[order], w[order]
        w1_left = np.cumsum(ws * ys); w0_left = np.cumsum(ws * (1 - ys))
        w1_tot, w0_tot = w1_left[-1], w0_left[-1]
        for ll, rl in ((0, 1), (1, 0)):
            # error = mislabelled weight on the left + mislabelled weight on the right
            err_left = w1_left if ll == 0 else w0_left
            err_right = (w1_tot - w1_left) if rl == 0 else (w0_tot - w0_left)
            e = err_left + err_right
            e[:-1][xs[:-1] == xs[1:]] = np.inf          # only split between distinct values
            i = int(np.argmin(e))
            if e[i] < best[0]:
                best = (float(e[i]), f, float(xs[i]), ll, rl)
    return best

def gini_split(X, y, feats):
    # CART-style split: minimise the size-weighted Gini impurity of the two children
    best = (np.inf, 0, 0.0)
    for f in feats:
        order = np.argsort(X[:, f], kind="stable"); xs, ys = X[order, f], y[order]
        n = len(ys); nl = np.arange(1, n); ones_l = np.cumsum(ys)[:-1]
        pl, pr = ones_l / nl, (ys.sum() - ones_l) / (n - nl)
        g = nl * 2 * pl * (1 - pl) + (n - nl) * 2 * pr * (1 - pr)
        g[xs[:-1] == xs[1:]] = np.inf
        if len(g) and np.isfinite(g.min()):
            i = int(np.argmin(g))
            if g[i] < best[0]:
                best = (float(g[i]), f, float((xs[i] + xs[i + 1]) / 2))
    return best

def grow(X, y, depth, max_depth, n_feats):
    if depth == max_depth or len(set(y.tolist())) == 1 or len(y) < 2:
        return int(np.round(y.mean()))
    feats = rng.choice(2, n_feats, replace=False)
    g, f, thr = gini_split(X, y, feats)
    if not np.isfinite(g):
        return int(np.round(y.mean()))
    left = X[:, f] <= thr
    return (f, thr, grow(X[left], y[left], depth + 1, max_depth, n_feats),
            grow(X[~left], y[~left], depth + 1, max_depth, n_feats))

def predict_tree(node, X):
    if not isinstance(node, tuple):
        return np.full(len(X), node)
    f, thr, l, r = node
    return np.where(X[:, f] <= thr, predict_tree(l, X), predict_tree(r, X))

acc = lambda p, t: f"{(p == t).mean():.2f}"

# 1. a stump (one question) and 2. a fully grown tree
stump = grow(Xtr, ytr, 0, 1, 2)
deep = grow(Xtr, ytr, 0, 99, 2)
# 3. random forest: bootstrap rows + one random feature per split, majority vote
forest = []
for _ in range(25):
    idx = rng.integers(0, len(ytr), len(ytr))
    forest.append(grow(Xtr[idx], ytr[idx], 0, 99, 1))
rf = lambda X: (np.mean([predict_tree(t, X) for t in forest], 0) > 0.5).astype(int)
# 4. AdaBoost with stumps
w = np.ones(len(ytr)) / len(ytr); ensemble = []
for _ in range(40):
    err, f, thr, ll, rl = best_split(Xtr, ytr, w, [0, 1])
    err = max(err, 1e-10)
    alpha = 0.5 * np.log((1 - err) / err)
    pred = np.where(Xtr[:, f] <= thr, ll, rl)
    w *= np.exp(alpha * np.where(pred != ytr, 1, -1)); w /= w.sum()   # up-weight mistakes
    ensemble.append((alpha, f, thr, ll, rl))
def ada(X):
    s = sum(a * (2 * np.where(X[:, f] <= t, ll, rl) - 1) for a, f, t, ll, rl in ensemble)
    return (s > 0).astype(int)

for name, fn in [("stump", lambda X: predict_tree(stump, X)), ("deep tree", lambda X: predict_tree(deep, X)),
                 ("random forest", rf), ("adaboost stumps", ada)]:
    print(f"{name:16} train={acc(fn(Xtr), ytr)} test={acc(fn(Xte), yte)}")
```

Everything above is from scratch: CART-style trees split on Gini impurity, the forest uses bootstrap rows and one random
feature per split, and AdaBoost re-weights the examples each stump gets wrong (Freund and Schapire's update,
`alpha = 0.5 ln((1 - err) / err)`). Expected output: stump 0.79/0.77, deep tree 1.00/0.90, forest 0.99/0.90, AdaBoost
0.96/0.91.

The stump is too simple (**high bias**: it underfits both sets). The single deep tree memorises the training set (**high
variance**: train 1.00); on this small noisy set its test score is close to the ensembles, but the train-test gap is the
warning sign. Boosting 40 stumps turns the weakest learner into the best model here: boosting cuts **bias**. Bagging (the
forest) cuts **variance**; with only two input features there is little to decorrelate, so it barely beats one tree. On real
data with many features and more noise the gaps are larger. Production code is one line each:

```python
from sklearn.ensemble import RandomForestClassifier, AdaBoostClassifier
import xgboost as xgb                      # gradient-boosted trees, the 2026 tabular default
xgb.XGBClassifier(n_estimators=500, max_depth=6, learning_rate=0.05).fit(Xtr, ytr)
```

## Exercise: wisdom of crowds

Each of `n` independent voters is right with probability 0.6. The majority is right with probability
`sum over k > n/2 of C(n,k) 0.6^k 0.4^(n-k)`. Print it for n = 1, 11, 101, rounded to 4.

```python exercise id=crowd
from math import comb
def majority_right(n, p=0.6):
    total = 0.0
    # TODO: add C(n,k) p^k (1-p)^(n-k) for every k > n/2
    return total
for n in [1, 11, 101]:
    print(n, round(majority_right(n), 4))
```

```python solution id=crowd
from math import comb
def majority_right(n, p=0.6):
    total = 0.0
    for k in range(n // 2 + 1, n + 1):
        total += comb(n, k) * p ** k * (1 - p) ** (n - k)
    return total
for n in [1, 11, 101]:
    print(n, round(majority_right(n), 4))
```

```text expect id=crowd
1 0.6
11 0.7535
101 0.9791
```

This is Condorcet's jury theorem (1785). The catch is **independence**: correlated models make correlated mistakes, which
is why random forests randomise features as well as rows.

## Interview check

**Q: Bagging vs boosting?**
> Bagging trains models independently on bootstrap samples and averages them, reducing variance. Boosting trains models sequentially, each focusing on the previous ones' errors, reducing bias.

**Q: Why does a random forest sample features?**
> To decorrelate the trees; averaging highly correlated trees does not reduce variance much.

**Q: Was Deep Blue machine learning?**
> Mostly not. It was massive parallel alpha-beta search with a hand-tuned evaluation function and custom chips. Its evaluation weights were tuned partly on grandmaster games, but the win came from search.

**Q: What did 2006 change?**
> Hinton and colleagues showed greedy layer-wise pretraining of deep belief nets could train deep networks, renewing interest and the "deep learning" label. Later, ReLU, better initialisation and GPUs made pretraining unnecessary.

**Q: What should you use on tabular data in 2026?**
> Usually gradient-boosted trees (XGBoost, LightGBM, CatBoost) as the baseline; deep tabular models and tabular foundation models are improving but rarely beat a tuned GBDT by much on typical business data.
