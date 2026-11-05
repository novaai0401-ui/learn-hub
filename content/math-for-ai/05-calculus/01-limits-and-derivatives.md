---
title: Limits and derivatives
description: Limits, continuity, the derivative as slope and as best linear approximation, the rules (power, product, quotient, chain), derivatives of the ML function zoo, and finite-difference checks.
minutes: 15
objectives:
  - Compute derivatives of polynomials, exp, log, sigmoid and softplus by hand
  - Explain the derivative as the best local linear approximation
  - Check a derivative numerically with central differences
---

## Explain it like I'm 10

You ride a bike up a hill. The **derivative** is how steep the hill is *right where you are*: "for every step
forward, how many steps up?". On flat ground it is 0; going uphill it is positive; downhill, negative.

To measure steepness at one spot, take two points very close together and compare their heights: rise divided by run.
Make the two points closer and closer; the number you get closer and closer to is the **limit**, and that is the derivative.

Tiny example: the hill height is `x × x`. At `x = 3`, step to `3.01`: height goes from 9 to 9.0601, rise 0.0601 over
run 0.01, steepness about 6.01. Closer still gives 6.000…, so the steepness at 3 is exactly 6 (the rule says `2 × 3`).

Training an AI is walking downhill on a "mistakes" landscape, and the derivative tells you which way is down.

## Intuition

The derivative `f'(x)` is the slope of the tangent line: the best straight-line stand-in for `f` near `x`,
`f(x + h) ≈ f(x) + f'(x) h`.

## Formal statements

* **Limit**: `lim_{h→0} g(h) = L` means `g(h)` gets arbitrarily close to `L` as `h` shrinks. `f` is **continuous** at `a` if `lim_{x→a} f(x) = f(a)`.
* **Derivative**: `f'(x) = lim_{h→0} (f(x+h) − f(x))/h`. Differentiable implies continuous (not conversely: `|x|` at 0).
* Rules: `(x^n)' = n x^(n−1)`; `(e^x)' = e^x`; `(ln x)' = 1/x`; sum and constant-multiple rules;
  product `(fg)' = f'g + fg'`; quotient `(f/g)' = (f'g − fg')/g²`; chain `(f(g(x)))' = f'(g(x)) g'(x)`.
* ML zoo: `σ'(z) = σ(z)(1 − σ(z))`; `tanh' = 1 − tanh²`; `ReLU'(z) = 𝟙[z > 0]` (undefined at 0, frameworks use 0);
  softplus `ln(1+e^z)` has derivative `σ(z)`; `(z²)' = 2z`, so MSE gradients are linear in the error.
* **Central difference**: `(f(x+h) − f(x−h))/(2h)` has error `O(h²)` versus `O(h)` for the forward difference.

## Worked example by hand

`σ(z) = (1 + e^(−z))^(−1)`. Chain rule: `σ' = −(1 + e^(−z))^(−2) · (−e^(−z)) = e^(−z)/(1 + e^(−z))² = σ(1 − σ)`.
At `z = 0`: `0.5 × 0.5 = 0.25`, the steepest point. At `z = 5`: `σ ≈ 0.9933`, `σ' ≈ 0.0066`: **saturation**, the cause of
vanishing gradients in deep sigmoid nets.

```python run
import numpy as np
sig = lambda z: 1 / (1 + np.exp(-z))
def central(f, x, h=1e-5):
    return (f(x + h) - f(x - h)) / (2 * h)
for z in [0.0, 2.0, 5.0]:
    print(f"z={z}: analytic {sig(z) * (1 - sig(z)):.6f}  numeric {central(sig, z):.6f}")
f = lambda x: x ** 2
for h in [1e-1, 1e-2, 1e-3]:
    fwd = (f(3 + h) - f(3)) / h
    print(f"h={h}: forward {fwd:.6f}  central {central(f, 3.0, h):.6f}")
softplus = lambda z: np.log1p(np.exp(z))
print("softplus' (1.0) = sigmoid(1.0):", round(float(central(softplus, 1.0)), 6), round(float(sig(1.0)), 6))
# too small h: rounding error takes over
print("h=1e-13 central for x^2 at 3:", round(float(central(f, 3.0, 1e-13)), 4))
```

The last line shows the trade-off: truncation error shrinks with `h`, rounding error grows like `eps/h`. `h ≈ 1e-5` is a good default for central differences in float64.

## Where it is used in ML/AI

* Gradient descent needs derivatives of the loss ([gradient descent in AI 1](/learn/ml-foundations/04-linear-regression/02-gradient-descent)).
* Activation choice is about derivatives: sigmoid saturates (max 0.25), ReLU passes 1.
* Gradient checking with central differences is how you unit-test a hand-written backward pass.

## Exercise: derivatives by hand, checked numerically

Let `f(x) = x³ − 2x + ln(x)`. Print `f'(2)` computed from your formula, then the central-difference estimate, both to 4 decimals.

```python exercise id=deriv
import math
f = lambda x: x ** 3 - 2 * x + math.log(x)
# TODO: analytic f'(x) and a central difference at x = 2
print(0)
print(0)
```

```text expect id=deriv
10.5000
10.5000
```

```python solution id=deriv
import math
f = lambda x: x ** 3 - 2 * x + math.log(x)
df = lambda x: 3 * x ** 2 - 2 + 1 / x
h = 1e-5
print(f"{df(2):.4f}")
print(f"{(f(2 + h) - f(2 - h)) / (2 * h):.4f}")
```

By hand: `3·4 − 2 + 0.5 = 10.5`.

## Interview check

**Q: Derive the derivative of the sigmoid.**
> `σ' = e^(−z)/(1+e^(−z))² = σ(z)(1−σ(z))`; it peaks at 0.25 at `z = 0` and goes to 0 in both tails.

**Q: Why central differences for gradient checking?**
> Error `O(h²)` instead of `O(h)`; with `h ≈ 1e-5` in float64 you get about 10 correct digits. Compare with relative error `|a − n|/max(|a|, |n|)`.

**Q: Is ReLU differentiable? How do frameworks handle 0?**
> Not at 0 (left slope 0, right slope 1); frameworks pick a subgradient, usually 0. It almost never matters because exact zeros are rare.

**Q: Why can a too-small `h` break numerical derivatives?**
> `f(x+h) − f(x−h)` subtracts nearly equal numbers, losing digits (catastrophic cancellation); the rounding error scales like `eps/h`.

**Q: Differentiable vs continuous?**
> Differentiable implies continuous; `|x|` is continuous but not differentiable at 0.
