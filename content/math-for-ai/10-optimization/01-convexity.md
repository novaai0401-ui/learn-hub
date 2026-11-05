---
title: Convex sets and convex functions
description: Convex sets, convex functions via the chord, tangent and Hessian tests, strict and strong convexity, operations that preserve convexity, why local equals global, and which ML losses are convex.
minutes: 15
objectives:
  - Test convexity with the definition, first-order and second-order conditions
  - Prove that a local minimum of a convex function is global
  - Classify common ML objectives as convex or not
---

## Explain it like I'm 10

A **convex** shape has no dents: pick any two points inside it, and the straight string between them stays inside. A
circle is convex; a star or a crescent moon is not.

A **convex function** is a valley shaped like a single bowl, with no bumps or extra little valleys. Drop a marble anywhere
and it rolls to the one true bottom. That is why convex problems are "easy": going downhill can never trap you in a fake bottom.
A bumpy landscape with many dips (like most neural networks) can trap the marble in a small dip that is not the lowest.

## Formal statements

* Set `C` is convex if `x, y ∈ C, t ∈ [0, 1]` ⇒ `tx + (1−t)y ∈ C`.
* Function `f` is convex if `f(tx + (1−t)y) ≤ t f(x) + (1−t) f(y)` (the chord lies above the graph).
* **First-order** (differentiable): `f(y) ≥ f(x) + ∇f(x)^T(y − x)` (tangents lie below). So `∇f(x*) = 0` ⇒ global minimum.
* **Second-order**: `∇²f(x) ⪰ 0` (PSD Hessian) everywhere.
* **Strongly convex** with parameter `μ > 0`: `∇²f ⪰ μI`; unique minimiser and linear convergence of GD.
  **L-smooth**: `∇²f ⪯ LI` (gradient is `L`-Lipschitz). Condition number `κ = L/μ`.
* Preserved by: non-negative sums, composition with affine maps (`f(Ax + b)`), pointwise max, `g(f(x))` with `g` convex non-decreasing.
* **Local = global**: if `x` were a local min but `f(y) < f(x)`, then points on the segment toward `y` are below `f(x)` by convexity, arbitrarily close to `x`: contradiction.
* Convex: linear/ridge/lasso regression, logistic regression, softmax regression, SVM hinge loss, log-sum-exp, norms.
  Non-convex: neural networks (even a 2-layer net, because of permutation symmetry of hidden units), k-means, matrix factorisation, mixtures.

## Worked example by hand

`f(x) = x²`: chord between `x = −1` and `3` at `t = 0.5`: `f(1) = 1 ≤ 0.5·1 + 0.5·9 = 5` ✓. `f''= 2 > 0`.
`g(x) = x⁴ − x²`: `g'' = 12x² − 2 < 0` near 0, not convex; it has two global minima at `±1/√2` and a local max at 0.
Logistic loss `log(1 + e^{−z})`: second derivative `σ(z)(1 − σ(z)) > 0`, convex in `z`, hence convex in `w` (affine `z = w·x`).

```python run
import numpy as np
rng = np.random.default_rng(0)
def chord_violations(f, lo=-3, hi=3, trials=20_000):
    x, y, t = rng.uniform(lo, hi, trials), rng.uniform(lo, hi, trials), rng.random(trials)
    return int(np.sum(f(t * x + (1 - t) * y) > t * f(x) + (1 - t) * f(y) + 1e-12))
funcs = {"x^2": lambda x: x ** 2, "|x|": np.abs, "logistic loss": lambda z: np.log1p(np.exp(-z)),
         "x^4 - x^2": lambda x: x ** 4 - x ** 2, "sin x": np.sin}
for name, f in funcs.items():
    print(f"{name:14s} chord violations: {chord_violations(f)}")
# non-convexity of a tiny neural net: test the chord inequality between random weight vectors
X = rng.normal(size=(50, 2)); y = np.sin(X[:, 0])
def loss(theta):
    W1, w2 = theta[:4].reshape(2, 2), theta[4:]
    return float(np.mean((np.tanh(X @ W1) @ w2 - y) ** 2))
viol = 0
for _ in range(500):
    a, b, t = rng.normal(size=6) * 2, rng.normal(size=6) * 2, rng.random()
    viol += loss(t * a + (1 - t) * b) > t * loss(a) + (1 - t) * loss(b) + 1e-12
print("tiny tanh network, chord violations out of 500:", viol)
theta = rng.normal(size=6)
swapped = np.concatenate([theta[:4].reshape(2, 2)[:, ::-1].ravel(), theta[4:][::-1]])
print("swapping hidden units leaves the loss unchanged:", round(loss(theta), 4), round(loss(swapped), 4))
```

Any chord violation proves non-convexity. The swap symmetry is the deeper reason: the two equivalent networks are distinct minima, and a convex function's minimisers would form a convex set containing their average, which is generally a different, worse network.

## Where it is used in ML/AI

* Convex models have guarantees: unique optimum (if strictly convex), no initialisation sensitivity, certificates via duality.
* Deep learning is non-convex, but in practice SGD finds good minima; overparameterisation makes many minima nearly equally good.
* Convex surrogates replace the non-convex 0-1 loss: hinge, logistic, exponential losses ([SVM in AI 1](/learn/ml-foundations/08-classic-algorithms/05-svm)).

## Exercise: second-order convexity check

For `f(w1, w2) = w1² + 3 w1 w2 + 2 w2²` print the Hessian eigenvalues (ascending, rounded to 4 decimals, as a list) and whether `f` is convex.

```python exercise id=convex-hess
import numpy as np
# TODO: Hessian of w1^2 + 3 w1 w2 + 2 w2^2
print(0)
print(0)
```

```text expect id=convex-hess
[-0.1623, 6.1623]
False
```

```python solution id=convex-hess
import numpy as np
H = np.array([[2.0, 3.0], [3.0, 4.0]])
ev = np.linalg.eigvalsh(H)
print(np.round(ev, 4).tolist())
print(bool(ev.min() >= 0))
```

By hand: `det H = 8 − 9 = −1 < 0`, so one negative eigenvalue: not convex (a saddle).

## Interview check

**Q: Why is a local minimum of a convex function global?**
> If a lower point existed, the chord to it would give lower values arbitrarily close to the local minimum, contradicting local optimality.

**Q: Is logistic regression convex? A neural network?**
> Logistic loss is convex in `w` (convex function of an affine map). Neural networks are not, e.g. permuting hidden units gives distinct equal-loss minima whose average is worse.

**Q: Give three equivalent characterisations of a convex differentiable function.**
> Chord above graph; tangent below graph (`f(y) ≥ f(x) + ∇f^T(y−x)`); PSD Hessian (if twice differentiable).

**Q: What is strong convexity and why care?**
> `f − (μ/2)‖x‖²` is convex; it guarantees a unique minimiser and linear convergence of gradient descent at rate depending on `κ = L/μ`. Adding L2 regularisation makes a convex loss strongly convex.

**Q: Is the max of convex functions convex? The min?**
> Max yes (epigraph is an intersection of convex sets); min no in general (two bowls side by side).
