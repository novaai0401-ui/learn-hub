---
title: Matrix calculus for backprop
description: Derivatives of scalars with respect to vectors and matrices, the shape rule, the identities for linear layers, quadratic forms, traces, log-det and softmax cross-entropy, derived with index notation and checked numerically.
minutes: 17
objectives:
  - Derive gradients of a linear layer with respect to W, b and X
  - Use the shape rule and index notation to avoid transpose mistakes
  - Know the trace and log-det identities used in Gaussian models
---

## Explain it like I'm 10

A matrix of knobs is just many knobs arranged in a grid. Asking "how does the mistake change if I turn each knob?"
gives one answer per knob, so the answer is a grid **the same shape as the knobs**. That one rule (the gradient has the
shape of the thing you are changing) catches most mistakes.

Tiny example: score = `w1 × 2 + w2 × 5` (knobs `w1, w2`, inputs 2 and 5). Turning `w1` up by 1 raises the score by 2;
`w2` raises it by 5. The gradient grid is `(2, 5)`: exactly the inputs. For a layer, "the gradient of the weights is the
input times the error coming back" is the grown-up version of this.

## Formal statements

Convention here (denominator / "gradient" layout): for scalar `L` and matrix `W`, `∂L/∂W` has the **same shape as `W`**,
with entries `∂L/∂W_ij`.

Derive by index notation, then rewrite as matrix products whose shapes match.

* Linear layer `Y = XW + b`, `X: (n, d)`, `W: (d, k)`, `Y: (n, k)`, upstream `G = ∂L/∂Y: (n, k)`:
  * `∂L/∂W = X^T G` `(d, k)`, `∂L/∂b = Σ_rows G` `(k,)`, `∂L/∂X = G W^T` `(n, d)`.
  * Index proof: `Y_ik = Σ_j X_ij W_jk`, so `∂L/∂W_jk = Σ_i G_ik X_ij = (X^T G)_jk`.
* `∂(a^T x)/∂x = a`, `∂(x^T A x)/∂x = (A + A^T)x`, `∂‖Ax − b‖²/∂x = 2A^T(Ax − b)`.
* Traces: `∂ tr(AX)/∂X = A^T`, `∂ tr(X^T A X)/∂X = (A + A^T)X`. Useful because `a^T b = tr(ab^T)` and trace is cyclic.
* `∂ log det X/∂X = X^{−T}` (for PD symmetric `X`: `X⁻¹`); `∂ X⁻¹ = −X⁻¹ (∂X) X⁻¹`.
* Softmax cross-entropy with one-hot `Y`, `P = softmax(Z)` row-wise, `L = −(1/n)Σ Y log P`: `∂L/∂Z = (P − Y)/n`.
* Elementwise `A = f(Z)`: `∂L/∂Z = ∂L/∂A ⊙ f'(Z)` (Hadamard product, never a matrix multiply).

Numerator layout (used in some textbooks) transposes everything; be explicit about which one you use in an interview.

## Worked example by hand

`X = [[1, 2]]` (one sample), `W = [[1], [0]]`, `b = 0`, target `t = 3`, `L = ½(y − t)²`. Forward `y = 1`, `G = y − t = −2`.
`∂L/∂W = X^T G = [[−2], [−4]]`, `∂L/∂X = G W^T = [[−2, 0]]`.

```python run
import numpy as np
rng = np.random.default_rng(0)
n, d, k = 4, 3, 2
X, W, b = rng.normal(size=(n, d)), rng.normal(size=(d, k)), rng.normal(size=k)
T = np.eye(k)[[0, 1, 1, 0]]
def forward(X, W, b):
    Z = X @ W + b
    Z = Z - Z.max(axis=1, keepdims=True)
    P = np.exp(Z) / np.exp(Z).sum(axis=1, keepdims=True)
    return -np.mean(np.sum(T * np.log(P), axis=1)), P
L, P = forward(X, W, b)
G = (P - T) / n                      # dL/dZ
dW, db, dX = X.T @ G, G.sum(axis=0), G @ W.T
def num(f, A, h=1e-6):
    out = np.zeros_like(A)
    for idx in np.ndindex(A.shape):
        Ap, Am = A.copy(), A.copy(); Ap[idx] += h; Am[idx] -= h
        out[idx] = (f(Ap) - f(Am)) / (2 * h)
    return out
print("dW ok:", np.allclose(dW, num(lambda A: forward(X, A, b)[0], W), atol=1e-7))
print("db ok:", np.allclose(db, num(lambda A: forward(X, W, A)[0], b), atol=1e-7))
print("dX ok:", np.allclose(dX, num(lambda A: forward(A, W, b)[0], X), atol=1e-7))
print("shapes:", dW.shape, db.shape, dX.shape)
S = np.array([[2.0, 0.5], [0.5, 1.0]])
f = lambda A: np.log(np.linalg.det(A))
print("d logdet / dS = inv(S):", np.allclose(num(f, S), np.linalg.inv(S).T, atol=1e-6))
```

## Where it is used in ML/AI

* Every backward pass of a dense, attention or embedding layer is these three formulas ([backward pass in LLM internals](/learn/llm-internals/06-train-tiny-gpt/02-backward-pass)).
* `log det` gradients appear in Gaussian MLE, GPs (module 12) and normalising flows.
* Embedding lookup backward is a scatter-add of `G` rows into the used token rows.

## Exercise: backward of y = relu(xW)

For `X`, `W` below, `L = sum(relu(X @ W))`. Compute `∂L/∂W` analytically (`G = 1`, masked by `Z > 0`) and print it rounded to 4 decimals as a list.

```python exercise id=relu-back
import numpy as np
X = np.array([[1.0, -2.0], [0.5, 1.0], [-1.0, 3.0]])
W = np.array([[0.2, -0.5], [0.4, 0.1]])
# TODO
print(0)
```

```text expect id=relu-back
[[-0.5, -1.0], [4.0, 3.0]]
```

```python solution id=relu-back
import numpy as np
X = np.array([[1.0, -2.0], [0.5, 1.0], [-1.0, 3.0]])
W = np.array([[0.2, -0.5], [0.4, 0.1]])
Z = X @ W
G = (Z > 0).astype(float)
print(np.round(X.T @ G, 4).tolist())
```

By hand: `Z = [[−0.6, −0.7], [0.5, −0.15], [1.0, 0.8]]`, mask `[[0,0],[1,0],[1,1]]`, `X^T G = [[−0.5, −1], [4, 3]]`.

## Interview check

**Q: Give the gradients of `Y = XW + b`.**
> `dW = X^T G`, `db = sum of G over the batch`, `dX = G W^T`, where `G = ∂L/∂Y`. Check by shapes.

**Q: What is the "shape rule"?**
> In gradient layout, `∂L/∂A` has the shape of `A`, so there is usually only one way to multiply the available factors to get that shape.

**Q: What is `∂ log det Σ/∂Σ`?**
> `Σ^{−T}` (`Σ⁻¹` for symmetric `Σ`).

**Q: Why is the softmax-cross-entropy gradient `P − Y`?**
> The log cancels the exponentials: `∂/∂z_j(−log s_y) = s_j − δ_{jy}`. Frameworks fuse the two ops for this reason and for stability.

**Q: How do you backprop through an elementwise nonlinearity?**
> Multiply the upstream gradient elementwise by `f'(Z)`; its Jacobian is diagonal, so no matrix product is needed.
