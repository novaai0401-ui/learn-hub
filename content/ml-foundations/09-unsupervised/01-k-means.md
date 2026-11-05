---
title: k-means clustering
description: Lloyd's algorithm implemented from scratch, the inertia objective, k-means++ initialization, choosing k with the elbow and silhouette, and the algorithm's limits.
minutes: 15
objectives:
  - Implement Lloyd's algorithm and k-means++ seeding
  - Choose k with inertia and silhouette scores
  - Know when k-means fails and what to use instead
---

## Explain it like I'm 10

k-means sorts things into groups when nobody has said what the groups are. Shops use it to find kinds of customers; search systems use it to organise huge piles of data.

Story: plant 3 flags on a crowded playground and say "stand by your nearest flag". Then move each flag to the middle of its crowd. Children check again, some swap to a now-closer flag, and you move the flags again. Soon nobody wants to swap. "Join the nearest flag" and "move the flag to the middle" are the whole algorithm.

Where the flags start matters: two flags in one crowd can get stuck splitting it while another flag covers two crowds. So you spread the starting flags out (k-means++) and try several starts, keeping the tidiest.

How many flags? More always make tighter groups, so look for where one more stops helping (the elbow), or use the silhouette score.

Tiny example: a point averages 1 step from its own group and 4.5 from the next. Its silhouette is (4.5 - 1) / 4.5, about 0.78: clearly well placed.

Words to know:

- **Cluster / centroid**: a group, and its average point.
- **Inertia**: total squared distance to centroids; smaller is tighter.
- **Local minimum**: a result small moves cannot improve, though not the best.
- **Silhouette**: how much closer a point is to its group than the next.
- **Gaussian mixture / EM**: soft clustering with probabilities and different widths.
- **Dendrogram**: the merge tree of hierarchical clustering.

## The algorithm (Lloyd's)

Goal: split n points into k clusters minimizing **inertia**, the sum of squared distances from each
point to its cluster's centroid.

1. Initialize k centroids.
2. **Assign** each point to its nearest centroid.
3. **Update** each centroid to the mean of its points.
4. Repeat until assignments stop changing.

Each step can only lower inertia, so it converges, but to a **local** minimum that depends on the
start. Fixes: run several restarts (`n_init`) and keep the best, and seed with **k-means++**: pick the
first centroid at random, then each next one with probability proportional to its squared distance from
the nearest centroid chosen so far, which spreads the seeds out.

```python run
import numpy as np
rng = np.random.default_rng(0)
centers = np.array([[0, 0], [5, 5], [0, 6]])
X = np.vstack([rng.normal(c, 0.8, size=(60, 2)) for c in centers])

def kmeans_pp_init(X, k, rng):
    C = [X[rng.integers(len(X))]]
    for _ in range(k - 1):
        d2 = np.min(((X[:, None] - np.array(C)[None]) ** 2).sum(-1), axis=1)
        C.append(X[rng.choice(len(X), p=d2 / d2.sum())])
    return np.array(C)

def kmeans(X, k, seed=0, iters=100):
    r = np.random.default_rng(seed)
    C = kmeans_pp_init(X, k, r)
    for it in range(iters):
        labels = ((X[:, None] - C[None]) ** 2).sum(-1).argmin(1)
        newC = np.array([X[labels == j].mean(0) if np.any(labels == j) else C[j] for j in range(k)])
        if np.allclose(newC, C):
            break
        C = newC
    inertia = float(((X - C[labels]) ** 2).sum())
    return C, labels, inertia, it

for seed in range(3):
    C, labels, inertia, it = kmeans(X, 3, seed=seed)
    print(f"seed {seed}: converged after {it} iterations, inertia {inertia:.2f}, sizes {sorted(np.bincount(labels).tolist())}")

best = min((kmeans(X, 3, seed=s) for s in range(5)), key=lambda r: r[2])   # restarts, like n_init
print("best of 5 restarts, inertia", round(best[2], 2))
print("centroids (sorted):", np.round(best[0][np.lexsort((best[0][:, 1], best[0][:, 0]))], 2).tolist())
```

