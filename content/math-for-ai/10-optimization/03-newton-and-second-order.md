---
title: Newton's method and second-order optimization
description: Newton's method from the second-order Taylor model, quadratic convergence, affine invariance, damping and line search, Gauss-Newton, BFGS and L-BFGS, natural gradient and Fisher information, and why deep learning mostly stays first order.
minutes: 16
objectives:
  - Derive the Newton step and show its quadratic convergence
  - Explain damping, quasi-Newton (BFGS / L-BFGS) and Gauss-Newton
  - Connect natural gradient, Fisher information, K-FAC and Shampoo-style preconditioners
---

## Explain it like I'm 10

Gradient descent only feels the slope. **Newton's method** also feels how the ground curves. If you know the valley is
shaped like a bowl, you can guess exactly where the bottom is and jump straight there, instead of shuffling down step by step.

Tiny example: on the bowl `height = (x − 3)²`, standing at `x = 0`, the slope is −6 and the curvature is 2.
Newton says jump by `slope / curvature = −6 / 2 = −3`, so move to `x = 0 − (−3) = 3`: the bottom, in one jump.

The catch: for a model with a billion knobs, "how the ground curves" is a table with a billion times a billion entries. Way too big.

## Formal statements

* Minimise the quadratic model `f(x + h) ≈ f + g^T h + ½ h^T H h`: setting the gradient to zero gives the **Newton step** `h = −H⁻¹g`.
* **Quadratic convergence** near a minimum with PD Hessian: `‖x_{t+1} − x*‖ ≤ C‖x_t − x*‖²` (correct digits double each step).
* **Affine invariant**: rescaling coordinates does not change the iterates, so conditioning stops mattering.
* Fails when `H` is not PD (it heads to saddles or maxima): use **damping** `(H + λI)⁻¹g` (Levenberg-Marquardt), trust regions or line search.
* **Gauss-Newton** for `½‖r(w)‖²`: `H ≈ J^T J` (PSD). For NLL losses whose outputs are an exponential family with its canonical link (Gaussian/MSE, Bernoulli/sigmoid, categorical/softmax) the generalised Gauss-Newton matrix equals the **Fisher information** `F = E_{y~p_θ}[∇log p ∇log p^T]` (expectation under the *model's* predictive distribution; the "empirical Fisher" that uses the observed labels is a different, cruder matrix).
* **Natural gradient** `F⁻¹∇L`: steepest descent in KL geometry (distance between predicted distributions instead of between weights).
* **Quasi-Newton**: BFGS builds an inverse-Hessian approximation from gradient differences (secant condition `B s = y`, `s = Δx`, `y = Δg`); **L-BFGS** stores only the last `m` pairs (`O(md)` memory).
* Deep-learning scale: K-FAC (Kronecker-factored Fisher per layer), Shampoo / SOAP (matrix preconditioners), and Adam (diagonal, square-root-of-second-moment preconditioner) are approximations of this idea.

## Worked example by hand

`f(x) = x⁴/4 − x` (minimum at `x = 1`). `f' = x³ − 1`, `f'' = 3x²`. From `x_0 = 2`: `x_1 = 2 − 7/12 = 1.4167`;
`x_2 = 1.4167 − (2.8432 − 1)/(6.0208) ≈ 1.1105`; errors `1, 0.4167, 0.1105, 0.0106, 0.0001`: roughly squaring each step.

```python run
import numpy as np
x = 2.0
for t in range(6):
    print(f"step {t}: x = {x:.10f}, error {abs(x - 1):.2e}")
    x = x - (x ** 3 - 1) / (3 * x ** 2)
# Newton vs GD on an ill-conditioned quadratic: Newton solves it in one step
H = np.diag([1.0, 1000.0]); b = np.array([1.0, 1.0])
f = lambda w: 0.5 * w @ H @ w - b @ w
w = np.zeros(2)
w_newton = w - np.linalg.solve(H, H @ w - b)
w_gd = w.copy()
for _ in range(100):
    w_gd -= (1 / 1000) * (H @ w_gd - b)
print("optimum f:", round(float(f(np.linalg.solve(H, b))), 6), " Newton 1 step:", round(float(f(w_newton)), 6), " GD 100 steps:", round(float(f(w_gd)), 6))
# Newton on logistic regression (IRLS): a handful of iterations
rng = np.random.default_rng(0)
X = np.column_stack([np.ones(200), rng.normal(size=(200, 2))])
y = (rng.random(200) < 1 / (1 + np.exp(-(X @ np.array([0.5, 2.0, -1.0]))))).astype(float)
w = np.zeros(3)
for it in range(8):
    p = 1 / (1 + np.exp(-X @ w))
    g = X.T @ (p - y); Hl = X.T @ (X * (p * (1 - p))[:, None])
    w -= np.linalg.solve(Hl, g)
    gn = np.linalg.norm(g)
    print(f"IRLS iter {it}: grad norm", f"{gn:.2e}" if gn > 1e-8 else "< 1e-8")
print("weights:", np.round(w, 3))
```

## Production code

```python
from scipy.optimize import minimize          # not in this browser runtime
res = minimize(f, x0, jac=grad, method="L-BFGS-B")          # classic ML (sklearn LogisticRegression lbfgs solver)
import torch
opt = torch.optim.LBFGS(model.parameters(), lr=1, history_size=10, line_search_fn="strong_wolfe")
```

## Where it is used in ML/AI

* scikit-learn's default logistic regression solver is L-BFGS; GLMs are fit by IRLS (Newton).
* Natural gradient underlies TRPO's KL-constrained step and K-FAC (module 13 for RL).
* Laplace approximation of posteriors and influence functions use the Hessian at the optimum.
* LLM training remains first-order (AdamW), with second-order-ish preconditioners (Shampoo, SOAP, Muon-style orthogonalisation) being active research and practice.

## Exercise: Newton for a square root

Use Newton's method on `f(x) = x² − 10` from `x = 3` for 4 iterations and print each iterate to 8 decimals.

```python exercise id=newton-sqrt
x = 3.0
# TODO: x <- x - f(x)/f'(x)
print(0)
```

```text expect id=newton-sqrt
3.16666667
3.16228070
3.16227766
3.16227766
```

```python solution id=newton-sqrt
x = 3.0
for _ in range(4):
    x = x - (x * x - 10) / (2 * x)
    print(f"{x:.8f}")
```

By hand: `x_1 = 3 + 1/6 = 3.16666667`, then 3.16228070, converging to `√10 = 3.16227766`.

## Interview check

**Q: Derive the Newton step.**
> Minimise the second-order Taylor model `g^T h + ½h^T H h`: gradient `g + Hh = 0` ⇒ `h = −H⁻¹g`.

**Q: Why is Newton's method not used to train large neural networks?**
> The Hessian is `P × P` (impossible to store or invert), indefinite in non-convex regions, and noisy with mini-batches; per-step cost is `O(P³)`.

**Q: What is BFGS doing?**
> Building a PD approximation of the inverse Hessian from successive gradient differences (secant condition) with rank-two updates; L-BFGS keeps only the last few pairs.

**Q: What is the natural gradient?**
> `F⁻¹∇L`, the steepest-descent direction when distance is measured by KL between model distributions; invariant to reparameterisation.

**Q: What is the convergence rate of Newton near a minimum?**
> Quadratic: the error is roughly squared each iteration, once in the region where the quadratic model is accurate and `H` is PD.
