---
title: Tensors, broadcasting and einsum
description: Tensors as n-dimensional arrays with named axes, reshape vs transpose and memory layout, broadcasting rules, and einsum as a universal notation for dot products, batched matmul, outer products and attention.
minutes: 15
objectives:
  - Predict shapes under broadcasting, reshape and transpose
  - Write any contraction (matmul, batched matmul, bilinear forms, attention) in einsum
  - Explain contiguity and why view operations can fail
---

## Explain it like I'm 10

A single number is like one chocolate. A list is a row of chocolates. A table is a whole tray. A stack of trays
in a box is a 3-D block. A **tensor** is just this idea with any number of directions: a box of trays of rows.

* An AI reading sentences keeps a box shaped (sentences, words, numbers-per-word).
* **Broadcasting**: if you want to add 1 to every chocolate in a tray, you do not need a whole tray of 1s; the computer
  stretches the single 1 to fit. It stretches only along sides of size 1, and complains if sizes clash.
* **einsum** is a labelling game: you name each side of each box with a letter, and say which letters you want to
  keep. Letters you drop get added up. `"i,i->"` means "multiply two rows item by item and add everything".

## Intuition

In deep learning a **tensor** is an n-dimensional array: a batch of sequences of embeddings is `(B, T, D)`; attention
scores are `(B, H, T, T)`. (Physicists' tensors are multilinear maps; ML mostly means "array with many axes".) The skill
is tracking which axis means what. `einsum` writes that down explicitly: label every axis with a letter, and
letters missing from the output are summed.

## Formal statements

* **Broadcasting** (numpy/PyTorch): align shapes from the right; two dims are compatible if equal or one of them is 1;
  size-1 dims stretch. `(B, T, D) + (D,)` works; `(B, T, D) + (T,)` does not unless reshaped to `(T, 1)`.
* **Einsum**: `einsum("ij,jk->ik", A, B)` is `Σ_j A_ij B_jk`. Repeated input letters are multiplied; letters absent from the output are summed.
  * dot `i,i->`; outer `i,j->ij`; trace `ii->`; transpose `ij->ji`; batched matmul `bij,bjk->bik`; bilinear `i,ij,j->`.
* `reshape` reinterprets the same memory in row-major (C) order; `transpose` permutes axes (strides change, data does not move).
  After a transpose the array is non-contiguous; PyTorch's `.view` then fails and you need `.reshape` or `.contiguous()`.

## Worked example by hand

Attention scores `S[b,h,i,j] = Σ_d Q[b,h,i,d] K[b,h,j,d] / √D`: einsum `"bhid,bhjd->bhij"`. With `B=2, H=4, T=5, D=8`,
`S` has shape `(2, 4, 5, 5)` and the contraction costs `2·4·5·5·8 = 1600` multiply-adds.

```python run
import numpy as np
rng = np.random.default_rng(0)
a, b = np.array([1.0, 2, 3]), np.array([4.0, 5, 6])
print("dot  :", np.einsum("i,i->", a, b))
print("outer:\n", np.einsum("i,j->ij", a, b))
M = np.arange(9.0).reshape(3, 3)
print("trace:", np.einsum("ii->", M), " bilinear a^T M b:", np.einsum("i,ij,j->", a, M, b), a @ M @ b)
B, H, T, D = 2, 4, 5, 8
Q, K = rng.normal(size=(B, H, T, D)), rng.normal(size=(B, H, T, D))
S = np.einsum("bhid,bhjd->bhij", Q, K) / np.sqrt(D)
print("scores shape:", S.shape, " matches matmul:", np.allclose(S, Q @ K.transpose(0, 1, 3, 2) / np.sqrt(D)))
# broadcasting
X = np.ones((B, T, D))
print("(B,T,D)+(D,):", (X + np.arange(D)).shape)
try:
    X + np.arange(T)
except ValueError:
    print("(B,T,D)+(T,) fails; fix with [:, None]:", (X + np.arange(T)[:, None]).shape)
# reshape vs transpose
Z = np.arange(6).reshape(2, 3)
print("reshape(3,2):", Z.reshape(3, 2).tolist(), " transpose:", Z.T.tolist())
print("transposed is C-contiguous:", Z.T.flags["C_CONTIGUOUS"])
# splitting heads: (B, T, H*Dh) -> (B, H, T, Dh)
x = rng.normal(size=(B, T, 32))
heads = x.reshape(B, T, 4, 8).transpose(0, 2, 1, 3)
print("heads shape:", heads.shape)
```

## Production code

```python
import torch
scores = torch.einsum("bhid,bhjd->bhij", q, k) / q.shape[-1] ** 0.5
out = torch.nn.functional.scaled_dot_product_attention(q, k, v, is_causal=True)   # fused kernel
# einops (a common library) makes reshapes self-documenting:
# from einops import rearrange; x = rearrange(x, "b t (h d) -> b h t d", h=n_heads)
```

## Where it is used in ML/AI

* Multi-head attention, mixture-of-experts dispatch, and bilinear layers are naturally einsums ([multi-head attention](/learn/llm-internals/04-attention/03-multi-head-attention)).
* Broadcasting bugs are the most common silent error in ML code: `(n,) - (n, 1)` gives an `(n, n)` matrix.
* Matrix calculus (module 06) is easiest to do in index (einsum) form.

## Exercise: batched bilinear scores

For `U` of shape `(B, n, d)`, `W` of shape `(d, d)` and `V` of shape `(B, m, d)`, compute `S[b, i, j] = U[b,i] · W · V[b,j]` with one einsum. Print `S.shape` and `S.sum()` rounded to 4 decimals.

```python exercise id=bilinear
import numpy as np
rng = np.random.default_rng(0)
U, W, V = rng.normal(size=(2, 3, 4)), rng.normal(size=(4, 4)), rng.normal(size=(2, 5, 4))
# TODO
print(0)
print(0)
```

```text expect id=bilinear
(2, 3, 5)
20.8863
```

```python solution id=bilinear
import numpy as np
rng = np.random.default_rng(0)
U, W, V = rng.normal(size=(2, 3, 4)), rng.normal(size=(4, 4)), rng.normal(size=(2, 5, 4))
S = np.einsum("bid,de,bje->bij", U, W, V)
print(S.shape)
print(round(float(S.sum()), 4))
```

## Exercise: the broadcasting trap

`y` has shape `(4,)` and `pred` has shape `(4, 1)`. Print the shape of `y - pred` (the bug), then the correct MSE to 4 decimals.

```python exercise id=bcast
import numpy as np
y = np.array([1.0, 2, 3, 4])
pred = np.array([[1.5], [2.0], [2.5], [4.5]])
# TODO
print(0)
print(0)
```

```text expect id=bcast
(4, 4)
0.1875
```

```python solution id=bcast
import numpy as np
y = np.array([1.0, 2, 3, 4])
pred = np.array([[1.5], [2.0], [2.5], [4.5]])
print((y - pred).shape)
print(f"{((y - pred.ravel()) ** 2).mean():.4f}")
```

By hand: errors `−0.5, 0, 0.5, −0.5`, squares sum `0.75`, MSE `0.1875`.

## Interview check

**Q: State numpy's broadcasting rule.**
> Compare shapes from the trailing dimension; each pair must be equal or contain a 1 (or be missing); size-1 dimensions are stretched virtually without copying.

**Q: What is the einsum for batched matrix multiply?**
> `"bij,bjk->bik"`.

**Q: Why does `.view()` fail after `.transpose()` in PyTorch?**
> Transpose only changes strides, leaving the tensor non-contiguous; `view` needs a compatible contiguous layout. Use `.reshape` (may copy) or `.contiguous().view`.

**Q: Write attention scores in einsum.**
> `einsum("bhid,bhjd->bhij", Q, K) / sqrt(d)` then softmax over `j`.

**Q: What common silent bug comes from broadcasting?**
> Subtracting a `(n,1)` column from an `(n,)` vector creates an `(n,n)` matrix, so the loss averages `n²` wrong terms without any error. Assert shapes.
