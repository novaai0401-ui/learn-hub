---
title: k-nearest neighbours
description: A lazy, non-parametric classifier implemented in a few lines, choosing k, distance metrics, scaling, the curse of dimensionality, and fast neighbour search.
minutes: 13
objectives:
  - Implement k-NN classification and regression with numpy
  - Explain how k trades bias for variance
  - Explain the curse of dimensionality and approximate nearest neighbours
---

## Explain it like I'm 10

k-nearest neighbours is the simplest way to guess: find the stored examples most like the new one and copy their answer. It needs no training, just memory, and the same "find the closest ones" idea powers the search step behind many AI assistants.

Story: a new girl joins your class and you guess which football team she supports by asking the 5 children who live closest to her and taking the most common answer. That is k-NN with k = 5. Ask only the single closest child (k = 1) and one odd neighbour decides; ask the whole school and everyone gets the most popular team. The best k is in between, found by testing.

Distances need fair units: comparing age in years with pocket money in pennies lets pennies dominate, so rescale first.

Tiny example: to guess at 2.6, the 3 nearest known points are 2.5, 3.0 and 2.0, with values 2.4, 3.1 and 2.2; their average is about 2.57.

Where the picture stops working: with hundreds of features, every point is almost equally far from every other, so "nearest" means little: the curse of dimensionality.

Words to know:

- **k**: how many neighbours vote.
- **Distance metric**: the rule for "how far", like straight-line or cosine.
- **Non-parametric**: keeps the data rather than learning fixed weights.
- **Approximate nearest neighbours**: fast search that may miss a few true neighbours.
- **IVF, PQ, HNSW**: such searches using clusters, compressed codes, and a layered graph.

## The algorithm

No training: store the data. To predict for x, find the k training points closest to x and take a
majority vote (classification) or the mean (regression). Optionally weight votes by 1/distance.

* **k = 1**: zero training error, very jagged boundary, high variance.
* **Large k**: smooth boundary, high bias; k = n predicts the majority class everywhere.
* Pick k by cross-validation; odd k avoids ties in binary problems.
* Prediction costs O(n·d) per query with brute force. KD-trees and ball trees help in low dimensions; for embeddings (hundreds of dimensions) use **approximate** nearest-neighbour indexes (HNSW, IVF, product quantization: FAISS, vector databases). That is the retrieval step in RAG.

```python run
import numpy as np
rng = np.random.default_rng(0)                            # 3 overlapping classes in 2-D, 60 points each
y = np.repeat(np.arange(3), 60)
X = np.array([[0, 0], [2.5, 0], [1.2, 2.2]])[y] + rng.normal(0, 1.0, size=(180, 2))
idx = rng.permutation(180); tr, te = idx[:120], idx[120:]
X_tr, y_tr, X_te, y_te = X[tr], y[tr], X[te], y[te]
mu, sd = X_tr.mean(0), X_tr.std(0)                        # scale with TRAIN statistics
X_tr, X_te = (X_tr - mu) / sd, (X_te - mu) / sd

def knn_predict(X_tr, y_tr, X_q, k):
    d2 = ((X_q[:, None, :] - X_tr[None, :, :]) ** 2).sum(-1)     # (queries, train)
    nn = np.argsort(d2, axis=1, kind="stable")[:, :k]
    return np.array([np.bincount(y_tr[row], minlength=3).argmax() for row in nn])

for k in [1, 5, 15, 119]:
    tr_acc = np.mean(knn_predict(X_tr, y_tr, X_tr, k) == y_tr)
    te_acc = np.mean(knn_predict(X_tr, y_tr, X_te, k) == y_te)
    print(f"k={k:<3} train acc {tr_acc:.3f}  test acc {te_acc:.3f}")
```

k = 1 memorizes (train accuracy 1.0, each point is its own neighbour) and scores 0.75 on test: high
variance. k = 5 to 15 smooths the boundary (0.80). k = 119 is almost the whole training set, so every
query gets the majority class: high bias, 0.283. Vote ties go to the smallest label here (`argmax`), as
in scikit-learn. The library version (static; importing sklearn costs seconds in the browser) gives the
same predictions and adds KD-tree / ball-tree indexes for speed:

```python
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
knn = make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=5, weights="uniform",
                                                           algorithm="auto")).fit(X_tr, y_tr)
```

## Distance and scaling

Euclidean by default; Manhattan (L1) is more robust; cosine for text and embeddings. **Always scale
features**: k-NN is entirely distance driven.

## The curse of dimensionality

In high dimensions, all points become roughly equally far apart, so "nearest" loses meaning, and the
data needed to cover the space grows exponentially. Distance-based methods need dimensionality
reduction (PCA) or learned embeddings where distance is meaningful.

```python run
import numpy as np
rng = np.random.default_rng(0)
for d in [2, 10, 100, 1000]:
    X = rng.uniform(size=(500, d)); q = rng.uniform(size=d)
    dist = np.sqrt(((X - q) ** 2).sum(1))
    print(f"d={d:<5} nearest/farthest distance ratio: {dist.min() / dist.max():.3f}")
```

As the ratio approaches 1, the nearest neighbour is barely nearer than the farthest.

## Approximate nearest neighbours: how vector indexes work