Look at seed 0: even with k-means++ it got stuck with inertia about 907, two centroids splitting one
blob and one centroid covering the other two. Seeds 1 and 2 find the true structure (inertia about 229).
That is why you run several initializations (`n_init`) and keep the lowest inertia. Careful with the
default: since scikit-learn 1.4, `KMeans(n_init="auto")` runs only **one** k-means++ initialization (10
with `init="random"`), so on hard data set `n_init=10` explicitly.

## Choosing k

* **Elbow**: plot inertia vs k; it always falls, look for the bend.
* **Silhouette** for a point: `(b - a) / max(a, b)`, where a is the mean distance to its own cluster and b to the nearest other cluster. Ranges -1 to 1; pick the k with the highest mean.
* Or domain needs ("we can run 4 marketing campaigns").

```python run
import numpy as np
rng = np.random.default_rng(0)
X = np.vstack([rng.normal(c, 0.8, size=(60, 2)) for c in [[0, 0], [5, 5], [0, 6]]])
D = np.sqrt(((X[:, None] - X[None]) ** 2).sum(-1))           # all pairwise distances, for silhouette

def kmeans_pp_init(X, k, r):                                  # k-means++: spread the starting centroids
    C = [X[r.integers(len(X))]]
    for _ in range(k - 1):
        d2 = ((X[:, None] - np.array(C)[None]) ** 2).sum(-1).min(1)
        C.append(X[r.choice(len(X), p=d2 / d2.sum())])        # pick far points with prob ~ distance²
    return np.array(C)

def kmeans(X, k, n_init=3, seed=0):
    r = np.random.default_rng(seed); best = None
    for _ in range(n_init):
        C = kmeans_pp_init(X, k, r)
        for _ in range(100):
            lab = ((X[:, None] - C[None]) ** 2).sum(-1).argmin(1)
            newC = np.array([X[lab == j].mean(0) if (lab == j).any() else C[j] for j in range(k)])
            if np.allclose(newC, C): break
            C = newC
        inertia = float(((X - C[lab]) ** 2).sum())
        if best is None or inertia < best[0]: best = (inertia, lab)
    return best

def silhouette(D, lab):
    s = []
    for i in range(len(lab)):
        same = lab == lab[i]; same[i] = False
        if not same.any(): s.append(0.0); continue            # singleton cluster: silhouette 0 by convention
        a = D[i, same].mean()                                  # mean distance to my own cluster
        b = min(D[i, lab == c].mean() for c in np.unique(lab) if c != lab[i])   # nearest other cluster
        s.append((b - a) / max(a, b))
    return float(np.mean(s))

for k in range(2, 7):
    inertia, lab = kmeans(X, k)
    print(f"k={k}  inertia {inertia:8.1f}  silhouette {silhouette(D, lab):.3f}")
```

Inertia always falls with k (938 → 229 → 200 → ...), but the drop after k = 3 is small: that is the elbow.
The silhouette peaks at k = 3 (0.720), matching the three blobs. Splitting a real blob at k = 4 makes
points near the cut close to the other half, so their b shrinks towards a and the score falls. The
scikit-learn equivalents (static; importing sklearn costs seconds in the browser):

```python
from sklearn.cluster import KMeans, MiniBatchKMeans
from sklearn.metrics import silhouette_score
km = KMeans(n_clusters=3, init="k-means++", n_init="auto", random_state=0).fit(X)
km.inertia_, silhouette_score(X, km.labels_)
MiniBatchKMeans(n_clusters=3, batch_size=1024)    # for millions of rows
```

## Limits

k-means assumes roughly spherical, similarly sized clusters (it is a Gaussian mixture with equal,
spherical covariances and hard assignments). It fails on elongated or nested shapes and is sensitive to
scale and outliers. Alternatives: **Gaussian mixture models** (soft assignment, elliptical clusters,
fitted with EM), **DBSCAN/HDBSCAN** (density-based, arbitrary shapes, finds noise, no k), hierarchical
clustering. Complexity is O(n·k·d) per iteration; **mini-batch k-means** scales to huge data. k-means is
also how vector indexes (IVF) and vector quantization build their codebooks.

