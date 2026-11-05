---
title: Kernels and Gaussian processes
description: Feature maps and the kernel trick, Mercer's condition and PSD Gram matrices, RBF/polynomial/linear kernels, kernel ridge regression, Gaussian processes as distributions over functions, the GP posterior, marginal likelihood and its O(n^3) cost.
minutes: 18
objectives:
  - Explain the kernel trick and verify a kernel's Gram matrix is PSD
  - Implement kernel ridge regression and a GP posterior from scratch
  - Interpret GP uncertainty, length scales and marginal likelihood
---

## Explain it like I'm 10

Some patterns cannot be split by a straight line on paper: red dots in the middle, blue dots in a ring around them. Lift the
paper into a tent (give each dot a height equal to its distance from the centre) and now a flat sheet *can* slice red from blue.
A **kernel** is a shortcut that lets the computer work as if the dots had been lifted into that extra space, without actually
computing the lifted positions. It only needs "how similar are these two dots?"

A **Gaussian process** is a way to guess a whole wiggly curve from a few points, and also say how *sure* it is. Near the points
you measured, it is confident; far away, it admits "could be anything around here". Like guessing the temperature between two
weather stations: easy halfway between them, hard 500 km away.

## Formal statements

* A **kernel** `k(x, x') = ⟨φ(x), φ(x')⟩` for some feature map `φ`. **Mercer**: `k` is a valid kernel iff every Gram matrix `K_ij = k(x_i, x_j)` is symmetric PSD.
* Examples: linear `x·x'`; polynomial `(x·x' + c)^d` (feature space of all monomials up to degree `d`); **RBF** `exp(−‖x − x'‖²/(2ℓ²))` (infinite-dimensional feature space).
  Sums and products of kernels are kernels.
* **Kernel trick**: algorithms that only use dot products (SVM dual, ridge, PCA) can replace them with `k`.
  **Representer theorem**: the regularised solution is `f(x) = Σ α_i k(x_i, x)`.
* **Kernel ridge regression**: `α = (K + λI)⁻¹ y`, prediction `f(x*) = k_*^T α`. Cost `O(n³)` train, `O(n)` per prediction.
* **Gaussian process** `f ~ GP(m, k)`: any finite set of function values is jointly Gaussian with covariance `K`.
  With noisy observations `y = f(X) + ε`, `ε ~ N(0, σ²I)`, the posterior at test points is (Gaussian conditioning, module 07):
  `μ_* = K_*^T (K + σ²I)⁻¹ y`, `Σ_* = K_** − K_*^T (K + σ²I)⁻¹ K_*`.
  The GP mean equals kernel ridge regression with `λ = σ²`; the GP adds calibrated variance.
* **Log marginal likelihood** `log p(y) = −½ y^T (K+σ²I)⁻¹ y − ½ log|K+σ²I| − (n/2) log 2π`: a data-fit term plus a complexity penalty; maximise it to choose `ℓ` and `σ²`.
* Practicalities: Cholesky with jitter, `O(n³)` limits exact GPs to ~10⁴ points (sparse/inducing-point GPs scale further). Infinitely wide neural nets are GPs (NNGP) and train like kernel methods (NTK).

## Worked example by hand

RBF with `ℓ = 1`: `k(0, 1) = e^{−0.5} ≈ 0.6065`, `k(0, 3) = e^{−4.5} ≈ 0.0111`. One observation `y = 2` at `x = 0`, noise `σ² = 0.1`:
posterior mean at `x* = 1` is `0.6065 × 2/1.1 ≈ 1.1028`; variance `1 − 0.6065²/1.1 ≈ 0.6656`. At `x* = 3` the mean is ≈ 0.02 and the variance ≈ 1: back to the prior.

