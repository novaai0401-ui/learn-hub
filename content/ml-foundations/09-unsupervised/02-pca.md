---
title: Principal component analysis
description: PCA from scratch via the covariance eigendecomposition and via SVD, explained variance, reconstruction, whitening, and when to use t-SNE or UMAP instead.
minutes: 16
objectives:
  - Implement PCA with eigendecomposition and with SVD
  - Choose the number of components from explained variance
  - Explain what PCA preserves and what it cannot capture
---

## Explain it like I'm 10

PCA squashes data with many columns into fewer columns while keeping as much of the important spread as possible. It helps you draw, compress or speed up work on data with too many measurements.

Story: photographing a pencil. From the side you see its full length; end-on it is a dot and you learn almost nothing. PCA finds the best camera angle, the direction where the data is most spread out, then the next best at right angles, and so on. Keeping the first few is like keeping the most informative photos.

Tiny example: spreads along the directions of 5, 2.5, 1.2, 0.8, 0.3 and 0.2 (total 10). The first four cover 9.5 of 10, so four directions keep at least 90%.

First centre the data on its average, and rescale columns measured in different units, or the biggest unit hogs the first direction.

Where the picture stops working: PCA only finds straight-line directions. Data lying on a curve, like a rolled-up carpet, cannot be unrolled by it.

Words to know:

- **Principal component**: a chosen direction of biggest spread.
- **Variance**: spread along a direction.
- **Explained variance ratio**: share of total spread each component keeps.
- **Covariance matrix**: how each pair of features varies together.
- **Eigenvector / eigenvalue**: a direction and its amount of spread.
- **SVD**: a stable way to compute the components.
- **t-SNE / UMAP**: non-linear tools for 2-D pictures only.

## The idea

Find orthogonal directions of **maximum variance**. Project the data onto the top k of them to reduce
dimensionality while keeping as much information (variance) as possible. Equivalently, PCA finds the
k-dimensional linear subspace with the smallest squared **reconstruction error**.

Recipe:

1. Center the data (subtract the mean; standardize too if features have different units).
2. Covariance matrix `Σ = XᵀX / (n - 1)`.
3. Eigendecomposition `Σ v = λ v`. The eigenvectors are the principal components; each eigenvalue is the variance along its component.
4. Sort by λ, keep the top k, project: `Z = X V_k`.

In practice use the **SVD** of the centered data, `X = U S Vᵀ`: the rows of `Vᵀ` are the components and
`λᵢ = sᵢ² / (n - 1)`. It is more numerically stable and never forms `XᵀX`.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 500
t = rng.normal(size=n)
X = np.column_stack([t + 0.1 * rng.normal(size=n),
                     2 * t + 0.1 * rng.normal(size=n),
                     rng.normal(size=n) * 0.5])                  # 2 correlated features + 1 independent
Xc = X - X.mean(0)

cov = Xc.T @ Xc / (n - 1)
vals, vecs = np.linalg.eigh(cov)                                  # ascending order
order = np.argsort(vals)[::-1]; vals, vecs = vals[order], vecs[:, order]
print("eigenvalues:", np.round(vals, 4))
print("explained variance ratio:", np.round(vals / vals.sum(), 4))

U, S, Vt = np.linalg.svd(Xc, full_matrices=False)
print("from SVD:   ", np.round(S ** 2 / (n - 1), 4))
print("PC1 direction (sign is arbitrary):", np.round(np.abs(Vt[0]), 3))

