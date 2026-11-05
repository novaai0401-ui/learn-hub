---
title: Derivatives, the chain rule and gradients
description: What a derivative is, checking it numerically, the chain rule that powers backpropagation, partial derivatives, gradients and the Jacobian.
minutes: 16
objectives:
  - Compute derivatives analytically and with finite differences
  - Apply the chain rule to nested functions
  - Explain the gradient as the direction of steepest ascent
---

## Explain it like I'm 10

A **derivative** tells you how fast something changes when you nudge its input: on a hill, how steep the ground is where you stand. Machine learning uses it to know which way to adjust each number so mistakes shrink.

Picture a foggy hillside. You cannot see the valley, but you can feel the slope underfoot. Step downhill, feel again, repeat. The slope in every direction at once is the **gradient**, and stepping against it is how models learn.

The **chain rule** is about chains of machines. If machine A doubles a number and machine B triples it, nudging the start by 1 changes the end by 2 x 3 = 6. Slopes along a chain multiply. A neural network is a long chain, and backpropagation is the chain rule run from the end back to the start.

Tiny example: for "x times x" at x = 3 the output is 9; at 3.001 it is about 9.006. The slope is 6, matching the rule "2 times x".

Words to know:

- **Derivative**: change in output per tiny change in input.
- **Partial derivative**: the slope when you wiggle one input and hold the others still.
- **Gradient**: all the partial derivatives in a list; it points uphill.
- **Gradient descent**: repeatedly stepping opposite the gradient.
- **Gradient check**: estimating a slope by nudging and measuring, to test a formula.
- **Jacobian**: the table of slopes for many inputs and outputs.

## The derivative

`f'(x) = lim (f(x+h) - f(x)) / h` as `h -> 0`: how much the output changes per unit change of the
input, the slope of the tangent. You need a handful of rules:

| f(x) | f'(x) |
|---|---|
| `c` | 0 |
| `xⁿ` | `n xⁿ⁻¹` |
| `eˣ` | `eˣ` |
| `ln x` | `1/x` |
| `σ(x) = 1/(1+e⁻ˣ)` | `σ(x)(1-σ(x))` |
| `tanh x` | `1 - tanh² x` |
| `max(0, x)` (ReLU) | 1 if x > 0 else 0 |

Sum rule `(f+g)' = f' + g'`. Product rule `(fg)' = f'g + fg'`.

## Checking derivatives numerically

The **central difference** `(f(x+h) - f(x-h)) / 2h` has error O(h²). This "gradient check" is how you
test any backprop code you write.

```python run
import math
def numdiff(f, x, h=1e-5):
    return (f(x + h) - f(x - h)) / (2 * h)

sigmoid = lambda x: 1 / (1 + math.exp(-x))
x = 0.5
print("x^3:     analytic", 3 * x**2, " numeric", round(numdiff(lambda t: t**3, x), 6))
s = sigmoid(x)
print("sigmoid: analytic", round(s * (1 - s), 6), " numeric", round(numdiff(sigmoid, x), 6))
print("tanh:    analytic", round(1 - math.tanh(x)**2, 6), " numeric", round(numdiff(math.tanh, x), 6))
```

## The chain rule

If `y = f(g(x))` then `dy/dx = f'(g(x)) · g'(x)`. With an intermediate `u = g(x)`:
`dy/dx = dy/du · du/dx`. Derivatives of nested functions **multiply along the path**.

A neural network is a long chain of nested functions, so the gradient of the loss with respect to
an early weight is a product of many local derivatives. **Backpropagation is the chain rule applied
from the output backwards, reusing intermediate results.** If several paths lead from x to y, you
**add** the contributions of each path (multivariate chain rule).

```python run
import math
# y = sin(x^2): chain rule gives cos(x^2) * 2x
x = 1.3
u = x ** 2            # forward, keep intermediate
y = math.sin(u)
dy_du = math.cos(u)   # local derivative of the outer function
du_dx = 2 * x         # local derivative of the inner function
print("chain rule:", round(dy_du * du_dx, 6))
h = 1e-5
print("numeric:   ", round((math.sin((x+h)**2) - math.sin((x-h)**2)) / (2*h), 6))

# Two paths: z = x*y + x, with y = 3x. dz/dx = y + x*3 + 1 (sum over paths)
x = 2.0; y = 3 * x
print("two paths:", y + x * 3 + 1, "numeric:", round(((x+h)*3*(x+h) + (x+h) - ((x-h)*3*(x-h) + (x-h))) / (2*h), 6))
```