Exact search over 100 million 768-dimensional embeddings is 100M dot products per query. Vector
databases trade a little **recall** (the fraction of true neighbours returned) for orders of magnitude
in speed:

* **IVF (inverted file)**: k-means the vectors into `nlist` cells at build time. At query time, scan
  only the `nprobe` cells whose centroids are closest. The knob is nprobe: higher means more recall
  and more latency. A neighbour sitting just across a cell border is what you lose.
* **PQ (product quantization)**: split each vector into m sub-vectors and replace each with the id of
  its nearest centroid in a 256-entry sub-codebook. A 768-float vector (3 KB) becomes m bytes, and
  distances come from lookup tables. **IVF-PQ** combines the two (FAISS `IndexIVFPQ`). The cost is
  approximate distances, so re-rank the top candidates with the full vectors.
* **HNSW (hierarchical navigable small world)**: a layered proximity graph. Search greedily walks
  towards the query from a sparse top layer down to the dense bottom layer, in roughly logarithmic
  hops. The knobs are `M` (edges per node: memory and build time), `efConstruction` (build quality)
  and `efSearch` (the candidate list at query time: the recall/latency dial). It is the default in
  most vector databases. It is fast and high-recall, but memory-hungry and slow to build, and deletes
  are awkward.

```python run
import numpy as np
rng = np.random.default_rng(0)
centers = rng.normal(size=(50, 16))                          # clustered 16-D "embeddings"
base = centers[rng.integers(0, 50, 5000)] + 0.4 * rng.normal(size=(5000, 16))
queries = centers[rng.integers(0, 50, 100)] + 0.4 * rng.normal(size=(100, 16))
d2 = lambda A, B: (A**2).sum(1)[:, None] + (B**2).sum(1)[None] - 2 * A @ B.T
true_nn = d2(queries, base).argmin(1)                        # exact search: 5000 distances per query

# IVF build: a coarse k-means with 64 lists; every vector is stored in its nearest centroid's list
C = base[rng.choice(5000, 64, replace=False)]
for _ in range(10):
    lab = d2(base, C).argmin(1)
    C = np.array([base[lab == j].mean(0) if (lab == j).any() else C[j] for j in range(64)])
lab = d2(base, C).argmin(1)

for nprobe in [1, 2, 4, 8]:                                  # search only the nprobe closest lists
    hits, scanned = 0, 0
    for q, t in zip(queries, true_nn):
        lists = np.argsort(d2(q[None], C)[0])[:nprobe]
        cand = np.flatnonzero(np.isin(lab, lists)); scanned += len(cand)
        hits += cand[d2(q[None], base[cand])[0].argmin()] == t
    print(f"nprobe {nprobe}: recall@1 {hits / 100:.2f}  vectors scanned {scanned / 100 / 5000:.1%} of the database")
```

Probing one of 64 lists scans about 2% of the vectors and already finds the true nearest neighbour for
90% of queries. Two lists reach 100% here, because the data is clustered. On real embeddings, the
recall/nprobe curve is flatter, so you tune nprobe (or efSearch) against a recall target such as 0.95,
measured against exact search on a sample of queries.

## Exercise: k-NN regression

Predict the target for `x_q = 2.6` as the mean of its k=3 nearest neighbours (1-D). Print it rounded to 3.

```python exercise id=knnreg
import numpy as np
x = np.array([1.0, 2.0, 2.5, 3.0, 4.0, 5.0])
y = np.array([1.0, 2.2, 2.4, 3.1, 4.0, 5.2])
x_q, k = 2.6, 3
# TODO
print(0.0)
```

```text expect id=knnreg
2.567
```
```python solution id=knnreg
import numpy as np
x = np.array([1.0, 2.0, 2.5, 3.0, 4.0, 5.0])
y = np.array([1.0, 2.2, 2.4, 3.1, 4.0, 5.2])
x_q, k = 2.6, 3
nn = np.argsort(np.abs(x - x_q))[:k]
print(round(float(y[nn].mean()), 3))
```

Neighbours of 2.6 are 2.5, 3.0 and 2.0, so the answer is (2.4 + 3.1 + 2.2) / 3.

## Interview check

**Q: How does k-NN work and what are its costs?**
> Store the training set; to predict, find the k nearest points under a distance metric and vote or average. Training is O(1) but prediction is O(nd) per query and memory is O(nd), so it scales poorly without index structures.

**Q: How does k affect bias and variance?**
> Small k: low bias, high variance (k=1 memorizes, including noise). Large k: smoother, higher bias. Choose by cross-validation.

**Q: Why must features be scaled for k-NN?**
> The distance is dominated by features with large numeric range. Without scaling, a salary in dollars drowns out age in years.

**Q: What is the curse of dimensionality?**
> As dimensions grow, volume grows exponentially, data becomes sparse, and distances concentrate so the nearest and farthest neighbours are almost equally far. Neighbour-based and density methods degrade; you need far more data or a lower-dimensional representation.

**Q: How do vector databases find neighbours among a billion embeddings?**
> Approximate nearest-neighbour indexes: graph-based HNSW, inverted-file clustering (IVF) that searches only nearby clusters, and product quantization to compress vectors. They trade a little recall for orders-of-magnitude speed.
