---
title: Determinants, inverses and solving linear systems
description: The determinant as signed volume scaling, the 2x2 inverse formula, invertibility conditions, Gaussian elimination and LU, and why production code calls solve instead of inv.
minutes: 14
objectives:
  - Compute 2x2 and 3x3 determinants and interpret them as volume scaling
  - List equivalent conditions for invertibility
  - Solve Ax = b with LU / np.linalg.solve and explain why not to form the inverse
---

## Explain it like I'm 10

Draw a 1-by-1 square on the rubber sheet from the matrix lesson. After the matrix moves the sheet, the square
becomes some slanted shape. The **determinant** is the area of that new shape: 2 means areas doubled, 0.5 means halved.

* If the determinant is 0, the square got squashed flat into a line. Two different points may land on the same
  spot, so you cannot tell where they came from: the move cannot be undone.
* The **inverse** matrix is the "undo" button. It exists exactly when the determinant is not 0.
* Example: "double width, keep height" has determinant 2, and its undo is "halve width".

Solving a system of equations ("2 apples and 1 pear cost 5, 1 apple and 3 pears cost 10") is asking the undo button where we started.

## Intuition

A matrix maps the unit square (cube) to a parallelogram (parallelepiped). The **determinant** is the signed factor
by which it scales area (volume). `det = 0` means the map squashes space into a lower dimension: information is lost,
so it cannot be undone, so there is no inverse.

## Formal statements

* 2×2: `det [[a, b], [c, d]] = ad − bc`, and `A⁻¹ = (1/(ad − bc)) [[d, −b], [−c, a]]`.
* `det(AB) = det A · det B`, `det(A^T) = det A`, `det(A⁻¹) = 1/det A`, `det(cA) = c^n det A`,
  `det` = product of eigenvalues = product of the pivots of `U` in `A = LU` (up to sign from row swaps).
* For square `A`, all equivalent: `A` invertible ⇔ `det A ≠ 0` ⇔ full rank ⇔ `N(A) = {0}` ⇔ no zero eigenvalue ⇔ `Ax = b` has a unique solution for every `b`.
* `(AB)⁻¹ = B⁻¹A⁻¹`, `(A^T)⁻¹ = (A⁻¹)^T`.
* **Woodbury identity** (matrix inversion lemma): `(A + UCV)⁻¹ = A⁻¹ − A⁻¹U(C⁻¹ + VA⁻¹U)⁻¹VA⁻¹`, with `A: n×n`, `U: n×k`, `C: k×k`, `V: k×n`.
  If `A⁻¹` is cheap (diagonal) and `k ≪ n`, the inverse of the low-rank update costs only a `k×k` inverse. The rank-1 case `k = 1` is
  **Sherman-Morrison**: `(A + uv^T)⁻¹ = A⁻¹ − A⁻¹uv^TA⁻¹/(1 + v^TA⁻¹u)` (needs `1 + v^TA⁻¹u ≠ 0`). Uses: ridge with `d ≫ n`
  (`(X^TX + λI)⁻¹X^T = X^T(XX^T + λI)⁻¹`, an `n×n` solve), sparse/low-rank GPs, Kalman filters, online least squares (RLS), and the push-through identity behind the kernel trick.
* **Gaussian elimination** factors `PA = LU` in about `(2/3)n³` FLOPs; then each solve is two triangular solves (`O(n²)`).

## Worked example by hand

`A = [[4, 7], [2, 6]]`: `det = 24 − 14 = 10`. `A⁻¹ = (1/10)[[6, −7], [−2, 4]] = [[0.6, −0.7], [−0.2, 0.4]]`.
Solve `Ax = (1, 2)`: `x = A⁻¹ b = (0.6 − 1.4, −0.2 + 0.8) = (−0.8, 0.6)`. Check: `4(−0.8) + 7(0.6) = 1` ✓.

```python run
import numpy as np
A = np.array([[4.0, 7], [2, 6]])
b = np.array([1.0, 2])
print("det:", round(float(np.linalg.det(A)), 4))
print("inv:\n", np.round(np.linalg.inv(A), 4))
print("solve:", np.round(np.linalg.solve(A, b), 4))
# det as area scaling: the unit square's image
corners = np.array([[0, 0], [1, 0], [1, 1], [0, 1]]).T
img = A @ corners
x, y = img
area = 0.5 * abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))   # shoelace formula
print("image area:", round(float(area), 4))
# solve vs inv on an ill-conditioned system
n = 12
H = np.array([[1 / (i + j + 1) for j in range(n)] for i in range(n)])    # Hilbert matrix
x_true = np.ones(n)
bb = H @ x_true
err_solve = np.linalg.norm(np.linalg.solve(H, bb) - x_true)
err_inv = np.linalg.norm(np.linalg.inv(H) @ bb - x_true)
print("cond(H) is astronomically large:", bool(np.linalg.cond(H) > 1e15))
print("both errors are far above machine eps:", bool(min(err_solve, err_inv) > 1e-8))
```

