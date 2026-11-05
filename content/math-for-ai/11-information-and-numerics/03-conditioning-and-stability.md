---
title: Conditioning and numerical stability
description: Condition numbers of problems and matrices, forward and backward error, stable vs unstable algorithms, how ill-conditioning hurts regression and training, and the remedies (scaling, regularisation, QR/SVD, normalisation layers, preconditioning).
minutes: 14
objectives:
  - Define the condition number and use it to bound error amplification
  - Distinguish an ill-conditioned problem from an unstable algorithm
  - Apply the standard remedies in ML pipelines
---

## Explain it like I'm 10

Some questions are "wobbly": a tiny change in what you are told makes a huge change in the answer. Imagine finding where two
almost-parallel roads cross. Nudge one road a hair and the crossing point slides miles away. That question is
**ill-conditioned**. Two roads crossing at a right angle are **well-conditioned**: nudge one and the crossing barely moves.

The **condition number** measures that wobbliness: 1 is perfectly steady, a million means tiny errors can grow a million times.
Separately, a *method* can be clumsy (unstable) even when the question is steady, like using a broken ruler.

## Formal statements

* For a problem `x ↦ f(x)`, relative condition number `κ = |x f'(x)/f(x)|`: relative output error ≈ `κ ×` relative input error.
* For `Ax = b`: `κ(A) = ‖A‖‖A⁻¹‖ = σ_max/σ_min` (2-norm). `‖δx‖/‖x‖ ≤ κ(A) ‖δb‖/‖b‖`. Rule of thumb: you lose about `log10 κ` digits.
* An algorithm is **backward stable** if its output is the exact answer for slightly perturbed input (`‖δ‖/‖x‖ = O(eps)`). Then forward error `≈ κ · eps`.
  LU with partial pivoting, QR (Householder) and SVD are backward stable; normal equations are not "stable for least squares" because `κ(A^T A) = κ(A)²`.
* For optimization, `κ = λ_max/λ_min` of the Hessian sets GD's iteration count (`O(κ log(1/ε))`).
* Remedies: standardise features; ridge (`κ` of `X^T X + λI` is `(σ_max² + λ)/(σ_min² + λ)`); QR/SVD solvers; preconditioning; normalisation layers (BatchNorm/LayerNorm improve the Hessian's conditioning); adaptive optimizers (diagonal preconditioning); orthogonal init.

## Worked example by hand

`A = [[1, 1], [1, 1.0001]]`: `det = 0.0001`, `κ ≈ 4 × 10^4`. `b = (2, 2.0001)` gives `x = (1, 1)`. Perturb `b_2` by `0.0001` to `2.0002`: `x = (0, 2)`.
A `0.005%` change in `b` moved `x` by 100%.

```python run
import numpy as np
A = np.array([[1.0, 1], [1, 1.0001]])
print("cond(A):", round(float(np.linalg.cond(A)), 1))
print("x:", np.round(np.linalg.solve(A, [2, 2.0001]), 4), " perturbed x:", np.round(np.linalg.solve(A, [2, 2.0002]), 4))
# feature scaling and conditioning of X^T X
rng = np.random.default_rng(0)
X = np.column_stack([np.ones(100), rng.normal(50_000, 10_000, 100), rng.normal(0.5, 0.1, 100)])
Xs = np.column_stack([np.ones(100), (X[:, 1:] - X[:, 1:].mean(0)) / X[:, 1:].std(0)])
print(f"cond(X^T X) raw: {np.linalg.cond(X.T @ X):.2e}   standardised: {np.linalg.cond(Xs.T @ Xs):.2f}")
for lam in [0.0, 1.0, 100.0]:
    print(f"ridge lambda={lam:>5}: cond {np.linalg.cond(Xs.T @ Xs + lam * np.eye(3)):.3f}")
# GD iterations needed grow with the condition number
def gd_iters(kappa, tol=1e-6):
    H = np.diag([1.0, kappa]); w = np.array([1.0, 1.0]); eta = 2 / (1 + kappa)
    for t in range(1, 200_000):
        w = w - eta * H @ w
        if np.linalg.norm(w) < tol: return t
for k in [10, 100, 1000]:
    print(f"kappa={k:>5}: GD iterations to 1e-6: {gd_iters(k)}")
# relative condition number of f(x) = x - 1 near x = 1 (cancellation)
x = 1.000001
print("kappa of x-1 at x=1.000001:", round(abs(x * 1 / (x - 1)), 1))
```

## Where it is used in ML/AI

* Unscaled features make GD crawl and closed-form solutions inaccurate ([leakage and normalisation](/learn/ml-foundations/03-data/02-leakage-and-normalization)).
* Normalisation layers and residual connections keep deep-net Jacobians well conditioned ([residuals and normalisation](/learn/llm-internals/05-transformer-block/01-residuals-and-normalisation)).
* Gaussian process and kernel matrices are notoriously ill-conditioned: jitter `+ εI` (module 12).
* Attention logits growing large make softmax ill-conditioned (saturated), motivating `1/√d`, QK-norm and logit soft-capping.

## Exercise: digits lost

For the Hilbert matrix of size 8 (`H_ij = 1/(i + j + 1)`, zero-based), print `log10(cond(H))` rounded to 1 decimal and the expected number of correct digits left in float64 (`16 − that`, rounded down).

```python exercise id=digits
import numpy as np
import math
n = 8
# TODO
print(0)
print(0)
```

```text expect id=digits
10.2
5
```

```python solution id=digits
import numpy as np
import math
n = 8
H = np.array([[1 / (i + j + 1) for j in range(n)] for i in range(n)])
c = math.log10(np.linalg.cond(H))
print(round(c, 1))
print(math.floor(16 - c))
```

## Interview check

**Q: What is a condition number?**
> The worst-case factor by which relative input errors are amplified in the output; for a matrix, `σ_max/σ_min`.

**Q: Ill-conditioned problem vs unstable algorithm?**
> Conditioning is a property of the problem (no algorithm can beat it); stability is a property of the algorithm (an unstable one adds error beyond what conditioning implies). A stable algorithm on a well-conditioned problem is accurate.

**Q: Why standardise features before gradient descent?**
> Different scales make the loss Hessian's eigenvalues differ by orders of magnitude; a large `κ` forces a small learning rate and many iterations.

**Q: How does ridge regression help numerically?**
> Adding `λI` lifts the smallest eigenvalue of `X^T X`, bounding `κ` by `(σ_max² + λ)/λ`.

**Q: How many digits do you lose solving a system with `κ = 10^10`?**
> About 10 of float64's ~16, leaving ~6 correct digits even with a backward-stable solver.
