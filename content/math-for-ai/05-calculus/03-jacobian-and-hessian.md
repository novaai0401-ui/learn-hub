---
title: Jacobians and Hessians
description: The Jacobian of a vector function, the softmax Jacobian, the Hessian as curvature, the second-derivative test, Hessian-vector products, and why nobody forms the Hessian of a large network.
minutes: 15
objectives:
  - Build the Jacobian of a vector-valued function, including softmax
  - Use the Hessian to classify critical points
  - Compute a Hessian-vector product without forming the Hessian
---

## Explain it like I'm 10

So far one number came out of the machine. Now imagine a machine with several dials going in and several lights
coming out. The **Jacobian** is a table answering "if I nudge dial `j` a tiny bit, how much does light `i` change?",
one row per light, one column per dial.

The **Hessian** is about bending. On a hill, the slope tells you which way is up; the Hessian tells you whether the ground
is curving like a bowl (slope keeps increasing), like a dome (slope decreasing), or like a saddle (bowl one way, dome the other).

Tiny example: a machine that turns `(x, y)` into `(2x, x + y)`. Nudge `x`: first light moves by 2, second by 1. Nudge `y`:
first light by 0, second by 1. The Jacobian table is `[[2, 0], [1, 1]]`.

## Formal statements

* For `f: ℝ^n → ℝ^m`, the **Jacobian** `J ∈ ℝ^{m×n}`, `J_ij = ∂f_i/∂x_j`, and `f(x + h) ≈ f(x) + J h`.
  The gradient of a scalar function is the transpose of its `1×n` Jacobian.
* **Softmax** `s_i = e^{z_i}/Σ_k e^{z_k}`: `∂s_i/∂z_j = s_i(δ_ij − s_j)`, i.e. `J = diag(s) − s s^T` (symmetric, PSD, singular: adding a constant to all logits does nothing).
* **Hessian** of scalar `f`: `H_ij = ∂²f/∂x_i∂x_j`; symmetric when second partials are continuous (Schwarz). `H` is the Jacobian of `∇f`.
* Second-order Taylor: `f(x + h) ≈ f(x) + ∇f^T h + ½ h^T H h`.
* **Second-derivative test** at `∇f = 0`: `H` PD ⇒ local min; ND ⇒ local max; indefinite ⇒ saddle.
* **Hessian-vector product** `Hv = ∇(∇f · v)` costs about two gradient evaluations (Pearlmutter trick), or approximately `(∇f(x + εv) − ∇f(x − εv))/(2ε)`.

## Worked example by hand

`f(x, y) = x² − y²`. `∇f = (2x, −2y)`, zero at the origin. `H = [[2, 0], [0, −2]]`: eigenvalues `2` and `−2`, indefinite, a saddle.
For `g(x, y) = x² + xy + y²`, `H = [[2, 1], [1, 2]]`, eigenvalues 3 and 1, so the origin is a minimum.

```python run
import numpy as np
def softmax(z):
    e = np.exp(z - z.max()); return e / e.sum()
z = np.array([1.0, 2.0, 0.5])
s = softmax(z)
J = np.diag(s) - np.outer(s, s)
h = 1e-6
J_num = np.stack([(softmax(z + h * np.eye(3)[j]) - softmax(z - h * np.eye(3)[j])) / (2 * h) for j in range(3)], axis=1)
print("softmax:", np.round(s, 4))
print("Jacobian matches numeric:", np.allclose(J, J_num, atol=1e-8))
print("rows sum to 0:", np.allclose(J.sum(axis=1), 0), " eigenvalues:", np.round(np.linalg.eigvalsh(J), 4))
for name, H in [("x^2 - y^2", np.array([[2.0, 0], [0, -2]])), ("x^2 + xy + y^2", np.array([[2.0, 1], [1, 2]]))]:
    ev = np.linalg.eigvalsh(H)
    kind = "min" if ev.min() > 0 else ("max" if ev.max() < 0 else "saddle")
    print(name, "eig", ev, "->", kind)
# Hessian-vector product by differencing gradients (never forming H)
A = np.array([[3.0, 1, 0], [1, 2, 0.5], [0, 0.5, 1]])
grad = lambda x: A @ x + np.sin(x)                     # gradient of 0.5 x^T A x - sum cos x
x0, v, eps = np.array([0.1, -0.2, 0.3]), np.array([1.0, 0, 1]), 1e-5
hvp = (grad(x0 + eps * v) - grad(x0 - eps * v)) / (2 * eps)
print("HVP:", np.round(hvp, 4), " exact:", np.round((A + np.diag(np.cos(x0))) @ v, 4))
```

