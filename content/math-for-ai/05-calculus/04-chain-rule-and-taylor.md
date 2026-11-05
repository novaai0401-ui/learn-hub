---
title: The chain rule and Taylor series
description: Single and multivariable chain rule, Jacobians multiplying along a computation graph, backprop by hand for a two-layer net, Taylor expansions to first and second order, and what they justify in optimization.
minutes: 16
objectives:
  - Apply the multivariable chain rule as a product of Jacobians
  - Backpropagate through a tiny network by hand
  - Use first- and second-order Taylor expansions to reason about steps and approximations
---

## Explain it like I'm 10

Gears: a big gear turns a medium gear 3 times for each of its turns, and the medium gear turns a small gear 2 times
for each of *its* turns. How fast does the small gear spin when you turn the big one once? `3 × 2 = 6` times. That is the
**chain rule**: when one thing drives another that drives another, the rates multiply.

A neural network is a long chain of gears. To find out how much the final mistake changes when you wiggle one early
knob, you multiply the rates along the chain, starting from the end. That backwards multiplication is **backpropagation**.

**Taylor series** is the idea "zoom in close enough and any smooth curve looks like a straight line; zoom a bit less and it
looks like a gentle bowl". So you can predict nearby values with a line (or a bowl) instead of the real complicated curve.

## Formal statements

* 1-D: `(f ∘ g)'(x) = f'(g(x)) g'(x)`.
* Multivariable: if `y = g(x)` and `z = f(y)`, then `J_{f∘g}(x) = J_f(g(x)) J_g(x)`. For scalar loss `L`:
  `∂L/∂x_j = Σ_i (∂L/∂y_i)(∂y_i/∂x_j)`, i.e. `∇_x L = J_g^T ∇_y L` (a **vector-Jacobian product**).
* Along a graph where a variable feeds several children, **sum** the contributions from each path.
* **Taylor**: `f(x + h) = f(x) + f'(x)h + f''(x)h²/2! + … + f^(k)(x)h^k/k! + R_k`. Multivariable second order:
  `f(x + h) ≈ f(x) + ∇f^T h + ½ h^T H h`.
* Classic series: `e^x = Σ x^k/k!`, `ln(1+x) = x − x²/2 + x³/3 − …` (`|x| < 1`), `sin x = x − x³/6 + …`.

## Worked example by hand: backprop for a 2-layer net

`x = 2`, `h = w1·x`, `a = ReLU(h)`, `ŷ = w2·a`, `L = (ŷ − y)²` with `w1 = 0.5`, `w2 = 3`, `y = 1`.
Forward: `h = 1`, `a = 1`, `ŷ = 3`, `L = 4`. Backward: `∂L/∂ŷ = 2(ŷ − y) = 4`; `∂L/∂w2 = 4·a = 4`; `∂L/∂a = 4·w2 = 12`;
`∂L/∂h = 12·𝟙[h>0] = 12`; `∂L/∂w1 = 12·x = 24`.

```python run
import numpy as np
x, y, w1, w2 = 2.0, 1.0, 0.5, 3.0
def loss(w1, w2):
    a = max(0.0, w1 * x)
    return (w2 * a - y) ** 2
h = w1 * x; a = max(0, h); yhat = w2 * a
dL_dyhat = 2 * (yhat - y)
dw2 = dL_dyhat * a
dh = dL_dyhat * w2 * (1.0 if h > 0 else 0.0)
dw1 = dh * x
eps = 1e-6
print("dw1 analytic", dw1, " numeric", round((loss(w1 + eps, w2) - loss(w1 - eps, w2)) / (2 * eps), 4))
print("dw2 analytic", dw2, " numeric", round((loss(w1, w2 + eps) - loss(w1, w2 - eps)) / (2 * eps), 4))
# Taylor approximations of exp around 0
import math
for k in [1, 2, 4, 8]:
    approx = sum(1.0 ** i / math.factorial(i) for i in range(k + 1))
    print(f"order {k}: e approx {approx:.6f}  error {abs(math.e - approx):.2e}")
# second-order model of a loss predicts the change after a step
f = lambda w: np.log(1 + np.exp(w)) + 0.1 * w ** 2
g = lambda w: 1 / (1 + np.exp(-w)) + 0.2 * w
H = lambda w: (1 / (1 + np.exp(-w))) * (1 - 1 / (1 + np.exp(-w))) + 0.2
w0, step = 1.0, -0.3
print("true change:", round(float(f(w0 + step) - f(w0)), 5),
      " 1st order:", round(float(g(w0) * step), 5),
      " 2nd order:", round(float(g(w0) * step + 0.5 * H(w0) * step ** 2), 5))
```

