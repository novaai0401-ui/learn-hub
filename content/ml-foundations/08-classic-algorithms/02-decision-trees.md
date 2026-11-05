---
title: Decision trees and information gain
description: Entropy, Gini impurity and information gain computed by hand, a recursive CART tree built from scratch, regression trees, overfitting and pruning.
minutes: 18
objectives:
  - Compute Gini, entropy and information gain for a split
  - Implement a greedy recursive decision tree
  - Control tree overfitting with depth, min samples and pruning
---

## Explain it like I'm 10

A decision tree predicts by asking a chain of yes/no questions, like "Twenty Questions". It is easy to read and is the building block of the strongest models for spreadsheet-style data.

Story: guessing an animal. "Feathers?" Yes. "Can it fly?" No. "Black and white?" Yes. Penguin! A tree learns which questions to ask, picking at each step the one that best sorts the answers into tidy groups.

Tidiness is **impurity**. A basket of only apples is pure; half apples, half oranges is as messy as it gets. A good question splits one messy basket into two tidier ones.

Tiny example: 3 apples and 3 oranges have Gini impurity 0.5. Splitting into {apple, apple, orange} and {orange, orange, apple} gives two baskets of about 0.44: a little tidier.

Let a tree keep asking forever and it ends with one fruit per basket, memorising every quirk. Limiting depth or basket size prevents that.

Where the picture stops working: the tree picks the best question one step at a time, so it can miss a question that looks useless now but pays off later.

Words to know:

- **Node / leaf**: a question point, and an end point with the prediction.
- **Split / threshold**: a question like "is x at most 3?".
- **Gini impurity / entropy**: two measures of messiness.
- **Information gain**: how much a split reduces messiness.
- **Greedy**: best step now, no planning ahead.
- **Pruning**: cutting back branches that do not earn their keep.

## How a tree decides

A decision tree asks yes/no questions (`petal_length <= 2.45?`) and routes the example down to a leaf
that holds a prediction. Training is **greedy**: at each node try every feature and every threshold,
choose the split that makes the children purest, recurse, stop at a depth or size limit.

## Impurity

For class proportions pₖ in a node:

* **Gini** `1 - Σ pₖ²`: probability two random draws disagree. Default in scikit-learn (CART).
* **Entropy** `-Σ pₖ log₂ pₖ` (ID3/C4.5).
* **Information gain** = parent impurity - weighted average of children's impurity.
* Regression trees use variance (MSE) as impurity and predict the leaf mean.

Gini and entropy almost always pick the same split; Gini is slightly cheaper (no log).

```python run
import numpy as np
def gini(y):
    p = np.bincount(y) / len(y); return 1 - (p ** 2).sum()
def entropy(y):
    p = np.bincount(y) / len(y); p = p[p > 0]; return float(-(p * np.log2(p)).sum())
def info_gain(y, left_mask, imp=entropy):
    l, r = y[left_mask], y[~left_mask]
    return imp(y) - (len(l) * imp(l) + len(r) * imp(r)) / len(y)

y = np.array([0, 0, 0, 0, 1, 1, 1, 1, 1, 1])
x = np.array([1, 2, 3, 4, 5, 6, 7, 2, 8, 9])
print("parent entropy:", round(entropy(y), 4), " gini:", round(gini(y), 4))
for t in [2, 4, 5]:
    print(f"split x <= {t}: info gain {info_gain(y, x <= t):.4f}")
```

## A tree from scratch

