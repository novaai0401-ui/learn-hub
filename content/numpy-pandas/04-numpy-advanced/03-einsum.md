---
title: einsum
description: Einstein summation notation from first principles, translating common operations into einsum strings, batch operations, and optimize= for contraction order.
minutes: 13
objectives:
  - Read and write einsum subscripts
  - Express trace, transpose, matmul, batch matmul and outer products in einsum
  - Know when einsum is slower than @ and what optimize does
---

## Explain it like I'm 10

**einsum** ("Einstein summation") is a tiny language for saying how to multiply and add tables. You give every direction of every table a letter. A letter that appears on the inputs but **not** on the output gets added up.

Tiny example: `"i,i->"` on `[1, 2]` and `[3, 4]` means "multiply matching items and add them all": `1*3 + 2*4 = 11` (a dot product). `"i,j->ij"` means "make every pair": a times table.

Words used below: **subscripts** = the letters; **contraction** = adding up over a shared letter; **batch** = many small tables processed together.

## The notation

`np.einsum("ij,jk->ik", A, B)` says: label A's axes `i, j` and B's `j, k`. Every label on the inputs that is
**missing from the output** is summed over. Labels in the output keep their order. So this is
`C[i, k] = sum_j A[i, j] * B[j, k]`: a matrix product.

| Operation | einsum |
|---|---|
| transpose | `"ij->ji"` |
| sum of all | `"ij->"` |
| column sums | `"ij->j"` |
| trace | `"ii->"` |
| diagonal | `"ii->i"` |
| dot product | `"i,i->"` |
| outer product | `"i,j->ij"` |
| matmul | `"ij,jk->ik"` |
| batch matmul | `"bij,bjk->bik"` |
| row-wise dot of two matrices | `"ij,ij->i"` |
| bilinear form x^T A y | `"i,ij,j->"` |

```python run
import numpy as np

A = np.arange(6, dtype=np.float64).reshape(2, 3)
B = np.arange(12, dtype=np.float64).reshape(3, 4)
print(np.allclose(np.einsum("ij,jk->ik", A, B), A @ B))
print(np.einsum("ij->j", A), np.einsum("ij->", A))
S = np.arange(9, dtype=np.float64).reshape(3, 3)
print(np.einsum("ii->", S), np.einsum("ii->i", S))
X = np.arange(6, dtype=np.float64).reshape(3, 2)
print(np.einsum("ij,ij->i", X, X))           # squared norm of each row
Q = np.ones((5, 2, 3)); K = np.ones((5, 4, 3))
print(np.einsum("bqd,bkd->bqk", Q, K).shape)  # attention scores Q K^T per batch
```

## Contraction order and optimize

With three or more operands, the order of pairwise contractions changes cost enormously
(`(A @ B) @ v` vs `A @ (B @ v)`). `np.einsum(..., optimize=True)` (or `"greedy"`/`"optimal"`) searches for a
good order and can dispatch to BLAS. `np.einsum_path` shows the plan. Without `optimize`, einsum evaluates
in a single nested loop, which can be much slower than `@` for big matrices.

```python run
import numpy as np

A = np.ones((50, 50)); B = np.ones((50, 50)); v = np.ones(50)
path, info = np.einsum_path("ij,jk,k->i", A, B, v, optimize="optimal")
print(path)
print(float(np.einsum("ij,jk,k->i", A, B, v, optimize=True)[0]))
```

The path `['einsum_path', (1, 2), (0, 1)]` means: contract B with v first (a matrix-vector product), then A
with the result: two O(n^2) steps instead of an O(n^3) matmul.

## Exercise: pairwise squared distances

Compute squared Euclidean distances between rows of `P` and rows of `Q` using einsum for the norms and the
cross term: `|p|^2 + |q|^2 - 2 p.q`. Print the matrix.

```python exercise id=ein_dist
import numpy as np

P = np.array([[0.0, 0.0], [1.0, 1.0]])
Q = np.array([[1.0, 0.0], [2.0, 2.0], [0.0, 3.0]])
# TODO
```

```text expect id=ein_dist
[[1. 8. 9.]
 [1. 2. 5.]]
```

```python solution id=ein_dist
import numpy as np

P = np.array([[0.0, 0.0], [1.0, 1.0]])
Q = np.array([[1.0, 0.0], [2.0, 2.0], [0.0, 3.0]])
pp = np.einsum("ij,ij->i", P, P)
qq = np.einsum("ij,ij->i", Q, Q)
cross = np.einsum("id,jd->ij", P, Q)
print(pp[:, None] + qq[None, :] - 2 * cross)
```

By hand: (1,1) to (0,3) is 1 + 4 = 5; (0,0) to (2,2) is 8.

## Exercise: batch quadratic forms

For a batch of 3 vectors `x` (shape (3, 2)) and one matrix `A`, compute `x_b^T A x_b` for each b in a single
einsum. Print the result.

```python exercise id=quad
import numpy as np

A = np.array([[2.0, 0.0], [0.0, 3.0]])
x = np.array([[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]])
# TODO
```

```text expect id=quad
[2. 3. 5.]
```

```python solution id=quad
import numpy as np

A = np.array([[2.0, 0.0], [0.0, 3.0]])
x = np.array([[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]])
print(np.einsum("bi,ij,bj->b", x, A, x))
```

## Interview check

**Q: How do you read `"bij,bjk->bik"`?**
> For each batch b, multiply matrices: sum over j because it is absent from the output. It is batched matmul.

**Q: Which labels are summed?**
> Those that appear in the inputs but not after `->`. In implicit mode (no `->`), repeated labels are summed and the output takes the remaining labels in alphabetical order.

**Q: Is einsum always faster?**
> No. Without `optimize` it may run a naive loop that is slower than BLAS-backed `@`. Use `optimize=True` for
> multi-operand expressions.

**Q: What does einsum_path tell you?**
> The pairwise contraction order chosen and the estimated FLOP savings.

**Q: Write attention scores in einsum.**
> `np.einsum("bhqd,bhkd->bhqk", Q, K) / sqrt(d)`.