## Production code

```python
import numpy as np, scipy.linalg as sla        # scipy is not available in this browser runtime
x = np.linalg.solve(A, b)                       # LU with partial pivoting (LAPACK gesv)
lu, piv = sla.lu_factor(A); x = sla.lu_solve((lu, piv), b)   # factor once, solve many right-hand sides
c = sla.cho_factor(S); x = sla.cho_solve(c, b)                # symmetric positive-definite: Cholesky, ~2x faster
```

`inv(A) @ b` costs more (`~2n³`) and is less accurate: it compounds rounding error through the explicit inverse.

## Where it is used in ML/AI

* Normal equations `(X^T X + λI) w = X^T y` in ridge regression: solve, or better use QR / Cholesky.
* Gaussian log-density needs `log det Σ` and `Σ⁻¹(x − μ)`: compute both from a Cholesky factor (`log det = 2 Σ log L_ii`).
* Normalising flows need `log |det J|` of each layer, so they use triangular Jacobians where it is the sum of log diagonals.

## Exercise: 2x2 inverse by formula

Implement the 2×2 inverse formula for `A = [[3, 1], [5, 2]]` (no `np.linalg`), print the determinant and the inverse as a list of lists.

```python exercise id=inv2
A = [[3.0, 1.0], [5.0, 2.0]]
# TODO
print(0)
print(0)
```

```text expect id=inv2
1.0
[[2.0, -1.0], [-5.0, 3.0]]
```

```python solution id=inv2
A = [[3.0, 1.0], [5.0, 2.0]]
(a, b), (c, d) = A
det = a * d - b * c
print(det)
print([[d / det, -b / det], [-c / det, a / det]])
```

By hand: `det = 6 − 5 = 1`, inverse `[[2, −1], [−5, 3]]`.

## Exercise: Sherman-Morrison by hand

Use Sherman-Morrison with `A = 2I` (3×3) and `u = v = (1, 1, 1)` to invert `M = 2I + 11^T` without `np.linalg`. Print the diagonal entry and the off-diagonal entry of `M⁻¹`, then `True` if `M @ M⁻¹` is the identity.

```python exercise id=sherman
import numpy as np
n = 3
# TODO: A^-1 = I/2, then M^-1 = A^-1 - A^-1 u v^T A^-1 / (1 + v^T A^-1 u)
print(0)
print(0)
print(0)
```

```text expect id=sherman
0.4
-0.1
True
```

```python solution id=sherman
import numpy as np
n = 3
Ainv = np.eye(n) / 2
u = np.ones(n)
Minv = Ainv - np.outer(Ainv @ u, u @ Ainv) / (1 + u @ Ainv @ u)
print(round(float(Minv[0, 0]), 4))
print(round(float(Minv[0, 1]), 4))
print(bool(np.allclose((2 * np.eye(n) + np.outer(u, u)) @ Minv, np.eye(n))))
```

By hand: `v^TA⁻¹u = 3/2`, so `M⁻¹ = I/2 − (1/4)11^T/(5/2) = 0.5I − 0.1·11^T`: diagonal `0.4`, off-diagonal `−0.1`. Check one entry of `M M⁻¹`: `3·0.4 + 1·(−0.1)·2 = 1` ✓.

## Interview check

**Q: What does a zero determinant mean geometrically?**
> The map collapses space onto a lower-dimensional subspace (volume 0), so different inputs share outputs and no inverse exists.

**Q: Why should you not compute `inv(A) @ b`?**
> It is about 3× more work than an LU solve and less accurate because the explicit inverse amplifies rounding error; factor once and solve.

**Q: How do you compute `log det` of a covariance matrix stably?**
> Cholesky `Σ = LL^T`, then `log det Σ = 2 Σ_i log L_ii`; `det` directly over- or underflows for large `n`.

**Q: Relation between determinant and eigenvalues?**
> `det A = Π λ_i` and `trace A = Σ λ_i`.

**Q: What is `(AB)⁻¹`?**
> `B⁻¹A⁻¹`: to undo "B then A" you undo A first.