## Gaussian mixtures and EM: soft k-means

A **Gaussian mixture model** says each point came from one of K Gaussians, picked with probability πₖ.
It is fitted by **expectation-maximization**:

* **E-step**: compute each point's responsibility `rᵢₖ = πₖ N(xᵢ | μₖ, σₖ²) / Σⱼ πⱼ N(xᵢ | μⱼ, σⱼ²)`;
* **M-step**: refit πₖ, μₖ and σₖ² as responsibility-weighted averages, which is a weighted MLE.

Each iteration never decreases the log-likelihood, and like k-means it finds a local optimum. k-means
is the limit of EM with equal spherical variances shrinking to zero, so responsibilities become 0/1.

```python run
import numpy as np
rng = np.random.default_rng(0)
x = np.r_[rng.normal(-2, 0.5, 300), rng.normal(1.5, 1.5, 700)]   # two clusters, different widths

pi, mu, var = np.array([0.5, 0.5]), np.array([-1.0, 1.0]), np.array([1.0, 1.0])
for it in range(60):
    # E-step: responsibilities r[i, k] = P(component k | x_i), a SOFT assignment
    dens = pi * np.exp(-(x[:, None] - mu) ** 2 / (2 * var)) / np.sqrt(2 * np.pi * var)
    ll = np.log(dens.sum(1)).sum()
    r = dens / dens.sum(1, keepdims=True)
    # M-step: weighted MLE of each component's weight, mean and variance
    nk = r.sum(0); pi = nk / len(x)
    mu = (r * x[:, None]).sum(0) / nk
    var = (r * (x[:, None] - mu) ** 2).sum(0) / nk
    if it in (0, 5, 59): print(f"iter {it:>2}  log-likelihood {ll:9.2f}")
print("weights", np.round(pi, 3), " means", np.round(mu, 3), " stds", np.round(np.sqrt(var), 3))
q = np.array([-1.0, -0.5, 0.0])
dq = pi * np.exp(-(q[:, None] - mu) ** 2 / (2 * var)) / np.sqrt(2 * np.pi * var)
print("P(narrow component | x) for x = -1, -0.5, 0:", np.round(dq[:, 0] / dq.sum(1), 3))
```

EM recovers the weights (true 0.3/0.7, fitted 0.284/0.716), the means (true -2/1.5, fitted
-2.049/1.357, off by sampling noise in the wide component) and the **different widths** (true 0.5/1.5,
fitted 0.495/1.485). k-means cannot do that: it would put the boundary halfway between the means. The
soft assignment is the other gain. At x = -1, two narrow standard deviations from -2, the point is still
31% "narrow cluster"; at x = -0.5 it is 2%, because the wide component covers it. In scikit-learn:
`GaussianMixture(n_components=2, covariance_type="full").fit(X)`, choosing K by BIC (`.bic(X)`).
**Hierarchical (agglomerative) clustering** is the other classic. Start with every point as its own
cluster and repeatedly merge the two closest clusters. "Closest" is the **linkage**:

* **single**: the closest pair of members. It finds chained, elongated shapes but suffers chaining
  through noise;
* **complete**: the farthest pair, which gives compact clusters;
* **average**: the mean pairwise distance;
* **Ward**: the merge that increases within-cluster variance least, closest in spirit to k-means.

The merge history is a **dendrogram**; cutting it at a height gives any K without refitting. The naive
cost is O(n²) memory for the distance matrix and O(n³) time, so it suits thousands of points, not
millions.