```python run
import numpy as np
def gini(y):
    p = np.bincount(y, minlength=2) / len(y); return 1 - (p ** 2).sum()

def best_split(X, y):
    best = (0.0, None, None)
    parent = gini(y)
    for j in range(X.shape[1]):
        for t in np.unique(X[:, j])[:-1]:
            m = X[:, j] <= t
            g = parent - (m.sum() * gini(y[m]) + (~m).sum() * gini(y[~m])) / len(y)
            if g > best[0]:
                best = (g, j, t)
    return best

def build(X, y, depth=0, max_depth=3, min_samples=2):
    gain, j, t = best_split(X, y)
    if depth == max_depth or len(y) < min_samples or j is None:
        return {"leaf": int(np.bincount(y).argmax())}
    m = X[:, j] <= t
    return {"j": j, "t": float(t),
            "l": build(X[m], y[m], depth + 1, max_depth, min_samples),
            "r": build(X[~m], y[~m], depth + 1, max_depth, min_samples)}

def predict_one(node, x):
    while "leaf" not in node:
        node = node["l"] if x[node["j"]] <= node["t"] else node["r"]
    return node["leaf"]

rng = np.random.default_rng(0)
X = rng.uniform(-1, 1, size=(300, 2))
y = ((X[:, 0] > 0) ^ (X[:, 1] > 0)).astype(int)         # XOR: no linear model can do this
Xtr, ytr, Xte, yte = X[:200], y[:200], X[200:], y[200:]
for depth in [1, 2, 4]:
    tree = build(Xtr, ytr, max_depth=depth)
    acc = np.mean([predict_one(tree, x) == t for x, t in zip(Xte, yte)])
    print(f"max_depth {depth}: test accuracy {acc:.3f}")
```

Depth 1 is no better than chance on XOR (0.540): a single split cannot separate it, and greedy search sees
almost no gain from any first split. Depth 2 gets most of the way (0.880) and depth 4 cleans up the
edges (0.970), because the greedy first threshold is not exactly at 0. Greediness is a real limitation: the best first split
may only pay off later.

## Overfitting and pruning

An unrestricted tree grows until every leaf is pure: zero training error, high variance. Controls:
`max_depth`, `min_samples_leaf`, `min_samples_split`, `max_leaf_nodes`, and **cost-complexity pruning**
(`ccp_alpha`): grow fully, then remove subtrees whose impurity reduction is not worth α per leaf.

Strengths: interpretable, no scaling, handles mixed types and non-linearities and interactions.
Weaknesses: high variance (small data changes give a different tree), axis-aligned boundaries, poor
extrapolation (a regression tree predicts a constant beyond the data). Ensembles fix the variance.

```python run
import numpy as np
def gini(y):
    p = np.bincount(y, minlength=2) / len(y); return 1 - (p ** 2).sum()
def best_split(X, y, min_leaf):
    best = (0.0, None, None); parent = gini(y)
    for j in range(X.shape[1]):
        for t in np.unique(X[:, j])[:-1]:
            m = X[:, j] <= t
            if min(m.sum(), (~m).sum()) < min_leaf: continue
            g = parent - (m.sum() * gini(y[m]) + (~m).sum() * gini(y[~m])) / len(y)
            if g > best[0]: best = (g, j, t)
    return best
def build(X, y, max_depth=99, min_leaf=1, depth=0):
    gain, j, t = best_split(X, y, min_leaf)
    if depth == max_depth or j is None:
        return {"leaf": int(np.bincount(y, minlength=2).argmax()), "n": len(y)}
    m = X[:, j] <= t
    return {"j": j, "t": float(t), "l": build(X[m], y[m], max_depth, min_leaf, depth + 1),
            "r": build(X[~m], y[~m], max_depth, min_leaf, depth + 1)}
def predict(node, X):
    out = []
    for x in X:
        n = node
        while "leaf" not in n: n = n["l"] if x[n["j"]] <= n["t"] else n["r"]
        out.append(n["leaf"])
    return np.array(out)
def leaves(n): return 1 if "leaf" in n else leaves(n["l"]) + leaves(n["r"])
def show(n, pad=""):                                     # like sklearn.tree.export_text
    if "leaf" in n: print(pad + f"class: {n['leaf']}  (n={n['n']})"); return
    print(pad + f"x{n['j']} <= {n['t']:.2f}"); show(n["l"], pad + "|   ")
    print(pad + f"x{n['j']} >  {n['t']:.2f}"); show(n["r"], pad + "|   ")

rng = np.random.default_rng(0)
X = rng.uniform(-1, 1, size=(300, 2))
y = ((X[:, 0] > 0) ^ (X[:, 1] > 0)).astype(int)
flip = rng.uniform(size=300) < 0.15; y[flip] = 1 - y[flip]     # 15% label noise
Xtr, ytr, Xte, yte = X[:200], y[:200], X[200:], y[200:]
for name, kw in [("unrestricted", {}), ("max_depth=2", {"max_depth": 2}), ("min_leaf=10", {"min_leaf": 10})]:
    tree = build(Xtr, ytr, **kw)
    print(f"{name:<13} leaves {leaves(tree):>3}  train {np.mean(predict(tree, Xtr) == ytr):.3f}  test {np.mean(predict(tree, Xte) == yte):.3f}")
show(build(Xtr, ytr, max_depth=2))
```

