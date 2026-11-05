---
title: Lagrange multipliers, KKT and constrained optimization
description: Equality constraints with Lagrange multipliers and the gradient-alignment picture, inequality constraints and the KKT conditions, complementary slackness, duality, projected gradient descent, and the SVM dual as a worked application.
minutes: 18
objectives:
  - Solve equality-constrained problems with Lagrange multipliers by hand
  - State the KKT conditions and interpret complementary slackness
  - Implement projected gradient descent and explain the SVM dual and support vectors
---

## Explain it like I'm 10

You want to find the highest point on a hill, but you must stay on a path painted on the ground. The highest point *on the path*
is where the path runs exactly level with the hill's contour lines: at that spot, walking along the path neither goes up nor
down. **Lagrange multipliers** find those spots. The multiplier says how much higher you could get if the path were allowed to move a little:
the "price" of the rule.

With a fence instead of a path ("stay inside the garden"), either the best spot is somewhere in the middle (the fence does not
matter at all) or it is right against the fence (the fence matters). That "either the rule is not touching you, or it is pushing
back on you" idea is called **complementary slackness**, part of the **KKT** conditions.

## Formal statements

* Problem: minimise `f(x)` s.t. `h_j(x) = 0` and `g_i(x) ≤ 0`.
* **Lagrangian** `𝓛(x, λ, ν) = f(x) + Σ λ_i g_i(x) + Σ ν_j h_j(x)`.
* Equality only: at an optimum (with regular constraints) `∇f = −Σ ν_j ∇h_j`: the gradient of `f` is a combination of constraint normals.
* **KKT conditions** (necessary under a constraint qualification such as Slater's; sufficient for convex problems):
  1. Stationarity `∇f + Σ λ_i ∇g_i + Σ ν_j ∇h_j = 0`;
  2. Primal feasibility `g_i ≤ 0`, `h_j = 0`;
  3. Dual feasibility `λ_i ≥ 0`;
  4. **Complementary slackness** `λ_i g_i(x) = 0` (an inactive constraint has `λ_i = 0`).
* **Dual function** `q(λ, ν) = min_x 𝓛`, always a lower bound on the optimum (weak duality). For convex problems with Slater's condition, strong duality holds: equal optima.
* Multipliers are **sensitivities**: `∂ f*/∂ b = −λ` for a constraint `g(x) ≤ b` (shadow prices).
* **Projected gradient descent**: `x ← Π_C(x − η∇f)`; projection onto a box is clipping, onto the L2 ball rescaling, onto the simplex a sort-and-threshold.
* **SVM**: `min ½‖w‖²` s.t. `y_i(w·x_i + b) ≥ 1`. Dual: `max Σα_i − ½ΣΣ α_i α_j y_i y_j x_i·x_j`, `α_i ≥ 0`, `Σα_i y_i = 0`.
  Complementary slackness: `α_i > 0` only for points on the margin, the **support vectors**. Data appear only via dot products, enabling the kernel trick (module 12).

## Worked example by hand

Maximise `xy` s.t. `x + y = 10`. `𝓛 = xy − ν(x + y − 10)`: `y = ν`, `x = ν`, so `x = y = 5`, `xy = 25`, `ν = 5`.
Sensitivity: with `x + y = 10.1` the max is `5.05² = 25.5025 ≈ 25 + 5 × 0.1` ✓.

Inequality: minimise `(x − 3)²` s.t. `x ≤ 1`. Unconstrained optimum 3 violates it, so the constraint is active: `x = 1`,
stationarity `2(x − 3) + λ = 0` ⇒ `λ = 4 ≥ 0` ✓. If the constraint were `x ≤ 5`, it is inactive and `λ = 0`.

```python run
import numpy as np
# max entropy distribution on {1..6} with mean 4.5: Lagrange gives p_i proportional to exp(t i)
vals = np.arange(1, 7)
def mean_for(t):
    p = np.exp(t * vals); p /= p.sum(); return p @ vals, p
lo, hi = -5.0, 5.0
for _ in range(60):                         # bisection on the multiplier
    mid = (lo + hi) / 2
    lo, hi = (mid, hi) if mean_for(mid)[0] < 4.5 else (lo, mid)
m, p = mean_for(lo)
print("multiplier t:", round(lo, 4), " distribution:", np.round(p, 4), " mean:", round(float(m), 4))
# projected gradient descent: least squares with w in the box [0, 1]
rng = np.random.default_rng(0)
X = rng.normal(size=(50, 3)); y = X @ np.array([1.5, -0.5, 0.3]) + 0.1 * rng.normal(size=50)
w = np.zeros(3)
for _ in range(500):
    w = np.clip(w - 0.01 * X.T @ (X @ w - y), 0, 1)
print("box-constrained weights:", np.round(w, 4))
g = X.T @ (X @ w - y)
print("KKT check, gradient signs (neg at upper bound, pos at lower bound, ~0 inside):", np.round(g, 3) + 0.0)
```

For SVMs, scikit-learn exposes the dual solution directly:

```python
from sklearn.svm import SVC
clf = SVC(kernel="linear", C=1e6).fit(X, y)
clf.support_       # indices with alpha_i > 0: the support vectors (complementary slackness)
clf.dual_coef_     # y_i * alpha_i; they sum to 0, the KKT condition from the bias term
```

## Where it is used in ML/AI

* SVMs (dual and kernels), maximum-entropy models (softmax is the max-entropy distribution with linear feature constraints).
* Constrained policy updates: TRPO maximises improvement subject to `KL ≤ δ`; PPO replaces the constraint with clipping (module 13).
* RLHF's KL penalty is a Lagrangian relaxation of a KL constraint to the reference model.
* Fairness constraints, budgeted allocation, and projection steps (clipping weights in WGAN, simplex projections).

## Exercise: Lagrange by hand

Minimise `x² + 2y²` subject to `x + y = 3`. From stationarity `2x = ν`, `4y = ν` and the constraint, print `x`, `y`, `ν` and the minimum value.

```python exercise id=lagrange
# TODO: solve 2x = nu, 4y = nu, x + y = 3
print(0)
print(0)
print(0)
print(0)
```

```text expect id=lagrange
2.0
1.0
4.0
6.0
```

```python solution id=lagrange
y = 3 / 3          # x = 2y, so 3y = 3
x = 2 * y
nu = 2 * x
print(x)
print(y)
print(nu)
print(x ** 2 + 2 * y ** 2)
```

By hand: `x = 2y`, `3y = 3`, `y = 1`, `x = 2`, `ν = 4`, minimum `4 + 2 = 6`.

## Interview check

**Q: What do Lagrange multipliers mean?**
> At the optimum the objective's gradient is a combination of the constraints' gradients; each multiplier is the rate at which the optimal value changes if that constraint is relaxed (a shadow price).

**Q: State the KKT conditions.**
> Stationarity of the Lagrangian, primal feasibility, dual feasibility `λ ≥ 0`, and complementary slackness `λ_i g_i = 0`.

**Q: What does complementary slackness tell you about SVMs?**
> `α_i > 0` only for points exactly on the margin (or violating it with soft margins); all other points have `α_i = 0` and do not affect the solution: the support vectors.

**Q: What is weak vs strong duality?**
> The dual optimum is always a lower bound (weak); for convex problems satisfying Slater's condition, the bound is tight (strong), so solving the dual solves the primal.

**Q: How do you handle a simple constraint like `w ≥ 0` in gradient descent?**
> Projected gradient descent: take the step, then project (clip negatives to 0). For more complex sets use the appropriate Euclidean projection or a barrier/penalty method.