## Where it is used in ML/AI

* Backpropagation is the chain rule applied in reverse order on the computation graph (module 06; [backprop in AI 1](/learn/ml-foundations/10-neural-networks/02-backpropagation)).
* Products of many Jacobians explain vanishing/exploding gradients; residual connections add an identity path (`∂(x + F(x))/∂x = I + J_F`).
* First-order Taylor justifies gradient descent with small steps; second-order Taylor gives Newton's method and the `η < 2/λ_max` stability limit.
* GELU's tanh approximation and fast `exp` kernels are truncated series.

## Exercise: backprop through a sigmoid neuron

`z = w·x + b`, `p = σ(z)`, `L = −[y log p + (1−y) log(1−p)]` with `x = 1.5, w = −0.4, b = 0.2, y = 1`. Print `∂L/∂w` and `∂L/∂b` to 4 decimals.

```python exercise id=neuron
import math
x, w, b, y = 1.5, -0.4, 0.2, 1.0
# TODO: use dL/dz = p - y
print(0)
print(0)
```

```text expect id=neuron
-0.8980
-0.5987
```

```python solution id=neuron
import math
x, w, b, y = 1.5, -0.4, 0.2, 1.0
p = 1 / (1 + math.exp(-(w * x + b)))
dz = p - y
print(f"{dz * x:.4f}")
print(f"{dz:.4f}")
```

By hand: `z = −0.4`, `p = σ(−0.4) ≈ 0.4013`, `∂L/∂b = −0.5987`, `∂L/∂w = 1.5 × −0.5987 ≈ −0.8980`.

## Exercise: Taylor for log

Approximate `ln(1.2)` with the series `x − x²/2 + x³/3` at `x = 0.2`. Print the approximation and the absolute error vs `math.log(1.2)`, both to 6 decimals.

```python exercise id=taylor
import math
x = 0.2
# TODO
print(0)
print(0)
```

```text expect id=taylor
0.182667
0.000345
```

```python solution id=taylor
import math
x = 0.2
approx = x - x ** 2 / 2 + x ** 3 / 3
print(f"{approx:.6f}")
print(f"{abs(math.log(1.2) - approx):.6f}")
```

## Interview check

**Q: What is the multivariable chain rule in matrix form?**
> `J_{f∘g}(x) = J_f(g(x)) J_g(x)`; for a scalar loss the gradient is propagated backwards as `∇_x L = J^T ∇_y L`.

**Q: What happens when a variable is used in two places in a graph?**
> Its gradient is the sum of the gradients flowing back along each path (gradient accumulation in autograd).

**Q: Why do residual connections help gradient flow?**
> The Jacobian of `x + F(x)` is `I + J_F`, so even if `J_F` is small the identity carries the gradient through many layers.

**Q: What does the second-order Taylor expansion of the loss tell you about the learning rate?**
> Along a curvature direction `λ`, a GD step multiplies the error by `(1 − ηλ)`; it diverges if `η > 2/λ_max`.

**Q: Why does gradient descent work only with small steps?**
> It minimises the first-order Taylor model, which is only accurate in a small neighbourhood; large steps leave the region where the linear approximation holds.