```python run
import numpy as np
pts = np.array([[0.0, 0.0], [0.0, 1.0], [5.0, 0.0], [5.0, 1.5], [9.0, 0.0]])
clusters = [[i] for i in range(len(pts))]
D = np.sqrt(((pts[:, None] - pts[None]) ** 2).sum(-1))
while len(clusters) > 1:                       # agglomerative, single linkage: closest pair of members
    best = min(((D[np.ix_(a, b)].min(), i, j) for i, a in enumerate(clusters)
                for j, b in enumerate(clusters) if i < j))
    d, i, j = best
    print(f"merge {clusters[i]} + {clusters[j]} at distance {d:.2f}")
    clusters = [c for k, c in enumerate(clusters) if k not in (i, j)] + [clusters[i] + clusters[j]]
```

The merge distances (1.00, 1.50, 4.00, 5.00) are the dendrogram heights. The big jump before the last
merges suggests where to cut. In scikit-learn: `AgglomerativeClustering(n_clusters=3, linkage="ward")`;
scipy has `linkage` and `dendrogram` for plotting.

## Exercise: one Lloyd iteration

Given points and two starting centroids, do one assignment step and one update step. Print the new
centroids rounded to 3.

```python exercise id=lloyd
import numpy as np
X = np.array([[1.0, 1.0], [1.5, 2.0], [2.9, 4.0], [5.0, 7.0], [3.5, 5.0], [4.5, 5.0]])
C = np.array([[1.0, 1.0], [5.0, 7.0]])
# TODO
print(np.round(C, 3))
```

```text expect id=lloyd
[[1.8   2.333]
 [4.333 5.667]]
```
```python solution id=lloyd
import numpy as np
X = np.array([[1.0, 1.0], [1.5, 2.0], [2.9, 4.0], [5.0, 7.0], [3.5, 5.0], [4.5, 5.0]])
C = np.array([[1.0, 1.0], [5.0, 7.0]])
labels = ((X[:, None] - C[None]) ** 2).sum(-1).argmin(1)
C = np.array([X[labels == j].mean(0) for j in range(2)])
print(np.round(C, 3))
```

## Exercise: silhouette of one point

Compute the silhouette `(b - a) / max(a, b)` of point `p` given its own cluster and the other cluster
(Euclidean distances). Print it rounded to 4.

```python exercise id=silhouette
import numpy as np
p = np.array([0.0, 0.0])
own = np.array([[1.0, 0.0], [0.0, 1.0]])          # other members of p's cluster
other = np.array([[4.0, 0.0], [0.0, 5.0]])
# TODO
print(0.0)
```

```text expect id=silhouette
0.7778
```
```python solution id=silhouette
import numpy as np
p = np.array([0.0, 0.0])
own = np.array([[1.0, 0.0], [0.0, 1.0]])
other = np.array([[4.0, 0.0], [0.0, 5.0]])
a = np.linalg.norm(own - p, axis=1).mean()
b = np.linalg.norm(other - p, axis=1).mean()
print(round(float((b - a) / max(a, b)), 4))
```

## Interview check

**Q: Describe the k-means algorithm and its objective.**
> Minimize within-cluster sum of squared distances. Alternate assigning each point to the nearest centroid and recomputing centroids as means until assignments stabilize. Each step lowers the objective, so it converges, but only to a local optimum.

**Q: Why k-means++?**
> Random initialization can put two seeds in one cluster and none in another, giving poor local optima. k-means++ samples seeds with probability proportional to squared distance from existing seeds, spreading them out; it has a provable O(log k) approximation guarantee and speeds convergence.

**Q: How do you choose k?**
> The elbow in inertia vs k, the silhouette score, the gap statistic, BIC for Gaussian mixtures, or business constraints. Validate that clusters are stable across seeds and meaningful to stakeholders.

**Q: When does k-means fail?**
> Non-spherical or nested clusters, very different cluster sizes or densities, outliers (the mean is pulled), unscaled features, and categorical data (use k-modes). Use GMMs, DBSCAN/HDBSCAN or spectral clustering instead.

**Q: k-means vs Gaussian mixture models?**
> k-means makes hard assignments with spherical, equal-variance clusters. GMMs fit full covariances and mixing weights with EM, giving soft probabilities and elliptical clusters. k-means is the zero-variance limit of a GMM with shared spherical covariance.
