---
title: Linear algebra
description: matmul and the @ operator with batches, solve versus inv, lstsq for regression, eig and svd, norms, determinants and condition numbers.
minutes: 15
objectives:
  - Use @ with stacked matrices and know how it differs from *
  - Prefer solve and lstsq over inv
  - Use SVD for rank, low-rank approximation and conditioning
---

## Explain it like I'm 10

**Linear algebra** is the maths of tables of numbers (**matrices**) and lists of numbers (**vectors**). Matrix multiplication is like a shop till: rows are customers' shopping lists (how many apples, how many pears), the other matrix is prices, and the result is each customer's bill.

Tiny example: shopping `[[2, 1]]` (2 apples, 1 pear) times prices `[[3], [5]]` = `2*3 + 1*5 = 11`.

**Solving** `A x = b` is the reverse puzzle: "I know the bills and the shopping lists, what are the prices?"

Words used below: `@` = matrix multiply (not `*`, which multiplies item by item); **inverse** = the "undo" matrix; **least squares** = the best-fitting answer when there is no perfect one; **eigenvalues / SVD** = ways of splitting a matrix into its most important directions; **condition number** = how wobbly the puzzle is (small errors in, big errors out).

## `*` is element-wise, `@` is matrix multiply

`A @ B` calls `np.matmul`: for 2-D it is the matrix product; for N-D it treats the last two axes as
matrices and **broadcasts the leading batch axes**. `np.dot` has different, older rules for N-D (sum over
last axis of A and second-to-last of B) and is best kept for 1-D/2-D. NumPy hands these to BLAS
(OpenBLAS or MKL), which is multithreaded and cache-blocked.

```python run
import numpy as np

A = np.array([[1.0, 2.0], [3.0, 4.0]])
B = np.array([[0.0, 1.0], [1.0, 0.0]])
print(A * B)
print(A @ B)
batch = np.stack([A, 2 * A, 3 * A])          # (3, 2, 2)
v = np.array([1.0, 1.0])
print((batch @ v).shape, batch @ v)          # a 1-D operand is treated as a vector
print(np.linalg.det(A).round(6), np.trace(A))
```

## Solve, do not invert

To solve `Ax = b`, use `np.linalg.solve(A, b)` (LU factorisation): faster and more accurate than
`np.linalg.inv(A) @ b`. For overdetermined systems (more equations than unknowns, like regression) use
`np.linalg.lstsq`, which minimises `||Ax - b||` via SVD.

```python run
import numpy as np

A = np.array([[3.0, 1.0], [1.0, 2.0]])
b = np.array([9.0, 8.0])
x = np.linalg.solve(A, b)
print(x, np.allclose(A @ x, b))

# fit y = w0 + w1*t with least squares
t = np.array([0.0, 1.0, 2.0, 3.0])
y = np.array([1.0, 3.0, 5.0, 7.0])
X = np.column_stack([np.ones_like(t), t])
w, res, rank, sv = np.linalg.lstsq(X, y, rcond=None)
print(np.round(w, 6), rank)
```

## Eigen-decomposition and SVD

`np.linalg.eigh` is for symmetric/Hermitian matrices (real eigenvalues, sorted ascending, orthonormal
vectors); `eig` for general ones. `np.linalg.svd(X)` returns `U, S, Vt` with `X = U @ diag(S) @ Vt`.
SVD gives the rank (count of non-negligible singular values), the 2-norm (largest singular value), the
condition number (largest / smallest), PCA directions (rows of `Vt` after centering), and the best rank-k
approximation.

```python run
import numpy as np

S = np.array([[2.0, 1.0], [1.0, 2.0]])
vals, vecs = np.linalg.eigh(S)
print(np.round(vals, 6))
X = np.array([[1.0, 2.0], [2.0, 4.0], [3.0, 6.0]])     # rank 1
U, s, Vt = np.linalg.svd(X, full_matrices=False)
print(np.round(s, 6), np.linalg.matrix_rank(X))
print(round(float(np.linalg.norm(X)), 6), round(float(np.linalg.norm(X, 2)), 6))
print(round(float(np.linalg.cond(np.array([[1.0, 1.0], [1.0, 1.0001]]))), 0))
```

A condition number of about 40000 means you can lose about 4-5 significant digits solving with that
matrix. That is why you normalise features before regression.

## Exercise: fit a plane

Fit `z = a + b*x + c*y` to the points below with `lstsq`. Print `[a, b, c]` rounded to 4.

```python exercise id=plane
import numpy as np

x = np.array([0.0, 1.0, 0.0, 1.0, 2.0])
y = np.array([0.0, 0.0, 1.0, 1.0, 1.0])
z = np.array([1.0, 3.0, 4.0, 6.0, 8.0])
# TODO
```

```text expect id=plane
[1. 2. 3.]
```

```python solution id=plane
import numpy as np

x = np.array([0.0, 1.0, 0.0, 1.0, 2.0])
y = np.array([0.0, 0.0, 1.0, 1.0, 1.0])
z = np.array([1.0, 3.0, 4.0, 6.0, 8.0])
X = np.column_stack([np.ones_like(x), x, y])
w = np.linalg.lstsq(X, z, rcond=None)[0]
print(np.round(w, 4) + 0.0)
```

The data is exactly `z = 1 + 2x + 3y`, so the fit should recover `[1, 2, 3]`. (`+ 0.0` turns a possible
`-0.` into `0.`.)

## Exercise: rank-1 approximation

Compute the best rank-1 approximation of `M` via SVD and print it rounded to 2, followed by the relative
Frobenius error rounded to 4.

```python exercise id=rank1
import numpy as np

M = np.array([[3.0, 2.0, 2.0], [2.0, 3.0, -2.0]])
# TODO
```

```text expect id=rank1
[[2.5 2.5 0. ]
 [2.5 2.5 0. ]]
0.5145
```

```python solution id=rank1
import numpy as np

M = np.array([[3.0, 2.0, 2.0], [2.0, 3.0, -2.0]])
U, s, Vt = np.linalg.svd(M, full_matrices=False)
R = s[0] * np.outer(U[:, 0], Vt[0])
print(np.round(R, 2) + 0.0)
print(round(float(np.linalg.norm(M - R) / np.linalg.norm(M)), 4))
```

By hand: singular values of this classic matrix are 5 and 3, so the relative error is `3 / sqrt(34) = 0.5145`.

## Interview check

**Q: `*` vs `@` vs `np.dot`?**
> `*` is element-wise; `@`/`matmul` is matrix product with batch broadcasting over leading axes; `np.dot`
> is the older function whose N-D semantics differ.

**Q: Why not use `inv(A) @ b`?**
> More work and less numerically stable than `solve`, which uses an LU factorisation directly.

**Q: How do you do linear regression in NumPy?**
> `np.linalg.lstsq(X_with_bias_column, y, rcond=None)`. It uses SVD and handles rank deficiency; the normal
> equations `inv(X.T X) X.T y` square the condition number.

**Q: What does the condition number tell you?**
> Sensitivity of the solution to input perturbations: roughly log10(cond) digits of precision lost.

**Q: eig vs eigh?**
> `eigh` assumes symmetric/Hermitian input, is faster and returns real sorted eigenvalues with orthonormal
> eigenvectors. Use it for covariance matrices.
