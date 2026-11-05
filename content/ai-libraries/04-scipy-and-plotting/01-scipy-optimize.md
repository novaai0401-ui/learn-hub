---
title: scipy.optimize
description: minimize, least_squares, curve_fit, root finding and linear programming, with the method choices interviewers ask about.
minutes: 14
objectives:
  - Minimize a function with and without gradients
  - Fit a curve with curve_fit
  - Pick a method (BFGS, L-BFGS-B, Nelder-Mead, SLSQP) for a problem
---

## Explain it like I'm 10

**What it is for:** finding the best value of something, like the cheapest price, the shortest path or the curve
that best fits your dots.

**Analogy:** you are blindfolded on a hilly field and want to reach the lowest point. You feel which way the ground
slopes and take a step downhill, again and again. The slope is the **gradient** (which way is downhill and how steep).
**Minimize** means "find the lowest point". A **constraint** is a fence you are not allowed to cross. A **bound** is a
simple fence, like "x must be between 0 and 10".

**Tiny example:** `minimize(lambda x: (x[0] - 3) ** 2, x0=[0])` walks downhill from 0 and stops at 3.

SciPy is a large library of maths tools built on numpy: optimization, statistics, sparse matrices, signal
processing, integration and more. This lesson uses `scipy.optimize`.

## minimize

```python run
import numpy as np
from scipy.optimize import minimize, rosen, rosen_der

r = minimize(lambda x: (x[0] - 3) ** 2 + (x[1] + 1) ** 2, x0=[0.0, 0.0])
print(r.success, np.round(r.x, 4).tolist(), r.message[:30])

# Rosenbrock, the classic hard valley; supplying the gradient cuts function evaluations
a = minimize(rosen, x0=[-1.2, 1.0], method="BFGS")
b = minimize(rosen, x0=[-1.2, 1.0], method="BFGS", jac=rosen_der)
print(np.round(a.x, 3).tolist(), np.round(b.x, 3).tolist(), b.nfev < a.nfev)

# bounds and constraints
c = minimize(lambda x: -(x[0] * x[1]), x0=[1.0, 1.0], method="SLSQP",
             bounds=[(0, 10), (0, 10)],
             constraints=[{"type": "ineq", "fun": lambda x: 10 - (x[0] + x[1])}])
print(np.round(c.x, 3).tolist())
```

The last one maximizes the area `x*y` of a rectangle with perimeter budget `x+y <= 10`. The answer is a 5 by 5 square.

| Method | Gradient? | Constraints | Use for |
|---|---|---|---|
| `BFGS` (default without bounds) | yes (estimated if absent) | none | smooth, medium size |
| `L-BFGS-B` | yes | bounds | many parameters, bounds |
| `Nelder-Mead` | no | bounds (recent SciPy) | noisy or non-smooth, few parameters |
| `SLSQP` / `trust-constr` | yes | equality and inequality | constrained problems |

## curve_fit and least_squares

`curve_fit` wraps `least_squares` for the "fit a model to data" case and returns the covariance of the
parameters, from which you get standard errors.

```python run
import numpy as np
from scipy.optimize import curve_fit

# scaling law: loss = a * N^-b + c   (model size N)
def law(N, a, b, c):
    return a * N ** (-b) + c

N = np.array([1e6, 3e6, 1e7, 3e7, 1e8, 3e8])
rng = np.random.default_rng(0)
loss = law(N, 400.0, 0.35, 1.7) + rng.normal(0, 0.01, N.size)
p, cov = curve_fit(law, N, loss, p0=[100, 0.3, 1.0], maxfev=20000)
print(np.round(p, 2).tolist())
print("predicted loss at 1e9:", round(law(1e9, *p), 3))
```

Fitting scaling-law curves to a few small training runs and extrapolating is how teams decide whether a bigger run
is worth it.

## Exercise: tune a classification threshold

Given scores and labels, find the threshold `t` that minimizes the cost `5 * false_negatives + 1 * false_positives`.
The cost is a step function of `t`: it only changes when `t` crosses a score. Its gradient is zero almost everywhere,
so `minimize` would stop immediately. The honest method is to evaluate every candidate threshold, which are the score
values themselves. Implement `best_threshold` that way and return `(threshold, cost)`, preferring the highest
threshold on ties.

```python exercise id=thresh
import numpy as np

scores = np.array([0.1, 0.3, 0.35, 0.4, 0.6, 0.7, 0.8, 0.9])
labels = np.array([0,   0,   1,    0,   1,   0,   1,   1])

def cost(t):
    pred = scores >= t
    fn = int(((~pred) & (labels == 1)).sum())
    fp = int((pred & (labels == 0)).sum())
    return 5 * fn + fp

def best_threshold():
    # TODO: try each score as a threshold, return (threshold, cost); ties -> highest threshold
    return None

print(best_threshold())
```

```text expect id=thresh
(0.35, 2)
```

```python solution id=thresh
import numpy as np

scores = np.array([0.1, 0.3, 0.35, 0.4, 0.6, 0.7, 0.8, 0.9])
labels = np.array([0,   0,   1,    0,   1,   0,   1,   1])

def cost(t):
    pred = scores >= t
    fn = int(((~pred) & (labels == 1)).sum())
    fp = int((pred & (labels == 0)).sum())
    return 5 * fn + fp

def best_threshold():
    best = None
    for t in sorted(scores.tolist()):
        c = cost(t)
        if best is None or c <= best[1]:
            best = (t, c)
    return best

print(best_threshold())
```

The lesson: `scipy.optimize` is for smooth or at least continuous problems. For a cost made of counts, search the
finite set of breakpoints.

## Interview check

**Q: Why does supplying `jac` matter?**
> Without it, SciPy estimates the gradient by finite differences, costing about one extra function call per parameter per step, and adding numerical error. An analytic gradient (or one from autograd) is faster and more accurate.

**Q: BFGS versus L-BFGS-B?**
> BFGS keeps a dense approximation of the inverse Hessian, which is O(n^2) memory. L-BFGS-B keeps only the last few update vectors, so it scales to many parameters, and it supports bounds. That is why it is common for fitting large models' hyperparameters and classical ML losses.

**Q: When would you use Nelder-Mead?**
> When the function is noisy, non-smooth or has no gradient, and there are few parameters. It only compares function values. It scales badly with dimension and gives no convergence guarantee.

**Q: `minimize` returned `success=False`. What next?**
> Read `message` and `nit`/`nfev`. Common fixes are better starting points, rescaling parameters to similar magnitudes, supplying gradients, raising `maxiter`, or a method suited to the constraints. Try several starts, since local optimizers find local minima.

**Q: How do you get uncertainty from `curve_fit`?**
> The returned covariance matrix: `np.sqrt(np.diag(cov))` gives one standard error per parameter, under the assumption of independent Gaussian noise. Pass `sigma` and `absolute_sigma=True` when you know the measurement errors.