```python run
import numpy as np
rbf = lambda A, B, l=1.0: np.exp(-((A[:, None] - B[None, :]) ** 2) / (2 * l * l))
X, y, s2 = np.array([0.0]), np.array([2.0]), 0.1
for xs in [1.0, 3.0]:
    Ks = rbf(X, np.array([xs])); K = rbf(X, X) + s2 * np.eye(1)
    mu = (Ks.T @ np.linalg.solve(K, y)).item(); var = (1 - Ks.T @ np.linalg.solve(K, Ks)).item()
    print(f"x*={xs}: mean {mu:.4f}, var {var:.4f}")
# GP regression on noisy sine data with Cholesky
rng = np.random.default_rng(0)
Xtr = np.sort(rng.uniform(-3, 3, 12)); ytr = np.sin(Xtr) + 0.1 * rng.normal(size=12)
Xte = np.array([-2.0, 0.0, 2.0, 5.0])
def gp(l, s2=0.01):
    K = rbf(Xtr, Xtr, l) + (s2 + 1e-9) * np.eye(len(Xtr))
    Lc = np.linalg.cholesky(K)
    alpha = np.linalg.solve(Lc.T, np.linalg.solve(Lc, ytr))
    Ks = rbf(Xtr, Xte, l)
    v = np.linalg.solve(Lc, Ks)
    mu, var = Ks.T @ alpha, 1 - np.sum(v * v, axis=0)
    lml = -0.5 * ytr @ alpha - np.log(np.diag(Lc)).sum() - len(Xtr) / 2 * np.log(2 * np.pi)
    return mu, var, lml
mu, var, _ = gp(1.0)
for x_, m_, v_ in zip(Xte, mu, var):
    print(f"x={x_:+.1f}: mean {m_:+.3f} (sin {np.sin(x_):+.3f}), std {np.sqrt(max(v_, 0)):.3f}")
for l in [0.1, 1.0, 10.0]:
    print(f"length scale {l:>4}: log marginal likelihood {gp(l)[2]:.2f}")
# kernel trick: polynomial kernel equals the explicit feature map dot product
a, b = np.array([1.0, 2.0]), np.array([3.0, -1.0])
phi = lambda v: np.array([v[0] ** 2, v[1] ** 2, np.sqrt(2) * v[0] * v[1], np.sqrt(2) * v[0], np.sqrt(2) * v[1], 1.0])
print("(a.b + 1)^2 =", (a @ b + 1) ** 2, " phi(a).phi(b) =", round(float(phi(a) @ phi(b)), 6))
G = rbf(Xtr, Xtr)
print("RBF Gram matrix min eigenvalue >= -1e-10:", bool(np.linalg.eigvalsh(G).min() > -1e-10))
```

The marginal likelihood prefers the middle length scale: too short overfits (complexity penalty), too long underfits (data-fit term).

## Where it is used in ML/AI

* SVMs with RBF kernels; kernel ridge; kernel PCA ([SVM in AI 1](/learn/ml-foundations/08-classic-algorithms/05-svm)).
* Bayesian optimisation for hyperparameter tuning uses a GP surrogate and an acquisition function (expected improvement).
* Neural tangent kernel and NNGP theory explain wide-network training; attention can be read as a kernel smoother (`softmax(qk)` weights).
* Random Fourier features approximate an RBF kernel with `cos(ωx + b)` features for linear-time scaling.

## Exercise: kernel ridge regression

Fit kernel ridge regression with an RBF kernel (`ℓ = 1`) and `λ = 0.1` on the training data, then print the prediction at `x = 1.5` to 4 decimals.

```python exercise id=krr
import numpy as np
Xtr = np.array([0.0, 1.0, 2.0, 3.0])
ytr = np.array([0.0, 1.0, 4.0, 9.0])
rbf = lambda A, B: np.exp(-((A[:, None] - B[None, :]) ** 2) / 2)
# TODO: alpha = (K + lam I)^-1 y, f(x*) = k*^T alpha
print(0)
```

```text expect id=krr
2.0750
```

```python solution id=krr
import numpy as np
Xtr = np.array([0.0, 1.0, 2.0, 3.0])
ytr = np.array([0.0, 1.0, 4.0, 9.0])
rbf = lambda A, B: np.exp(-((A[:, None] - B[None, :]) ** 2) / 2)
alpha = np.linalg.solve(rbf(Xtr, Xtr) + 0.1 * np.eye(4), ytr)
print(f"{float((rbf(np.array([1.5]), Xtr) @ alpha)[0]):.4f}")
```

## Interview check

**Q: What is the kernel trick?**
> Replacing inner products `φ(x)·φ(x')` with a kernel `k(x, x')`, so an algorithm that only needs dot products works in a high- or infinite-dimensional feature space without computing `φ`.

**Q: What makes a function a valid kernel?**
> Symmetry and positive semidefiniteness of every Gram matrix it generates (Mercer's condition).

**Q: What is a Gaussian process?**
> A distribution over functions where any finite collection of function values is jointly Gaussian, specified by a mean function and a covariance kernel. Its posterior is given in closed form by Gaussian conditioning.

**Q: How are GP regression and kernel ridge regression related?**
> The GP posterior mean equals the kernel ridge predictor with `λ = σ²`; the GP additionally gives predictive variance and a marginal likelihood for hyperparameters.

**Q: Why don't exact GPs scale and what are the fixes?**
> They need the Cholesky of an `n×n` matrix (`O(n³)` time, `O(n²)` memory). Fixes: inducing points (sparse/variational GPs), random features, structured kernels (KISS-GP), local GPs.
