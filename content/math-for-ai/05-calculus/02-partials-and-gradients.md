---
title: Partial derivatives and gradients
description: Partial derivatives, the gradient vector, directional derivatives, why the gradient is the direction of steepest ascent, level sets, and the gradient of linear and logistic regression losses.
minutes: 15
objectives:
  - Compute partial derivatives and assemble the gradient
  - Prove that the gradient is the steepest-ascent direction
  - Derive the gradient of MSE and logistic loss in vector form
---

## Explain it like I'm 10

Now the hill is a whole mountain, and you can walk east-west *or* north-south. A **partial derivative** is the
steepness if you only walk in one of those directions and keep the other fixed: "how steep going east?" and
"how steep going north?".

Put those two answers in a list, and you have the **gradient**: an arrow pointing straight uphill, the steepest way up.
Its length says how steep that is. To get down fast (to make an AI's mistakes smaller) walk the *opposite* way.

Tiny example: height = `x² + y²` (a bowl). At the spot `(1, 2)`: going east the steepness is `2 × 1 = 2`, going north
`2 × 2 = 4`. The gradient arrow is `(2, 4)`: mostly north, because that side is steeper.

## Formal statements

* Partial: `∂f/∂x_i = lim_{h→0} (f(x + h e_i) − f(x))/h` (all other inputs held fixed).
* **Gradient**: `∇f(x) = (∂f/∂x_1, …, ∂f/∂x_n)`, a vector the same shape as `x`.
* **Directional derivative** along unit `u`: `D_u f = ∇f · u = ‖∇f‖ cos θ`. Maximised at `u = ∇f/‖∇f‖` (steepest
  ascent), minimised at `−∇f`, zero along level sets. So the gradient is perpendicular to contour lines.
* At a local minimum of a smooth function, `∇f = 0` (a **critical point**; could also be a max or saddle).
* Useful vector gradients: `∇_x (a^T x) = a`; `∇_x (x^T A x) = (A + A^T)x` (= `2Ax` if symmetric); `∇_x ‖x‖² = 2x`.
* **MSE** `L(w) = (1/n)‖Xw − y‖²`: `∇L = (2/n) X^T(Xw − y)`.
* **Logistic loss** `L(w) = −(1/n) Σ [y log p + (1−y) log(1−p)]`, `p = σ(Xw)`: `∇L = (1/n) X^T(p − y)`. The
  sigmoid's derivative cancels neatly with the log, leaving "prediction minus label".

## Worked example by hand

`f(x, y) = x²y + 3y`. `∂f/∂x = 2xy`, `∂f/∂y = x² + 3`. At `(1, 2)`: `∇f = (4, 4)`. The directional derivative toward
`u = (1, 0)` is 4; toward `(1, 1)/√2` it is `8/√2 ≈ 5.657 = ‖∇f‖`: the steepest one.

```python run
import numpy as np
f = lambda v: v[0] ** 2 * v[1] + 3 * v[1]
grad = lambda v: np.array([2 * v[0] * v[1], v[0] ** 2 + 3])
p = np.array([1.0, 2.0])
def num_grad(f, x, h=1e-5):
    g = np.zeros_like(x)
    for i in range(len(x)):
        e = np.zeros_like(x); e[i] = h
        g[i] = (f(x + e) - f(x - e)) / (2 * h)
    return g
print("analytic:", grad(p), " numeric:", np.round(num_grad(f, p), 6))
angles = np.linspace(0, 2 * np.pi, 360, endpoint=False)
dirs = np.stack([np.cos(angles), np.sin(angles)], axis=1)
best = dirs[np.argmax(dirs @ grad(p))]
print("steepest direction found by search:", np.round(best, 3), " grad/|grad|:", np.round(grad(p) / np.linalg.norm(grad(p)), 3))
# logistic regression gradient check
rng = np.random.default_rng(0)
X, y = rng.normal(size=(20, 3)), (rng.random(20) > 0.5).astype(float)
w = rng.normal(size=3)
sig = lambda z: 1 / (1 + np.exp(-z))
loss = lambda w: -np.mean(y * np.log(sig(X @ w)) + (1 - y) * np.log(1 - sig(X @ w)))
g_formula = X.T @ (sig(X @ w) - y) / len(y)
print("logistic grad matches numeric:", np.allclose(g_formula, num_grad(loss, w), atol=1e-7))
```

## Where it is used in ML/AI

* Every optimizer step is `w ← w − η ∇L(w)` (module 10).
* `p − y` gradients appear for every "canonical link" model: logistic regression, softmax cross-entropy, Poisson regression.
* Saliency maps in interpretability are `∇_x` of the output with respect to the input pixels or tokens.

## Exercise: gradient of MSE

Implement `∇L = (2/n) X^T (Xw − y)` for the data below and print it rounded to 4 decimals as a list.

```python exercise id=mse-grad
import numpy as np
X = np.array([[1.0, 2], [1, 3], [1, 5]])
y = np.array([3.0, 4, 8])
w = np.array([0.5, 1.0])
# TODO
print(0)
```

```text expect id=mse-grad
[-2.3333, -10.0]
```

```python solution id=mse-grad
import numpy as np
X = np.array([[1.0, 2], [1, 3], [1, 5]])
y = np.array([3.0, 4, 8])
w = np.array([0.5, 1.0])
g = 2 / len(y) * X.T @ (X @ w - y)
print(np.round(g, 4).tolist())
```

By hand: `Xw = (2.5, 3.5, 5.5)`, error `(−0.5, −0.5, −2.5)`, `X^T e = (−3.5, −15)`, times `2/3`: `(−2.3333, −10)`.

## Interview check

**Q: Why does the gradient point in the direction of steepest ascent?**
> The directional derivative is `∇f · u = ‖∇f‖cos θ`, maximised when `u` is parallel to `∇f`.

**Q: What is the gradient of `x^T A x`?**
> `(A + A^T)x`, which is `2Ax` for symmetric `A`.

**Q: Derive the gradient of logistic loss.**
> With `p = σ(z)`, `∂ℓ/∂z = p − y` because `σ' = σ(1−σ)` cancels the `1/p` and `1/(1−p)` terms; chain through `z = Xw` to get `X^T(p − y)/n`.

**Q: Is `∇f = 0` sufficient for a minimum?**
> No; it is a critical point, which could be a maximum or saddle. Check the Hessian (next lesson), or rely on convexity.

**Q: How is the gradient related to contour lines?**
> It is perpendicular to them, since moving along a level set does not change `f`.
