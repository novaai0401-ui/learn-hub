---
title: Positive-definite matrices and quadratic forms
description: Quadratic forms x^T A x, positive (semi)definite matrices, the four equivalent tests, Cholesky, Gram and covariance matrices, and why PD Hessians mean bowls.
minutes: 14
objectives:
  - Test definiteness with eigenvalues, Cholesky, or Sylvester's criterion
  - Explain why covariance and Gram matrices are positive semidefinite
  - Link definiteness of the Hessian to minima, maxima and saddles
---

## Explain it like I'm 10

Think of a bowl. Wherever you drop a marble, it rolls to one lowest point at the bottom. A
**positive-definite** matrix describes such a bowl: in every direction you walk from the centre, you go *up*.

* A flat-bottomed trough (you can walk along it without climbing) is **positive semidefinite**: never down, sometimes flat.
* A horse saddle goes up one way and down another: that is **indefinite**.
* The formula `x^T A x` (read "x-transpose A x") is just the height of the bowl at position `x`. For the simplest bowl, height = x² + y²: at (1, 2) the height is 5.

Training a model is rolling a marble to the bottom of a bowl-like landscape, so knowing what makes a bowl matters.

## Intuition

A **quadratic form** `q(x) = x^T A x` is the multivariable version of `a x²`. If it is positive for every non-zero `x`,
its graph is an upward bowl with a single bottom: that is a **positive-definite** (PD) matrix. Loss surfaces near a
minimum look like such bowls, covariance matrices are always at least "flat bowls" (PSD), and kernels must be PSD.

## Formal statements

For symmetric `A ∈ ℝ^{n×n}`:

* **PD**: `x^T A x > 0` for all `x ≠ 0`. **PSD**: `≥ 0`. Negative definite / indefinite similarly.
* Equivalent tests for PD: (1) all eigenvalues `> 0`; (2) a Cholesky factor `A = LL^T` exists with positive diagonal;
  (3) **Sylvester**: all leading principal minors `> 0`; (4) `A = B^T B` with `B` of full column rank.
* Any `B^T B` (Gram matrix) is PSD: `x^T B^T B x = ‖Bx‖² ≥ 0`. A covariance matrix `E[(x−μ)(x−μ)^T]` is PSD for the same reason.
* Adding `λI` (`λ > 0`) to a PSD matrix makes it PD: eigenvalues shift by `λ`. This is ridge regression and "jitter" in Gaussian processes.
* In an orthonormal eigenbasis `q(x) = Σ λ_i y_i²`, so level sets are ellipses with axes along eigenvectors and half-lengths `∝ 1/√λ_i`.

## Worked example by hand

`A = [[2, −1], [−1, 2]]`: leading minors `2 > 0` and `det = 4 − 1 = 3 > 0`, so PD. Eigenvalues `3, 1`.
`q(1, 1) = 2 − 1 − 1 + 2 = 2 > 0`. Now `C = [[1, 2], [2, 1]]`: `det = −3 < 0`, indefinite: `q(1, −1) = 1 − 4 + 1 = −2`.

```python run
import numpy as np
def classify(M):
    w = np.linalg.eigvalsh(M)
    if np.all(w > 1e-12): return "positive definite"
    if np.all(w >= -1e-12): return "positive semidefinite"
    if np.all(w < -1e-12): return "negative definite"
    return "indefinite"
for M in [np.array([[2.0, -1], [-1, 2]]), np.array([[1.0, 2], [2, 1]]), np.array([[1.0, 1], [1, 1]])]:
    print(M.tolist(), "->", classify(M), " eig:", np.round(np.linalg.eigvalsh(M), 4))
L = np.linalg.cholesky(np.array([[2.0, -1], [-1, 2]]))
print("Cholesky L:\n", np.round(L, 4))
try:
    np.linalg.cholesky(np.array([[1.0, 2], [2, 1]]))
except np.linalg.LinAlgError:
    print("Cholesky fails on an indefinite matrix")
rng = np.random.default_rng(0)
X = rng.normal(size=(5, 8))           # fewer samples than features
S = np.cov(X, rowvar=False)
w = np.linalg.eigvalsh(S)
print("sample covariance min eig ~ 0 (PSD, singular):", bool(abs(w.min()) < 1e-10))
print("after + 0.1 I min eig:", round(float(np.linalg.eigvalsh(S + 0.1 * np.eye(8)).min()), 4))
```

## Where it is used in ML/AI

* Second-order test: at a critical point, PD Hessian = local min, ND = local max, indefinite = saddle (module 05). In deep nets most critical points are saddles.
* Convexity: a twice-differentiable function is convex iff its Hessian is PSD everywhere (module 10).
* Gaussian distributions need a PD covariance; sampling uses `μ + Lz` with Cholesky `L`.
* Kernels (module 12) must produce PSD Gram matrices (Mercer); GPs add jitter `1e-6 I` before Cholesky.
* Newton and natural-gradient methods require PD curvature matrices, hence damping `H + λI`.

## Exercise: Sylvester's criterion

Without `np.linalg.eig`, check PD for `A` using leading principal minors (use `np.linalg.det` on the top-left `k×k` blocks). Print the three minors rounded to 4 decimals, then `True`/`False`.

```python exercise id=sylvester
import numpy as np
A = np.array([[4.0, 2, 0], [2, 3, 1], [0, 1, 2]])
# TODO
print(0)
```

```text expect id=sylvester
4.0
8.0
12.0
True
```

```python solution id=sylvester
import numpy as np
A = np.array([[4.0, 2, 0], [2, 3, 1], [0, 1, 2]])
minors = [round(float(np.linalg.det(A[:k, :k])), 4) for k in range(1, 4)]
for m in minors:
    print(m)
print(all(m > 0 for m in minors))
```

By hand: `4`, `12 − 4 = 8`, and `det A = 4(6 − 1) − 2(4 − 0) + 0 = 12`.

## Interview check

**Q: Why is every covariance matrix positive semidefinite?**
> `v^T Σ v = Var(v^T x) ≥ 0` for every `v`; equivalently `Σ` is a Gram matrix of centred data.

**Q: When is a sample covariance singular?**
> When `n ≤ d` (fewer samples than features) or features are collinear; regularise with shrinkage `Σ + λI`.

**Q: How do you test positive definiteness in practice?**
> Attempt a Cholesky factorisation: it succeeds iff the matrix is PD, and it is the cheapest test (`n³/3`).

**Q: What does the Hessian's definiteness tell you at a critical point?**
> PD: local minimum; ND: local maximum; indefinite: saddle; singular: the test is inconclusive (flat directions).

**Q: Why add a small multiple of the identity (jitter)?**
> It lifts every eigenvalue by `λ`, turning a PSD (possibly numerically indefinite) matrix into a PD one so Cholesky and inverses are stable. Ridge is exactly this on `X^T X`.
