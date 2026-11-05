---
title: Eigenvalues and eigenvectors
description: Directions a matrix only stretches, the characteristic polynomial, diagonalisation, the spectral theorem for symmetric matrices, power iteration, and eigen-thinking in PageRank, RNN stability and PCA.
minutes: 16
objectives:
  - Find eigenvalues of a 2x2 matrix by hand from the characteristic polynomial
  - State the spectral theorem and use A = QΛQ^T
  - Implement power iteration and explain the role of the spectral radius
---

## Explain it like I'm 10

Stretch a balloon with a smiley drawn on it. Most lines in the drawing get tilted *and* stretched. But a few
special directions only get longer or shorter without turning. Those special directions are **eigenvectors**, and
"how much longer" is the **eigenvalue** (2 means doubled, 0.5 means halved, negative means flipped).

* Example: a machine that doubles everything sideways and leaves up-down alone. "Sideways" is an eigenvector with
  eigenvalue 2; "up" is one with eigenvalue 1.
* Do the machine again and again: sideways grows 2, 4, 8, 16... The biggest eigenvalue wins in the long run. That is
  why repeated multiplication can blow up (eigenvalue above 1) or fade away (below 1).

"Eigen" is German for "own": a matrix's own special directions.

## Intuition

Most vectors change direction when multiplied by `A`. **Eigenvectors** do not: `Av = λv`, they are only stretched by
the **eigenvalue** `λ`. In an eigenvector basis a matrix is just independent scalings, so powers become easy:
`A^k v = λ^k v`. Repeated multiplication therefore blows up along `|λ| > 1` and dies along `|λ| < 1`.

## Formal statements

* `Av = λv`, `v ≠ 0` ⇔ `(A − λI)v = 0` has a non-zero solution ⇔ `det(A − λI) = 0` (the **characteristic polynomial**).
* 2×2 shortcut: `λ² − (trace)λ + det = 0`.
* **Diagonalisation**: if `A` has `n` independent eigenvectors, `A = VΛV⁻¹` and `A^k = VΛ^kV⁻¹`.
* **Spectral theorem**: a real symmetric matrix has real eigenvalues and an orthonormal eigenbasis, `A = QΛQ^T`.
* **Spectral radius** `ρ(A) = max|λ_i|`. `A^k → 0` iff `ρ(A) < 1`.
* **Power iteration** `v ← Av/‖Av‖` converges to the dominant eigenvector at rate `|λ_2/λ_1|^k`.
* Rayleigh quotient `R(x) = x^T A x / x^T x` lies in `[λ_min, λ_max]` for symmetric `A`.

## Worked example by hand

`A = [[2, 1], [1, 2]]`. Trace 4, det 3: `λ² − 4λ + 3 = (λ − 1)(λ − 3)`, so `λ = 3, 1`.
For `λ = 3`: `(A − 3I)v = [[−1, 1], [1, −1]]v = 0` gives `v = (1, 1)/√2`. For `λ = 1`: `v = (1, −1)/√2`.
They are orthogonal, as the spectral theorem promises. Check: `A(1,1) = (3,3)` ✓.

```python run
import numpy as np
A = np.array([[2.0, 1], [1, 2]])
w, Q = np.linalg.eigh(A)          # eigh: symmetric, sorted ascending, orthonormal Q
print("eigenvalues:", np.round(w, 4))
print("Q^T Q = I:", np.allclose(Q.T @ Q, np.eye(2)))
print("A = Q diag(w) Q^T:", np.allclose(Q @ np.diag(w) @ Q.T, A))
print("trace = sum, det = product:", float(np.trace(A)), float(w.sum()), round(float(np.linalg.det(A)), 4), float(w.prod()))
# power iteration
v = np.array([1.0, 0.0])
for _ in range(30):
    v = A @ v
    v /= np.linalg.norm(v)
print("power iteration vector:", np.round(np.abs(v), 4), " Rayleigh:", round(float(v @ A @ v), 4))
# spectral radius decides whether repeated multiplication explodes (RNN intuition)
for scale in [0.9, 1.1]:
    W = scale * np.array([[0.0, 1], [1, 0]])
    h = np.array([1.0, 1.0])
    for _ in range(50):
        h = W @ h
    print("rho =", scale, " |h| after 50 steps:", round(float(np.linalg.norm(h)), 4))
```