## Partial derivatives and the gradient

For `f(x₁, ..., xₙ)`, the partial `∂f/∂xᵢ` is the derivative with the other variables held fixed.
The **gradient** `∇f = [∂f/∂x₁, ..., ∂f/∂xₙ]` is a vector that points in the direction of **steepest
increase**; its length is the rate of increase. So to *decrease* a loss, step in `-∇L`. That is
gradient descent.

For a vector-valued function `f: ℝⁿ -> ℝᵐ` the matrix of all partials is the **Jacobian** (m x n).
Backprop never materializes big Jacobians; it computes vector-Jacobian products.

Useful vector results: `∇ₓ(wᵀx) = w`, `∇ₓ(xᵀx) = 2x`, `∇ₓ(xᵀAx) = (A + Aᵀ)x`, `∇_w |Xw - y|² = 2Xᵀ(Xw - y)`.

```python run
import numpy as np
def f(v):                       # f(x, y) = x^2 + 3xy
    x, y = v
    return x**2 + 3*x*y
def grad_f(v):
    x, y = v
    return np.array([2*x + 3*y, 3*x])
def numgrad(f, v, h=1e-5):
    g = np.zeros_like(v)
    for i in range(len(v)):
        e = np.zeros_like(v); e[i] = h
        g[i] = (f(v + e) - f(v - e)) / (2*h)
    return g
v = np.array([1.0, 2.0])
print("analytic:", grad_f(v), " numeric:", np.round(numgrad(f, v), 6))
```

## Exercise: gradient check a loss

Implement the analytic gradient of `L(w) = mean((X @ w - y)**2)`, which is `(2/n) Xᵀ(Xw - y)`, and
print the maximum absolute difference from the numeric gradient, as `True` if below `1e-6`.

```python exercise id=gradcheck
import numpy as np
X = np.array([[1.0, 2.0], [3.0, -1.0], [0.5, 0.5]])
y = np.array([1.0, 2.0, 0.0])
w = np.array([0.3, -0.2])
L = lambda w: np.mean((X @ w - y) ** 2)
def analytic(w):
    # TODO
    return np.zeros(2)
h = 1e-5
num = np.array([(L(w + h*e) - L(w - h*e)) / (2*h) for e in np.eye(2)])
print(np.max(np.abs(num - analytic(w))) < 1e-6)
print(np.round(analytic(w), 4))
```

```text expect id=gradcheck
True
[-2.5167 -0.85  ]
```
```python solution id=gradcheck
import numpy as np
X = np.array([[1.0, 2.0], [3.0, -1.0], [0.5, 0.5]])
y = np.array([1.0, 2.0, 0.0])
w = np.array([0.3, -0.2])
L = lambda w: np.mean((X @ w - y) ** 2)
def analytic(w):
    return 2 / len(y) * X.T @ (X @ w - y)
h = 1e-5
num = np.array([(L(w + h*e) - L(w - h*e)) / (2*h) for e in np.eye(2)])
print(np.max(np.abs(num - analytic(w))) < 1e-6)
print(np.round(analytic(w), 4))
```

## Interview check

**Q: State the chain rule and explain how backprop uses it.**
> d f(g(x))/dx = f'(g(x)) g'(x). Backprop runs the forward pass storing intermediates, then walks the graph in reverse, multiplying each node's upstream gradient by its local derivative and summing over all paths into a node. Each gradient is computed once and reused, so the backward pass costs about the same as the forward pass.

**Q: What does the gradient tell you?**
> The direction of steepest ascent of the function at that point, and its magnitude is the slope in that direction. Gradient descent moves along the negative gradient. A zero gradient means a critical point: minimum, maximum or saddle.

**Q: How do you test a hand-written backward pass?**
> Gradient checking: compare against central finite differences (f(x+h)-f(x-h))/2h with h around 1e-5 in float64, and look at the relative error (below about 1e-7 is good). Do it on a small network with no dropout and away from ReLU kinks.

**Q: Why is the derivative of sigmoid σ(1-σ) important?**
> It can be computed from the forward output alone, and its maximum is 0.25 at x=0. Multiplying many factors of at most 0.25 makes gradients vanish in deep sigmoid networks, one reason ReLU replaced sigmoid in hidden layers.

**Q: Forward-mode vs reverse-mode autodiff?**
> Forward mode propagates derivatives from inputs forward, costing one pass per input. Reverse mode (backprop) propagates from the output backwards, one pass per output. A loss is one scalar output with millions of parameter inputs, so reverse mode wins.
