---
title: The singular value decomposition
description: Every matrix is rotate-scale-rotate, how SVD relates to eigen-decomposition of A^T A, truncated SVD and the Eckart-Young theorem, matrix norms, and SVD in compression, LoRA and recommender systems.
minutes: 16
objectives:
  - State A = UΣV^T and interpret each factor geometrically
  - Derive singular values from the eigenvalues of A^T A
  - Build the best rank-k approximation and measure its error
---

## Explain it like I'm 10

Any matrix move, however messy, can be done in three simple steps: **turn**, **stretch along straight axes**,
**turn again**. That is the **singular value decomposition** (SVD). The stretch amounts are the **singular values**.

* Picture a photo stored as a grid of pixel brightness numbers. SVD writes it as a stack of simple "layers", from most
  important to least. Keep only the top 10 layers and you get a photo that looks almost the same but needs far less storage.
* Small example: a matrix that triples width and doubles height has singular values 3 and 2 (no turning needed).

Big singular values are the "main story"; tiny ones are mostly noise.

## Intuition

Any matrix, square or not, acts as: rotate (by `V^T`), stretch along the axes (by `Σ`), rotate again (by `U`). The
stretch factors are the **singular values** `σ_1 ≥ σ_2 ≥ … ≥ 0`. Keeping only the largest few gives the best
low-rank approximation: the essence of compression, denoising and latent factors.

## Formal statements

* `A ∈ ℝ^{m×n}`: `A = UΣV^T`, `U ∈ ℝ^{m×m}` and `V ∈ ℝ^{n×n}` orthogonal, `Σ` diagonal `m×n` with `σ_i ≥ 0`.
  Thin SVD keeps `r = rank(A)` columns: `A = Σ_{i=1}^r σ_i u_i v_i^T` (a sum of rank-1 outer products).
* `A^T A = VΣ²V^T` and `AA^T = UΣ²U^T`: singular values are square roots of the eigenvalues of `A^T A`.
* Norms: spectral `‖A‖_2 = σ_1`; Frobenius `‖A‖_F = √(Σ σ_i²)`; nuclear `Σ σ_i`. Condition number `σ_1/σ_n`.
* **Eckart-Young-Mirsky**: `A_k = Σ_{i≤k} σ_i u_i v_i^T` minimises `‖A − B‖` over all rank-`k` `B`, with
  `‖A − A_k‖_2 = σ_{k+1}` and `‖A − A_k‖_F = √(Σ_{i>k} σ_i²)`.
* Pseudo-inverse `A⁺ = VΣ⁺U^T`, where `Σ⁺` inverts the non-zero `σ_i`.

## Worked example by hand

`A = [[3, 0], [4, 5]]`. `A^T A = [[25, 20], [20, 25]]`, eigenvalues `45` and `5` (trace 50, det `625 − 400 = 225`).
So `σ = √45 ≈ 6.7082` and `√5 ≈ 2.2361`. Check: `σ_1 σ_2 = √225 = 15 = |det A|` ✓, and `‖A‖_F² = 9 + 16 + 25 = 50 = 45 + 5` ✓.

```python run
import numpy as np
A = np.array([[3.0, 0], [4, 5]])
U, s, Vt = np.linalg.svd(A)
print("singular values:", np.round(s, 4))
print("reconstruct:", np.allclose(U @ np.diag(s) @ Vt, A))
print("eig of A^T A:", np.round(np.linalg.eigvalsh(A.T @ A)[::-1], 4))
print("||A||_2 = s1:", round(float(np.linalg.norm(A, 2)), 4), " ||A||_F:", round(float(np.linalg.norm(A)), 4))
# low-rank approximation of a noisy rank-2 matrix
rng = np.random.default_rng(0)
L = rng.normal(size=(60, 2)) @ rng.normal(size=(2, 40))
M = L + 0.1 * rng.normal(size=(60, 40))
U, s, Vt = np.linalg.svd(M, full_matrices=False)
print("top 5 singular values:", np.round(s[:5], 2))
for k in [1, 2, 5]:
    Mk = U[:, :k] * s[:k] @ Vt[:k]
    print(f"rank {k}: rel error {np.linalg.norm(M - Mk) / np.linalg.norm(M):.4f}, "
          f"Eckart-Young predicts {np.sqrt((s[k:] ** 2).sum()) / np.linalg.norm(M):.4f}")
M2 = U[:, :2] * s[:2] @ Vt[:2]
print("rank-2 SVD is closer to the clean matrix than the noisy data:", bool(np.linalg.norm(M2 - L) < np.linalg.norm(M - L)))
```

Notice the gap after `σ_2`: the noise floor. Truncating there **denoises**.

## Where it is used in ML/AI

* PCA is the SVD of the centred data matrix (next lesson).
* LoRA and low-rank compression: replace `W` by its top-`r` factors `U_r Σ_r V_r^T`; storage `r(m+n)` instead of `mn`.
* Recommender systems: user × item ratings ≈ low rank (matrix factorisation, the Netflix prize).
* Latent semantic analysis: truncated SVD of a term-document matrix; an ancestor of word embeddings.
* Spectral norm `σ_1` is the Lipschitz constant of a linear layer; spectral normalisation divides by it.

## Exercise: compression ratio and error

For the matrix `M` built below, find the smallest rank `k` whose relative Frobenius error is below 5%. Print `k`, then the storage ratio `k(m+n+1)/(mn)` to 4 decimals.

```python exercise id=svd-k
import numpy as np
rng = np.random.default_rng(1)
M = rng.normal(size=(50, 4)) @ rng.normal(size=(4, 30)) + 0.05 * rng.normal(size=(50, 30))
# TODO
print(0)
print(0)
```

```text expect id=svd-k
4
0.2160
```

```python solution id=svd-k
import numpy as np
rng = np.random.default_rng(1)
M = rng.normal(size=(50, 4)) @ rng.normal(size=(4, 30)) + 0.05 * rng.normal(size=(50, 30))
s = np.linalg.svd(M, compute_uv=False)
total = (s ** 2).sum()
k = next(k for k in range(1, len(s) + 1) if np.sqrt((s[k:] ** 2).sum() / total) < 0.05)
m, n = M.shape
print(k)
print(f"{k * (m + n + 1) / (m * n):.4f}")
```

The signal has rank 4, so expect `k = 4` and storage about `4·81/1500 = 0.216`.

## Interview check

**Q: What is the difference between SVD and eigendecomposition?**
> Eigendecomposition needs a square (ideally symmetric) matrix and one basis; SVD exists for every matrix with two orthonormal bases and non-negative singular values. For symmetric PSD matrices they coincide.

**Q: State Eckart-Young.**
> The truncated SVD `A_k` is the best rank-`k` approximation in spectral and Frobenius norm; the errors are `σ_{k+1}` and `√(Σ_{i>k}σ_i²)`.

**Q: How are singular values related to `A^T A`?**
> `σ_i² = λ_i(A^T A)`; right singular vectors are its eigenvectors.

**Q: What is the condition number in terms of singular values and why does it matter?**
> `κ = σ_max/σ_min`; relative errors in `b` can be amplified by up to `κ` in the solution of `Ax = b`.

**Q: How would you compress a trained weight matrix?**
> Truncated SVD to rank `r` chosen from the singular-value spectrum (energy retained), factor into two thin layers, then fine-tune briefly to recover accuracy.