## Production notes

* Use `np.linalg.eigh` for symmetric/Hermitian matrices (faster, real, sorted, orthonormal); `np.linalg.eig` for general ones (may be complex, not orthogonal).
* Non-symmetric matrices may be **defective** (not diagonalisable), e.g. `[[1, 1], [0, 1]]`.
* Large sparse problems use Lanczos/Arnoldi (`scipy.sparse.linalg.eigsh`) for the top-k eigenpairs only.

## Where it is used in ML/AI

* PCA: eigenvectors of the covariance matrix (module 04; also [PCA in AI 1](/learn/ml-foundations/09-unsupervised/02-pca)).
* PageRank: the stationary distribution is the eigenvector with eigenvalue 1 of the transition matrix (module 12).
* RNN exploding/vanishing gradients: products of Jacobians grow or shrink like `ρ^T`.
* Hessian eigenvalues describe curvature: the largest one limits the stable learning rate (`η < 2/λ_max`, module 10).
* Spectral normalisation divides a weight by its top singular value (power iteration each step) to control a GAN discriminator's Lipschitz constant.

## Exercise: eigenvalues from trace and determinant

For `A = [[4, 1], [2, 3]]`, solve `λ² − tr·λ + det = 0` with the quadratic formula (no `np.linalg`) and print the two eigenvalues, largest first.

```python exercise id=eig2
import math
A = [[4.0, 1.0], [2.0, 3.0]]
# TODO
print(0)
print(0)
```

```text expect id=eig2
5.0
2.0
```

```python solution id=eig2
import math
A = [[4.0, 1.0], [2.0, 3.0]]
tr = A[0][0] + A[1][1]
det = A[0][0] * A[1][1] - A[0][1] * A[1][0]
disc = math.sqrt(tr * tr - 4 * det)
print((tr + disc) / 2)
print((tr - disc) / 2)
```

By hand: trace 7, det 10, `λ² − 7λ + 10 = (λ−5)(λ−2)`.

## Exercise: power iteration

Run 50 steps of power iteration on `B` starting from `[1, 1, 1]` and print the Rayleigh quotient to 4 decimals (the dominant eigenvalue).

```python exercise id=power
import numpy as np
B = np.array([[3.0, 1, 0], [1, 3, 1], [0, 1, 3]])
v = np.ones(3)
# TODO
print(0)
```

```text expect id=power
4.4142
```

```python solution id=power
import numpy as np
B = np.array([[3.0, 1, 0], [1, 3, 1], [0, 1, 3]])
v = np.ones(3)
for _ in range(50):
    v = B @ v
    v /= np.linalg.norm(v)
print(f"{v @ B @ v:.4f}")
```

The exact answer is `3 + √2 ≈ 4.4142`.

## Interview check

**Q: What is an eigenvector, intuitively?**
> A direction that the linear map only scales (by `λ`), without rotating it.

**Q: What does the spectral theorem say and why is it useful?**
> Real symmetric matrices have real eigenvalues and orthonormal eigenvectors, `A = QΛQ^T`. Covariance matrices and Hessians are symmetric, so they decompose into independent axes of variance or curvature.

**Q: How does power iteration work and when is it slow?**
> Repeatedly multiply and normalise; components along smaller eigenvalues shrink by `|λ_i/λ_1|` per step, so it is slow when the top two eigenvalues are close.

**Q: Connect eigenvalues to exploding gradients in RNNs.**
> Backprop through time multiplies by the recurrent Jacobian `T` times; if its spectral radius is above 1 gradients explode, below 1 they vanish. LSTMs, gating, clipping and orthogonal init address this.

**Q: Can a real matrix have complex eigenvalues?**
> Yes, if it is not symmetric, e.g. a rotation `[[0, −1], [1, 0]]` has `λ = ±i`.
