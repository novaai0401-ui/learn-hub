---
title: Matrices as linear maps and matrix multiplication
description: A matrix is a function, its columns are where the basis vectors land, multiplication is composition, and the four views of AB (dot products, column combos, row combos, sum of outer products) plus cost in FLOPs.
minutes: 15
objectives:
  - Read a matrix as the images of the basis vectors
  - Compute AB four equivalent ways and know when each view helps
  - Count the FLOPs of a matrix multiply and of a transformer layer
---

## Explain it like I'm 10

A **matrix** is a grid of numbers, but the useful way to think of it is as a *machine that moves arrows*.
Picture a rubber sheet with a grid drawn on it. A matrix stretches, squashes, flips or turns the whole sheet, keeping the
grid lines straight and evenly spaced.

* Each column of the matrix says where one of the two starting arrows ("one step right", "one step up") ends up.
  Once you know where those two go, you know where every arrow goes.
* **Multiplying two matrices** means "do one move, then the other". Like "turn, then stretch" is not the same as
  "stretch, then turn", the order matters.
* A tiny example: the matrix that doubles every arrow turns `(1, 2)` into `(2, 4)`.

Neural networks are mostly giant matrices moving long arrows (lists of numbers) around.

## Intuition

`A ∈ ℝ^{m×n}` is a function `ℝ^n → ℝ^m`: `x ↦ Ax`. Column `j` of `A` is where the basis vector `e_j` lands, and `Ax` is
the combination `Σ x_j · (column j)`. Multiplying `AB` means "do `B` first, then `A`", which is why the inner
dimensions must agree.

## Formal statements

* `(AB)_ij = Σ_k A_ik B_kj`, with `A: m×k`, `B: k×n`, `AB: m×n`.
* Four views of `C = AB`:
  1. **Entries**: `C_ij` = row `i` of `A` dot column `j` of `B`.
  2. **Columns**: column `j` of `C` = `A` times column `j` of `B` (a combination of `A`'s columns).
  3. **Rows**: row `i` of `C` = row `i` of `A` times `B`.
  4. **Outer products**: `C = Σ_k (column k of A)(row k of B)`, a sum of `k` rank-1 matrices. This is the view behind low-rank adapters (LoRA) and SVD.
* Laws: associative `(AB)C = A(BC)`, distributive, **not** commutative. `(AB)^T = B^T A^T`. `I` is the identity.
* Cost: `m·k·n` multiply-adds, i.e. about `2mkn` FLOPs.
* Special matrices: diagonal (scales axes), rotation (orthogonal, `Q^T Q = I`, keeps lengths), symmetric (`A = A^T`), triangular, permutation.

## Worked example by hand

`A = [[1, 2], [3, 4]]`, `B = [[0, 1], [1, 0]]` (a swap). `AB` swaps the columns of `A`: `[[2, 1], [4, 3]]`.
`BA` swaps its rows: `[[3, 4], [1, 2]]`. Different, so not commutative. A 2-D rotation by 90° is
`R = [[0, −1], [1, 0]]`: `e_1 = (1,0)` lands on `(0,1)` (column 1).

```python run
import numpy as np
A = np.array([[1.0, 2], [3, 4]])
B = np.array([[0.0, 1], [1, 0]])
print("AB =\n", A @ B)
print("BA =\n", B @ A)
outer_sum = sum(np.outer(A[:, k], B[k, :]) for k in range(2))
print("sum of outer products equals AB:", np.allclose(outer_sum, A @ B))
R = np.array([[0.0, -1], [1, 0]])
v = np.array([3.0, 4.0])
print("R v =", R @ v, " length kept:", float(np.linalg.norm(R @ v)))
print("R^T R = I:", np.allclose(R.T @ R, np.eye(2)))
# associativity changes cost, not the answer: (x^T A) B vs x^T (A B) with big matrices
m = 300
X, Y, z = np.ones((m, m)), np.ones((m, m)), np.ones(m)
print("flops (XY)z:", 2 * m**3 + 2 * m**2, " flops X(Yz):", 2 * m**2 + 2 * m**2)
print("same result:", np.allclose((X @ Y) @ z, X @ (Y @ z)))
```

## Production view

```python
# PyTorch: a Linear layer stores W with shape (out, in) and computes x @ W.T + b
# y = torch.nn.functional.linear(x, W, b)
# Batched matmul: (batch, m, k) @ (batch, k, n) -> (batch, m, n)
```

A transformer forward pass costs roughly `2 × parameters` FLOPs per token because every weight takes part in one
multiply-add per token (see [decoder-only forward and params](/learn/llm-internals/05-transformer-block/03-decoder-only-forward-and-params)).

## Where it is used in ML/AI

* Every dense layer is `XW + b`; a batch is just more rows.
* LoRA writes a weight update as `ΔW = BA` with small inner dimension `r`: a sum of `r` outer products.
* Matrix-chain order matters for memory and speed (reverse-mode autodiff is a choice of multiplication order, module 06).

## Exercise: compose two maps

Scale by 2 along x (`S = diag(2, 1)`), then rotate by 90° (`R` above). Print the single matrix `M` for "scale then rotate" (as a list of lists of ints) and `M @ [1, 1]`.

```python exercise id=compose
import numpy as np
S = np.diag([2.0, 1.0])
R = np.array([[0.0, -1], [1, 0]])
# TODO: M = ?
print(0)
print(0)
```

```text expect id=compose
[[0, -1], [2, 0]]
[-1, 2]
```

```python solution id=compose
import numpy as np
S = np.diag([2.0, 1.0])
R = np.array([[0.0, -1], [1, 0]])
M = R @ S          # S applied first, so it sits on the right
print(M.astype(int).tolist())
print((M @ np.array([1.0, 1.0])).astype(int).tolist())
```

By hand: `S(1,1) = (2,1)`, then `R(2,1) = (−1, 2)`.

## Exercise: FLOPs

Print the FLOPs (`2mkn`) of multiplying a `(4096, 4096)` matrix by a `(4096, 8)` matrix, in GFLOPs to 4 decimals.

```python exercise id=flops
m, k, n = 4096, 4096, 8
# TODO
print(0)
```

```text expect id=flops
0.2684
```

```python solution id=flops
m, k, n = 4096, 4096, 8
print(f"{2 * m * k * n / 1e9:.4f}")
```

## Interview check

**Q: What do the columns of a matrix mean?**
> Column `j` is the image of basis vector `e_j`; `Ax` is the weighted sum of columns with weights `x_j`.

**Q: Why is `(AB)^T = B^T A^T`?**
> `((AB)^T)_ij = (AB)_ji = Σ_k A_jk B_ki = Σ_k (B^T)_ik (A^T)_kj`. Order reverses because transposing reverses the direction of composition.

**Q: Is matrix multiplication commutative? Associative?**
> Not commutative in general; always associative, but the parenthesisation can change cost by orders of magnitude.

**Q: What does an orthogonal matrix do geometrically?**
> Rotations and reflections: it preserves lengths and angles (`‖Qx‖ = ‖x‖`) and its inverse is its transpose.

**Q: How many FLOPs is a forward pass of a dense layer `(B, d_in) → (B, d_out)`?**
> About `2·B·d_in·d_out`; the backward pass costs about twice that (gradients for inputs and weights), so training is about `6 × params × tokens`.
