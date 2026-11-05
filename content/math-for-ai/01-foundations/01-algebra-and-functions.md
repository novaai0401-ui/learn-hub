---
title: Algebra and functions refresher
description: Functions as machines, linear vs affine, composition, inverses, monotonicity, and the handful of function shapes (polynomial, exponential, sigmoid, ReLU) that ML is built from.
minutes: 12
objectives:
  - Distinguish linear from affine maps and say why it matters for neural nets
  - Compose and invert functions and reason about monotonic transforms
  - Recognise the core activation shapes and their ranges
---

## Explain it like I'm 10

A **function** is a machine: you drop something in, one answer pops out. A lemonade stand machine takes
"number of cups" and gives "money": put in 3 cups at 2 coins each, get 6 coins. Put in 3 again and you always get 6.

* If the machine also charges a fixed 1-coin table fee, it becomes "2 per cup, then add 1": 3 cups give 7. A plain
  "times 2" machine is called **linear**; "times 2, then add 1" is **affine** (a straight line that does not start at zero).
* Chaining machines (the output of one is the input of the next) is **composition**. Two "times and add" machines in a row
  are still just one "times and add" machine, so to make something cleverer you need a machine that bends, like
  "if the number is negative, make it 0" (that bending machine is **ReLU**).
* An **inverse** machine runs backwards: from 7 coins it tells you "3 cups".
* A machine that never lets a bigger input give a smaller output is **monotonic**: whoever was biggest going in is still biggest coming out.

A machine-learning model is exactly such a machine with knobs (called **parameters**) that training turns until the answers are good.

## Intuition

A **function** `f: A → B` takes each input in a set `A` (the domain) to exactly one output in `B` (the codomain).
A machine-learning model *is* a function: `f_θ(x)` maps features `x` to a prediction, and training picks the
parameters `θ`. Everything else in this track is about describing, differentiating and optimizing such functions.

## Formal statements

* **Linear**: `f(ax + by) = a f(x) + b f(y)`. In 1-D that forces `f(x) = wx` (it passes through 0).
* **Affine**: `f(x) = wx + b`. ML calls this "linear", but it is linear *plus a shift*.
* **Composition**: `(g ∘ f)(x) = g(f(x))`. A deep network is a composition `f_L ∘ … ∘ f_1`.
  A composition of affine maps is affine: `W2(W1 x + b1) + b2 = (W2 W1)x + (W2 b1 + b2)`. That is **why nonlinear
  activations are needed**: without them, depth adds nothing.
* **Inverse**: `f⁻¹(f(x)) = x`. It exists iff `f` is a bijection. `log` inverts `exp`; `logit` inverts `sigmoid`.
* **Monotonic**: a strictly increasing `f` preserves order, so `argmax_x g(x) = argmax_x f(g(x))`. This is why we
  can maximize the *log*-likelihood instead of the likelihood.
* **Polynomials** `a_0 + a_1 x + … + a_d x^d` have degree `d`; a quadratic `ax² + bx + c` has its vertex at `x = −b/(2a)`,
  the first optimization problem anyone solves (and the reason squared error has a closed-form minimum).

## Worked example by hand

Sigmoid `σ(z) = 1/(1+e^(−z))`. At `z = 0`: `1/(1+1) = 0.5`. To invert it, solve `p = 1/(1+e^(−z))`:
`e^(−z) = 1/p − 1 = (1−p)/p`, so `z = log(p/(1−p))`, the **logit** (log-odds). For `p = 0.8`: `log 4 ≈ 1.3863`.

Quadratic `f(w) = 2w² − 8w + 3`: vertex at `w = 8/4 = 2`, `f(2) = 8 − 16 + 3 = −5`.

```python run
import numpy as np
sigmoid = lambda z: 1 / (1 + np.exp(-z))
logit = lambda p: np.log(p / (1 - p))
print("sigmoid(0) =", sigmoid(0.0))
print("logit(0.8) =", round(float(logit(0.8)), 4))
print("round trip:", round(float(sigmoid(logit(0.8))), 4))
z = np.array([-3.0, -1.0, 0.0, 1.0, 3.0])
print("relu :", np.maximum(0, z))
print("tanh :", np.round(np.tanh(z), 4))
print("tanh(z) == 2*sigmoid(2z)-1:", np.allclose(np.tanh(z), 2 * sigmoid(2 * z) - 1))
# two stacked affine layers collapse into one
W1, b1 = np.array([[2.0, 0], [1, 1]]), np.array([1.0, 0])
W2, b2 = np.array([[1.0, -1]]), np.array([0.5])
x = np.array([3.0, 4.0])
print("deep:", W2 @ (W1 @ x + b1) + b2, " collapsed:", (W2 @ W1) @ x + (W2 @ b1 + b2))
w = np.linspace(-1, 5, 601)
f = 2 * w**2 - 8 * w + 3
print("grid argmin w:", round(float(w[f.argmin()]), 4), " min f:", round(float(f.min()), 4))
```

## Where it is used in ML/AI

* Activations: ReLU `max(0,z)` (range `[0,∞)`), sigmoid (range `(0,1)`, gates and binary probabilities), tanh
  (range `(−1,1)`), GELU/SiLU in transformers (see [MLP, GELU, SwiGLU](/learn/llm-internals/05-transformer-block/02-mlp-gelu-swiglu)).
* Logits: models output unnormalised scores; sigmoid or softmax turn them into probabilities.
* Monotonic transforms justify log-likelihood, log-probabilities in beam search, and log-scale hyperparameter search.

## Exercise: solve an affine equation and invert the sigmoid

A model `y = 3x − 7`. Print the `x` that gives `y = 11`, then print `logit(0.25)` rounded to 4 decimals.

```python exercise id=affine-inverse
import numpy as np
# TODO: x such that 3x - 7 = 11, then logit(0.25)
print(0)
print(0)
```

```text expect id=affine-inverse
6.0
-1.0986
```

```python solution id=affine-inverse
import numpy as np
x = (11 + 7) / 3
print(x)
print(round(float(np.log(0.25 / 0.75)), 4))
```

By hand: `x = 18/3 = 6`; `logit(0.25) = log(1/3) = −log 3 ≈ −1.0986`.

## Interview check

**Q: Why does a neural network need nonlinear activations?**
> A composition of affine maps is affine, so without nonlinearities any depth collapses to a single affine layer and can only draw linear decision boundaries.

**Q: What is the difference between linear and affine?**
> Linear maps satisfy superposition and send 0 to 0 (`Wx`); affine maps add a bias (`Wx + b`). The bias can be folded into `W` with a constant-1 feature.

**Q: Why can we maximize log-likelihood instead of likelihood?**
> `log` is strictly increasing, so it preserves the argmax; it also turns products into sums and avoids underflow.

**Q: What is a logit?**
> The inverse of the sigmoid, `log(p/(1−p))`, the log-odds. Loosely, any pre-softmax score a model outputs.

**Q: Compare the range and slope of sigmoid, tanh and ReLU.**
> Sigmoid `(0,1)`, max slope 0.25 at 0, saturates at both ends; tanh `(−1,1)`, zero-centred, max slope 1; ReLU `[0,∞)`, slope 1 for positive inputs and 0 otherwise (dead units), no saturation on the positive side.
