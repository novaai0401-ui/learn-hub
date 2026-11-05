---
title: Span, basis, linear independence and rank
description: Span and subspaces, linear independence, basis and dimension, column space and null space, rank, rank-nullity, and what rank deficiency means for regression and low-rank models.
minutes: 15
objectives:
  - Test linear independence and compute rank numerically
  - State rank-nullity and use it to reason about solutions of Ax = b
  - Connect rank to collinearity, low-rank adapters and embeddings
---

## Explain it like I'm 10

Imagine you have LEGO pieces of a few shapes. Everything you can build from them is their **span**.

* If one piece can be made by sticking two others together, it is **redundant**: it adds nothing new. Pieces with no
  redundancy are **independent**.
* With "one step east" and "one step north" you can reach any spot on a flat map: these two make a **basis** of the map,
  and the map has **dimension** 2. Adding "one step north-east" adds nothing new.
* The **rank** of a matrix counts how many truly different directions it has. A spreadsheet with a "price in dollars"
  column and a "price in cents" column looks like 2 columns but has rank 1: one is just 100 times the other.

Low rank means "this big table is secretly simple", which is great for compressing it.

## Intuition

The **span** of some vectors is everything you can build from them with weighted sums. Vectors are **independent**
if none is redundant (none lies in the span of the others). **Rank** is how many independent directions a matrix
really has: a 1000×1000 matrix may secretly be a rank-3 object.

## Formal statements

* Span: `span(v_1..v_k) = {Σ c_i v_i}`. A **subspace** is closed under addition and scaling and contains 0.
* Independent: `Σ c_i v_i = 0` only for all `c_i = 0`.
* Basis: an independent spanning set; every basis of a subspace has the same size, its **dimension**.
* For `A ∈ ℝ^{m×n}`: column space `C(A) = {Ax}`, null space `N(A) = {x : Ax = 0}`.
  `rank(A) = dim C(A) = dim of row space ≤ min(m, n)`.
* **Rank-nullity**: `rank(A) + dim N(A) = n`.
* `Ax = b` has a solution iff `b ∈ C(A)`; it is unique iff `N(A) = {0}` (full column rank).
* `rank(AB) ≤ min(rank A, rank B)`; `rank(A^T A) = rank(A)`; a sum of `r` outer products has rank `≤ r`.

## Worked example by hand

`A = [[1, 2, 3], [2, 4, 6], [1, 0, 1]]`. Row 2 is 2 × row 1, so at most rank 2; rows 1 and 3 are not multiples, so
rank 2. Null space: `x_1 + 2x_2 + 3x_3 = 0` and `x_1 + x_3 = 0` give `x_1 = −x_3`, `x_2 = −x_3`, so `N(A) = span(1, 1, −1)`.
Check: `1 + 2 − 3 = 0` ✓, `1 + 0 − 1 = 0` ✓. Rank-nullity: `2 + 1 = 3`.

```python run
import numpy as np
A = np.array([[1.0, 2, 3], [2, 4, 6], [1, 0, 1]])
print("rank:", np.linalg.matrix_rank(A))
n = np.array([1.0, 1, -1])
print("A @ null vector:", A @ n)
# rank of a sum of outer products
rng = np.random.default_rng(0)
U, V = rng.normal(size=(100, 3)), rng.normal(size=(3, 80))
W = U @ V                                  # 100x80 but only rank 3
print("shape:", W.shape, " rank:", np.linalg.matrix_rank(W))
print("params full vs factored:", 100 * 80, 100 * 3 + 3 * 80)
# collinear features make X^T X singular
x1 = rng.normal(size=20)
X = np.column_stack([np.ones(20), x1, 2 * x1 + 1])      # third column = 2*x1 + 1*ones
print("rank X:", np.linalg.matrix_rank(X), " rank X^T X:", np.linalg.matrix_rank(X.T @ X))
```

## Numerical rank

In floating point, exact zero almost never happens. `matrix_rank` counts singular values above a tolerance
(`σ_max · max(m, n) · eps`). Real data matrices are "approximately low rank": their singular values decay fast (module 04).

## Where it is used in ML/AI

* **Collinearity**: if features are linear combinations of each other, `X^T X` is singular and the normal equations
  have infinitely many solutions; ridge regression fixes it ([closed-form regression](/learn/ml-foundations/04-linear-regression/01-closed-form)).
* **LoRA**: fine-tune `W + BA` with `B: d×r`, `A: r×k`, so the update has rank `≤ r` and `r(d+k)` parameters instead of `dk`.
* **Attention rank bottleneck**: `QK^T` over `n` tokens has rank `≤ d_head`.
* Dummy-variable trap: one-hot encoding all categories plus an intercept is rank-deficient.

## Exercise: rank and null space dimension

For `M` below, print the rank, then the dimension of its null space (use rank-nullity).

```python exercise id=rank
import numpy as np
M = np.array([[1.0, 0, 1, 2],
              [0, 1, 1, 1],
              [1, 1, 2, 3]])
# TODO
print(0)
print(0)
```

```text expect id=rank
2
2
```

```python solution id=rank
import numpy as np
M = np.array([[1.0, 0, 1, 2],
              [0, 1, 1, 1],
              [1, 1, 2, 3]])
r = np.linalg.matrix_rank(M)
print(r)
print(M.shape[1] - r)
```

By hand: row 3 = row 1 + row 2, so rank 2, and nullity `4 − 2 = 2`.

## Interview check

**Q: What is the rank of a matrix?**
> The number of linearly independent columns (equivalently rows): the dimension of the column space.

**Q: What happens to linear regression when features are perfectly collinear?**
> `X^T X` is singular, so `(X^T X)^{-1}` does not exist and the coefficients are not identifiable; use ridge, drop a feature, or the pseudo-inverse (minimum-norm solution).

**Q: State rank-nullity.**
> For `A` with `n` columns, `rank(A) + dim N(A) = n`.

**Q: Why does LoRA work with a tiny rank?**
> Fine-tuning updates empirically have low intrinsic rank, so `ΔW = BA` with `r` of 8–64 captures most of the change at a fraction of the parameters and optimizer state.

**Q: How do you compute rank robustly in floating point?**
> From the SVD: count singular values above a relative tolerance; Gaussian elimination is sensitive to rounding.
