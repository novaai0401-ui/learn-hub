---
title: PCA derived three ways
description: PCA as maximum variance (Lagrange multipliers to an eigenproblem), as minimum reconstruction error, and as SVD of centred data, with explained variance, whitening, and the pitfalls interviewers probe.
minutes: 16
objectives:
  - Derive the first principal component as the top eigenvector of the covariance
  - Show the equivalence of eigen-PCA and SVD-PCA
  - Choose k by explained variance and know when PCA misleads
---

## Explain it like I'm 10

You photograph a long, thin pencil from many angles. Which photo tells you the most? The one taken side-on, where
the pencil looks longest. **PCA** (principal component analysis) finds that best viewing direction for data: the direction where the
points are most spread out.

* Data about kids: height and arm length go up together. Instead of two numbers you could keep one, "overall size",
  and lose very little. That "overall size" direction is the first **principal component**.
* The second component is the next best direction at right angles to the first, and so on.

So PCA is "summarise many numbers with a few, keeping as much spread (information) as possible".

AI 1 shows PCA as a tool in [PCA](/learn/ml-foundations/09-unsupervised/02-pca). Here we derive it.

## Intuition

Find the direction along which the data spreads the most; project onto it; repeat orthogonally. Equivalently, find the
`k`-dimensional subspace that loses the least when you squash the data onto it.

## Formal statements

Centred data `X ∈ ℝ^{n×d}` (column means removed), covariance `S = X^T X/(n−1)`.

1. **Maximum variance**: maximise `Var(Xw) = w^T S w` subject to `‖w‖ = 1`. Lagrangian
   `w^T S w − λ(w^T w − 1)`, gradient `2Sw − 2λw = 0`, so `Sw = λw`: `w` is an eigenvector and the variance equals `λ`.
   Pick the largest. The next component maximises variance orthogonal to the first, and so on.
2. **Minimum reconstruction error**: minimise `Σ_i ‖x_i − WW^T x_i‖²` over orthonormal `W ∈ ℝ^{d×k}`; the solution
   spans the same top-`k` eigenvectors (Eckart-Young).
3. **SVD**: `X = UΣV^T` ⇒ `S = VΣ²V^T/(n−1)`. Components are the columns of `V`, eigenvalues `σ_i²/(n−1)`, scores `XV = UΣ`.

Explained variance ratio of component `i`: `λ_i / Σ_j λ_j`. Whitening: `z = Λ^{−1/2} V^T x` gives identity covariance.

## Worked example by hand

Points `(−1, −1), (0, 0), (1, 1)`, already centred. `S = (1/2)[[2, 2], [2, 2]] = [[1, 1], [1, 1]]`. Eigenvalues 2 and 0;
first component `(1, 1)/√2` explains 100% of the variance: all points lie on the diagonal.

```python run
import numpy as np
rng = np.random.default_rng(0)
z = rng.normal(size=(500, 1))
X = np.hstack([z * 3, z * 1 + 0.3 * rng.normal(size=(500, 1)), 0.5 * rng.normal(size=(500, 1))])
Xc = X - X.mean(axis=0)
S = Xc.T @ Xc / (len(X) - 1)
evals, evecs = np.linalg.eigh(S)
evals, evecs = evals[::-1], evecs[:, ::-1]
U, s, Vt = np.linalg.svd(Xc, full_matrices=False)
print("eigenvalues      :", np.round(evals, 4))
print("s^2/(n-1) from SVD:", np.round(s ** 2 / (len(X) - 1), 4))
print("same first axis (up to sign):", np.allclose(np.abs(evecs[:, 0]), np.abs(Vt[0])))
print("explained variance ratio:", np.round(evals / evals.sum(), 4))
k = 1
W = Vt[:k].T
recon = Xc @ W @ W.T
print("reconstruction MSE with k=1:", round(float(((Xc - recon) ** 2).sum() / (len(X) - 1)), 4),
      "= sum of dropped eigenvalues:", round(float(evals[k:].sum()), 4))
```

In production: `sklearn.decomposition.PCA(n_components=k).fit(X_train)` gives the same `explained_variance_` (it centres for you and uses SVD); `PCA(n_components=0.95)` picks `k` for 95% variance.

## Pitfalls interviewers probe

* **Forgetting to centre** makes the first component point at the mean. **Not scaling** lets the feature with the largest units dominate: standardise when units differ.
* Sign of a component is arbitrary (eigenvectors are defined up to `±`).
* PCA is linear and variance-driven: high variance is not the same as useful for the label (it is unsupervised). For nonlinear structure: kernel PCA, t-SNE, UMAP, autoencoders.
* Fit PCA on the training split only (otherwise leakage).
* For `d ≫ n`, compute via SVD of `X` (or of the `n×n` Gram matrix), never the `d×d` covariance.

## Where it is used in ML/AI

* Dimensionality reduction before k-means/k-NN, visualising embeddings, compressing features.
* Whitening inputs; analysing the effective dimension of representations and the spectrum of activations.
* Linear autoencoders with MSE loss learn the PCA subspace.

## Exercise: components for 95% variance

Using the eigenvalues of the covariance of `X` below, print how many components are needed to explain at least 95% of the variance, then the first ratio to 4 decimals.

```python exercise id=pca95
import numpy as np
rng = np.random.default_rng(3)
X = rng.normal(size=(400, 6)) * np.array([5.0, 3.0, 1.0, 0.5, 0.2, 0.1])
# TODO
print(0)
print(0)
```

```text expect id=pca95
2
0.7007
```

```python solution id=pca95
import numpy as np
rng = np.random.default_rng(3)
X = rng.normal(size=(400, 6)) * np.array([5.0, 3.0, 1.0, 0.5, 0.2, 0.1])
Xc = X - X.mean(axis=0)
ev = np.linalg.eigvalsh(np.cov(Xc, rowvar=False))[::-1]
ratio = ev / ev.sum()
print(int(np.searchsorted(np.cumsum(ratio), 0.95) + 1))
print(f"{ratio[0]:.4f}")
```

Population variances `25, 9, 1, 0.25, 0.04, 0.01` (sum 35.3): the first two hold about 96%, so expect 2.

## Interview check

**Q: Derive the first principal component.**
> Maximise `w^T S w` with `‖w‖ = 1`; the Lagrangian's stationarity gives `Sw = λw`, and the objective equals `λ`, so take the top eigenvector.

**Q: How does PCA relate to SVD?**
> For centred `X = UΣV^T`, the principal axes are `V`, variances `σ²/(n−1)`, and the projected data is `UΣ`. SVD is the numerically preferred route.

**Q: Why standardise before PCA?**
> PCA maximises variance, which depends on units; without scaling, a feature in grams beats one in kilograms.

**Q: Is the top principal component always useful for prediction?**
> No: it captures variance, not label information; a low-variance direction can be the discriminative one (use PLS or LDA if the label matters).

**Q: What reconstruction error do you get with k components?**
> The sum of the discarded eigenvalues (times `n−1` for the total squared error).