Z = Xc @ Vt[:2].T                                                 # project to 2-D
X_rec = Z @ Vt[:2] + X.mean(0)                                    # reconstruct
print("reconstruction MSE with 2 components:", round(float(np.mean((X - X_rec) ** 2)), 5))
```

scikit-learn's `PCA` centres the data and uses the same SVD (static; importing sklearn costs seconds in
the browser):

```python
from sklearn.decomposition import PCA
p = PCA(n_components=2).fit(X)        # or PCA(n_components=0.95) to keep 95% of the variance
p.explained_variance_ratio_           # [0.9493, 0.049]
p.components_                         # rows are the principal directions (= Vt[:2])
Z = p.transform(X); X_rec = p.inverse_transform(Z)
```

PC1 points along `(1, 2, 0)/√5` ≈ `(0.447, 0.894, 0)`: the shared factor t. Note that component signs
are arbitrary; two libraries may return opposite signs.

## Choosing k and using PCA

* Keep enough components for 90 to 99% of the variance (`PCA(n_components=0.95)`), or look for an elbow in the scree plot.
* Uses: compression, denoising, visualization (2-D), speeding up downstream models, removing collinearity, whitening (scale components to unit variance).
* Fit PCA on **training data only**, inside a pipeline (it is a fitted transform, so it leaks otherwise).
* **Standardize first** when units differ, or the feature with the largest scale dominates PC1.

## Limits

PCA is linear and variance-driven: high variance is not always what matters for your target, and it
misses curved structure. Non-linear alternatives: kernel PCA, autoencoders, and for **visualization
only**, t-SNE and UMAP (they preserve local neighbourhoods; distances between clusters and cluster
sizes in their plots are not meaningful).

## Exercise: explained variance

Given eigenvalues, print the smallest number of components that explain at least 90% of the variance.

```python exercise id=evr
import numpy as np
eigvals = np.array([5.0, 2.5, 1.2, 0.8, 0.3, 0.2])
# TODO: cumulative ratio, first index reaching 0.9
print(0)
```

```text expect id=evr
4
```
```python solution id=evr
import numpy as np
eigvals = np.array([5.0, 2.5, 1.2, 0.8, 0.3, 0.2])
cum = np.cumsum(eigvals) / eigvals.sum()
print(int(np.argmax(cum >= 0.9)) + 1)
```

By hand: total 10; cumulative 0.5, 0.75, 0.87, 0.95, so 4 components.

## Exercise: PCA via SVD

Center `X`, take the SVD, and print the variance explained by the first component (`s₁² / (n-1)`) rounded to 4.

```python exercise id=pcasvd
import numpy as np
X = np.array([[2.0, 0.0], [0.0, 2.0], [-2.0, 0.0], [0.0, -2.0], [3.0, 3.0], [-3.0, -3.0]])
# TODO
print(0.0)
```

```text expect id=pcasvd
8.8
```
```python solution id=pcasvd
import numpy as np
X = np.array([[2.0, 0.0], [0.0, 2.0], [-2.0, 0.0], [0.0, -2.0], [3.0, 3.0], [-3.0, -3.0]])
Xc = X - X.mean(0)
S = np.linalg.svd(Xc, compute_uv=False)
print(round(float(S[0] ** 2 / (len(X) - 1)), 4))
```

## Interview check

**Q: Explain PCA in one minute.**
> PCA finds orthogonal directions of maximum variance by eigendecomposing the covariance matrix of centered data (or via SVD of the data). Projecting onto the top k components gives the best rank-k linear approximation in squared error. Eigenvalues tell you how much variance each component explains.

**Q: Why center (and often standardize) before PCA?**
> Without centering, the first component points towards the mean rather than the direction of variance. Without standardizing, features with large units dominate the variance and thus the components.

**Q: Why use SVD instead of eigendecomposing the covariance?**
> Forming XᵀX squares the condition number and loses precision; SVD on X directly is more stable, and truncated/randomized SVD is efficient for large sparse data.

**Q: Is PCA feature selection?**
> No. Each component is a linear combination of all original features, so it reduces dimensionality but not the number of features you must collect, and components are harder to interpret.

**Q: PCA vs t-SNE/UMAP?**
> PCA is linear, deterministic, invertible and preserves global variance, so it can be used as a preprocessing step. t-SNE and UMAP are non-linear, stochastic and preserve local neighbourhoods for visualization; global distances and cluster sizes in their plots are not reliable and they are rarely used as model inputs.
