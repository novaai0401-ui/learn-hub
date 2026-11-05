---
title: Projections, orthogonality and least squares
description: Projecting onto a line and a subspace, projection matrices, Gram-Schmidt and QR, the normal equations derived geometrically, and the pseudo-inverse.
minutes: 15
objectives:
  - Derive the projection onto a column space and the normal equations
  - Use QR for numerically stable least squares
  - Explain the pseudo-inverse and the minimum-norm solution
---

## Explain it like I'm 10

Stand under a lamp at noon: your **shadow** on the floor is your **projection** onto the floor. It is the spot
on the floor closest to you, and the line from your head to the shadow goes straight down, at a right angle to the floor.

* Least squares uses the same idea. You have dots on a graph that do not sit on any straight line. You want the line
  that is "closest" to all of them. The best line is the shadow of your data on the "space of all straight lines", and
  the leftover misses (the errors) stand at right angles to that space.
* Tiny example: dots at heights 1 and 3 above the same spot. The best single guess is 2, and the misses (−1 and +1) cancel out.

That shadow trick is the whole of linear regression.

## Intuition

When `Ax = b` has no solution (more equations than unknowns, noisy data), the best we can do is pick the point
`Ax̂` of the column space closest to `b`. "Closest" means the error `b − Ax̂` is **perpendicular** to the whole column
space. That single geometric fact gives linear regression.

## Formal statements

* Projection onto a line through `a`: `p = (a^T b / a^T a) a`, projection matrix `P = a a^T / a^T a`.
* Onto `C(A)` (full column rank): `P = A(A^T A)⁻¹A^T`, `x̂ = (A^T A)⁻¹A^T b`.
  Derivation: `A^T(b − Ax̂) = 0` (residual orthogonal to every column) gives the **normal equations** `A^T A x̂ = A^T b`.
* Projection matrices satisfy `P² = P` (idempotent) and `P^T = P`; `I − P` projects onto the orthogonal complement.
* **QR**: `A = QR` with orthonormal `Q` and upper-triangular `R` (Gram-Schmidt / Householder). Then `x̂` solves `Rx̂ = Q^T b`,
  avoiding `A^T A`, whose condition number is the **square** of `A`'s.
* **Statistics of the fit**: if `b = Ax + ε` with `ε ~ (0, σ²I)` independent of `A`, then `x̂ = x + (A^T A)⁻¹A^T ε` is unbiased with `Cov(x̂) = σ²(A^T A)⁻¹`
  (Gauss-Markov: the lowest variance of all linear unbiased estimators). `σ²` is estimated by `RSS/(n − p)` with `p` columns, because the residual
  lives in the `(n − p)`-dimensional orthogonal complement. Standard errors are the square roots of the diagonal; collinearity makes `(A^T A)⁻¹` and so the errors blow up.
* **Pseudo-inverse** `A⁺ = VΣ⁺U^T` (from the SVD) gives the least-squares solution of minimum norm, even when `A` is rank-deficient.

## Worked example by hand

Fit `y = w x` (no intercept) to points `(1, 2), (2, 3), (3, 7)`. `w = x·y / x·x = (2 + 6 + 21)/(1 + 4 + 9) = 29/14 ≈ 2.0714`.
Residual `r = y − wx`; check `x · r = 0`: `x·y − w x·x = 29 − 29 = 0` ✓.