With 15% of labels flipped, the unrestricted tree grows 38 leaves, scores 1.000 on train (it memorized
the noise) and only 0.670 on test. A minimum leaf size of 10 keeps 14 leaves and reaches 0.850: the
regularized tree generalizes. The printed depth-2 tree also shows greediness: its first split is
`x0 <= -0.45`, not the true boundary at 0, because on noisy data that threshold happened to give the
biggest one-step Gini gain.

The production version (static; importing sklearn costs seconds in the browser):

```python
from sklearn.tree import DecisionTreeClassifier, export_text
tree = DecisionTreeClassifier(criterion="gini", max_depth=None, min_samples_leaf=10,
                              ccp_alpha=0.0, random_state=0).fit(Xtr, ytr)
tree.get_n_leaves(), tree.score(Xte, yte)
print(export_text(tree, feature_names=["x0", "x1"]))
path = tree.cost_complexity_pruning_path(Xtr, ytr)   # candidate ccp_alpha values; pick one by CV
```

## Exercise: Gini of a split

A node has labels `y`. Print the Gini impurity of the parent and the weighted Gini of the children for
the split `x <= 3`, rounded to 4, on one line.

```python exercise id=ginisplit
import numpy as np
y = np.array([0, 0, 1, 1, 1, 0])
x = np.array([1, 2, 3, 4, 5, 6])
# TODO
print(0.0, 0.0)
```

```text expect id=ginisplit
0.5 0.4444
```
```python solution id=ginisplit
import numpy as np
y = np.array([0, 0, 1, 1, 1, 0])
x = np.array([1, 2, 3, 4, 5, 6])
def gini(y):
    p = np.bincount(y, minlength=2) / len(y); return 1 - (p ** 2).sum()
m = x <= 3
w = (m.sum() * gini(y[m]) + (~m).sum() * gini(y[~m])) / len(y)
print(round(float(gini(y)), 4), round(float(w), 4))
```

By hand: parent is 3/3, Gini 0.5. Left {0, 0, 1} and right {1, 1, 0} each have Gini 1 - (4/9 + 1/9) = 4/9.

## Interview check

**Q: How does a decision tree choose a split?**
> Greedily: for every feature and candidate threshold, compute the impurity decrease (Gini or entropy for classification, variance for regression) weighted by child sizes, and take the best. Recurse until a stopping rule. Cost is about O(d · n log n) per level with sorting.

**Q: Gini vs entropy?**
> Both measure node impurity and are maximal for uniform classes. They select the same split in the vast majority of cases. Gini avoids logarithms and is slightly faster; entropy is a bit more sensitive to probability changes near pure nodes.

**Q: Why do decision trees overfit and how do you prevent it?**
> They can keep splitting until each leaf holds one example, fitting noise. Limit depth, require minimum samples per leaf, prune with cost-complexity, or use ensembles (random forests, boosting).

**Q: Do trees need feature scaling? Can they extrapolate?**
> No scaling needed, splits are invariant to monotone transforms. They cannot extrapolate: outside the training range a regression tree predicts the nearest leaf's constant, which matters for trends like prices over time.

**Q: How is feature importance computed in trees, and what is the pitfall?**
> Impurity-based (MDI) importance sums the impurity decrease from splits on each feature. It is biased towards high-cardinality and continuous features and is computed on training data. Prefer permutation importance on validation data or SHAP values.