## Where it is used in ML/AI

* Softmax-cross-entropy: chaining `J` with `∂L/∂s = −y/s` collapses to `∂L/∂z = s − y` (see [softmax regression](/learn/ml-foundations/06-classification/02-softmax-regression)).
* A network with `P` parameters has a `P × P` Hessian: `10^9` parameters means `10^18` entries, so we use HVPs, diagonal approximations (Adam's second moment is a crude one), K-FAC or Gauss-Newton.
* The top Hessian eigenvalue ("sharpness") sets the stable learning rate; sharpness-aware minimisation (SAM) seeks flat minima.
* Jacobian determinants drive normalising flows; Jacobian norms measure robustness.

## Exercise: Jacobian of a small map

`f(x, y) = (x·y, x + y², sin x)`. Write the analytic `3×2` Jacobian at `(1, 2)` and print it rounded to 4 decimals as a list of lists.

```python exercise id=jac
import numpy as np
x, y = 1.0, 2.0
# TODO: J = [[df1/dx, df1/dy], [df2/dx, df2/dy], [df3/dx, df3/dy]]
print(0)
```

```text expect id=jac
[[2.0, 1.0], [1.0, 4.0], [0.5403, 0.0]]
```

```python solution id=jac
import numpy as np
x, y = 1.0, 2.0
J = np.array([[y, x], [1.0, 2 * y], [np.cos(x), 0.0]])
print(np.round(J, 4).tolist())
```

## Exercise: classify a critical point

`f(x, y) = x³ − 3x + y²` has critical points at `(1, 0)` and `(−1, 0)`. Print the Hessian eigenvalues at each (sorted ascending, as lists) and the classification.

```python exercise id=crit
import numpy as np
# Hessian of x^3 - 3x + y^2 is [[6x, 0], [0, 2]]
# TODO
print(0)
```

```text expect id=crit
[2.0, 6.0] min
[-6.0, 2.0] saddle
```

```python solution id=crit
import numpy as np
for x in [1.0, -1.0]:
    ev = np.linalg.eigvalsh(np.array([[6 * x, 0], [0, 2.0]]))
    kind = "min" if ev.min() > 0 else ("max" if ev.max() < 0 else "saddle")
    print(ev.tolist(), kind)
```

## Interview check

**Q: What is the Jacobian of softmax?**
> `diag(s) − ss^T`, with entries `s_i(δ_ij − s_j)`. It is singular because softmax is invariant to adding a constant to all logits.

**Q: Why don't we compute the Hessian of a neural network?**
> It has `P²` entries (quadratic memory, and `P` backward passes to build). Hessian-vector products cost about one extra backward pass and suffice for Lanczos, CG and Newton-CG.

**Q: How do you classify a critical point?**
> By the eigenvalues of the Hessian: all positive is a min, all negative a max, mixed signs a saddle, zeros inconclusive.

**Q: Why are saddles, not local minima, the main obstacle in high dimension?**
> At a random critical point, each of many Hessian eigenvalues must be positive for a minimum; mixed signs (saddles) are exponentially more common. Noisy SGD escapes saddles along negative-curvature directions.

**Q: What is the Gauss-Newton approximation?**
> For least squares `½‖r(w)‖²`, `H = J^T J + Σ r_i ∇²r_i`; dropping the second term gives a PSD `J^T J`, used by Levenberg-Marquardt and K-FAC-style methods.