```python run
import numpy as np
x = np.array([1.0, 2, 3]); y = np.array([2.0, 3, 7])
w = x @ y / (x @ x)
r = y - w * x
print("w:", round(float(w), 4), " x.r is zero:", bool(abs(x @ r) < 1e-9))
# with an intercept: A = [1, x]
A = np.column_stack([np.ones(3), x])
coef_normal = np.linalg.solve(A.T @ A, A.T @ y)
Q, R = np.linalg.qr(A)
coef_qr = np.linalg.solve(R, Q.T @ y)
coef_lstsq = np.linalg.lstsq(A, y, rcond=None)[0]
print("normal eq:", np.round(coef_normal, 4), " QR:", np.round(coef_qr, 4), " lstsq:", np.round(coef_lstsq, 4))
P = A @ np.linalg.inv(A.T @ A) @ A.T
print("P idempotent:", np.allclose(P @ P, P), " symmetric:", np.allclose(P, P.T))
print("residual orthogonal to columns:", np.allclose(A.T @ (y - P @ y), 0))
print("cond(A):", round(float(np.linalg.cond(A)), 3), " cond(A^T A):", round(float(np.linalg.cond(A.T @ A)), 3))
# sampling covariance of the coefficients: simulate many noisy datasets with the same design
rng = np.random.default_rng(0)
Xd = np.column_stack([np.ones(30), np.linspace(0, 1, 30)]); sig = 0.5
est = np.array([np.linalg.lstsq(Xd, Xd @ np.array([1.0, 2.0]) + sig * rng.normal(size=30), rcond=None)[0] for _ in range(4000)])
print("simulated Cov(w):", np.round(np.cov(est, rowvar=False), 4).tolist())
print("sigma^2 (X^T X)^-1:", np.round(sig ** 2 * np.linalg.inv(Xd.T @ Xd), 4).tolist())
# rank-deficient: pinv gives the minimum-norm solution
B = np.array([[1.0, 1], [1, 1]]); c = np.array([2.0, 2])
print("pinv solution:", np.round(np.linalg.pinv(B) @ c, 4))
```

## Gram-Schmidt in five lines

```python run
import numpy as np
def gram_schmidt(A):
    Q = np.zeros_like(A)
    for j in range(A.shape[1]):
        v = A[:, j] - Q[:, :j] @ (Q[:, :j].T @ A[:, j])   # remove components along earlier q's
        Q[:, j] = v / np.linalg.norm(v)
    return Q
A = np.array([[1.0, 1], [1, 0], [0, 1]])
Q = gram_schmidt(A)
print(np.round(Q, 4))
print("orthonormal:", np.allclose(Q.T @ Q, np.eye(2)))
```

Classical Gram-Schmidt loses orthogonality in floating point; libraries use Householder reflections (`np.linalg.qr`).

## Where it is used in ML/AI

* Linear regression is a projection of `y` onto the span of the features ([closed form in AI 1](/learn/ml-foundations/04-linear-regression/01-closed-form)).
* PCA projects data onto the top-k eigenvector subspace (module 04).
* Attention output is a weighted combination of value vectors, a soft version of projecting onto `span(V)`.
* Orthogonal initialisation and orthogonality regularisers use QR.

## Exercise: project onto a line

Project `b = [3, 1]` onto the line through `a = [1, 1]`. Print the projection (rounded list) and the residual's dot product with `a`.

```python exercise id=proj
import numpy as np
a = np.array([1.0, 1.0]); b = np.array([3.0, 1.0])
# TODO
print(0)
print(0)
```

```text expect id=proj
[2.0, 2.0]
0.0
```

```python solution id=proj
import numpy as np
a = np.array([1.0, 1.0]); b = np.array([3.0, 1.0])
p = (a @ b) / (a @ a) * a
print(np.round(p, 4).tolist())
print(float(a @ (b - p)))
```

By hand: `a·b = 4`, `a·a = 2`, `p = 2a = (2, 2)`, residual `(1, −1)` ⟂ `a`.

## Interview check

**Q: Derive the normal equations.**
> Minimise `‖b − Ax‖²`; the optimal residual is orthogonal to `C(A)`, so `A^T(b − Ax̂) = 0`, i.e. `A^T A x̂ = A^T b`. Same result from setting the gradient `−2A^T(b − Ax)` to zero.

**Q: Why prefer QR or SVD over the normal equations?**
> `cond(A^T A) = cond(A)²`, so forming `A^T A` squares the error amplification. QR works on `A` directly.

**Q: What are the properties of a projection matrix?**
> Idempotent (`P² = P`) and, for orthogonal projections, symmetric; eigenvalues are 0 or 1; trace equals the rank (the degrees of freedom of the fit).

**Q: What does the pseudo-inverse return for a rank-deficient system?**
> Among all least-squares minimisers, the one with the smallest `‖x‖_2`. Gradient descent from zero converges to the same solution in linear regression (implicit regularisation).

**Q: What is the hat matrix in regression?**
> `H = X(X^T X)⁻¹X^T`, which maps `y` to `ŷ`; its diagonal entries are leverages.
