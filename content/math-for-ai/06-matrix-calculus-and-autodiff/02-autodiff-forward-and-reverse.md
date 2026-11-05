---
title: Automatic differentiation, forward and reverse mode
description: Symbolic vs numeric vs automatic differentiation, forward mode with dual numbers (JVPs), reverse mode with a tape (VJPs), their costs, memory and checkpointing, and how PyTorch and JAX expose them.
minutes: 18
objectives:
  - Implement forward-mode AD with dual numbers
  - Implement reverse-mode AD with a topologically sorted tape
  - Choose forward vs reverse by the shape of the Jacobian and explain activation memory
---

AI 1 builds a scalar autograd engine in [tiny autograd engine](/learn/ml-foundations/10-neural-networks/03-tiny-autograd-engine). This lesson is the theory: both modes, their costs, and the trade-offs.

## Explain it like I'm 10

There are three ways to find a slope. You could do the algebra on paper (**symbolic**), which gets messy for big formulas.
You could nudge the input and measure (**numeric**), which is slow and a bit inaccurate. Or the computer can carry a
"slope note" alongside every number while it calculates (**automatic differentiation**), which is exact and fast.

* **Forward mode**: every number travels with a little backpack saying "how much I change if the input changes". Each
  step updates both the number and its backpack. Great when there are few inputs.
* **Reverse mode**: first run the calculation and write every step in a notebook (the **tape**). Then read the notebook
  backwards from the answer, passing blame ("you caused this much of the mistake") to each step. One backwards read gives
  the slope for *every* input at once. Neural networks have millions of inputs (weights) and one mistake score, so they use reverse mode.

## Formal statements

* A program is a composition of primitives with known derivatives. AD applies the chain rule to the actual execution trace (exact up to floating point, unlike finite differences; no expression swell, unlike symbolic).
* **Forward mode** computes a Jacobian-vector product `J v` in one pass. **Dual numbers** `a + bε` with `ε² = 0`:
  `f(a + bε) = f(a) + f'(a) b ε`. Full Jacobian of `f: ℝ^n → ℝ^m` costs `n` passes.
* **Reverse mode** computes a vector-Jacobian product `v^T J` in one forward + one backward pass. Gradient of a scalar
  loss costs a small constant (about 2–4×) times the forward pass, independent of `n`. Full Jacobian costs `m` passes.
* Reverse mode must **store intermediate values** (activations) from the forward pass: memory grows with depth × batch.
  **Gradient checkpointing** stores only some layers and recomputes the rest, trading about 33% extra compute for `O(√L)` memory.
* Hessian-vector products: forward-over-reverse (`jvp` of `grad`).

## Worked example by hand: forward mode

`f(x) = x² · sin x` at `x = 2` with dual `2 + 1ε`. `x² = 4 + 4ε`. `sin(2 + ε) = sin 2 + cos 2 · ε ≈ 0.9093 − 0.4161ε`.
Product: real `4 × 0.9093 = 3.6372`; ε-part `4 × (−0.4161) + 4 × 0.9093 = 1.9726` = `f'(2) = 2x sin x + x² cos x`.

```python run
import math
class Dual:
    def __init__(self, a, b=0.0): self.a, self.b = a, b
    def __add__(s, o): o = o if isinstance(o, Dual) else Dual(o); return Dual(s.a + o.a, s.b + o.b)
    def __mul__(s, o): o = o if isinstance(o, Dual) else Dual(o); return Dual(s.a * o.a, s.a * o.b + s.b * o.a)
    __radd__, __rmul__ = __add__, __mul__
def dsin(d): return Dual(math.sin(d.a), math.cos(d.a) * d.b)
x = Dual(2.0, 1.0)
y = x * x * dsin(x)
print("forward mode f, f':", round(y.a, 4), round(y.b, 4))
print("analytic f'(2):   ", round(2 * 2 * math.sin(2) + 4 * math.cos(2), 4))

# reverse mode with a tape
class Var:
    def __init__(self, v, parents=()): self.v, self.parents, self.g = v, parents, 0.0
    def __add__(s, o): return Var(s.v + o.v, [(s, 1.0), (o, 1.0)])
    def __mul__(s, o): return Var(s.v * o.v, [(s, o.v), (o, s.v)])
def vsin(x): return Var(math.sin(x.v), [(x, math.cos(x.v))])
def backward(out):
    order, seen = [], set()
    def topo(n):
        if id(n) in seen: return
        seen.add(id(n))
        for p, _ in n.parents: topo(p)
        order.append(n)
    topo(out); out.g = 1.0
    for n in reversed(order):
        for p, local in n.parents: p.g += local * n.g
a, b = Var(2.0), Var(3.0)
out = a * b + vsin(a * a)          # f(a, b) = ab + sin(a^2)
backward(out)
print("reverse mode grads:", round(a.g, 4), round(b.g, 4))
print("analytic:          ", round(3 + 2 * 2 * math.cos(4), 4), 2.0)
```

## Production code

```python
import torch
x = torch.randn(3, requires_grad=True)
loss = (x ** 2).sum(); loss.backward(); x.grad          # reverse mode
from torch.func import jvp, vjp, grad, jacrev, jacfwd, hessian
jvp(f, (x,), (v,))                                       # forward mode
torch.utils.checkpoint.checkpoint(block, h, use_reentrant=False)   # recompute activations in backward

import jax
jax.grad(f)(x); jax.jvp(f, (x,), (v,)); jax.jacfwd(f); jax.jacrev(f)
```

`jacfwd` is better for "tall" Jacobians (few inputs, many outputs) and `jacrev` for "wide" ones (many inputs, few outputs).

## Where it is used in ML/AI

* Training any network: reverse mode (backprop) over the loss.
* Forward mode for JVPs in sensitivity analysis and for Hessian-vector products (forward-over-reverse).
* Activation memory dominates training memory for long sequences; checkpointing and FlashAttention's recomputation trade FLOPs for memory ([mixed precision and parallelism](/learn/llm-internals/09-pretraining-at-scale/02-mixed-precision-and-parallelism)).

## Exercise: dual numbers for a new primitive

Add `exp` to the `Dual` class (as a function `dexp`) and print `f(1)` and `f'(1)` for `f(x) = x · exp(x)` to 4 decimals.

```python exercise id=dual-exp
import math
class Dual:
    def __init__(self, a, b=0.0): self.a, self.b = a, b
    def __mul__(s, o): o = o if isinstance(o, Dual) else Dual(o); return Dual(s.a * o.a, s.a * o.b + s.b * o.a)
# TODO: def dexp(d): ...
print(0)
print(0)
```

```text expect id=dual-exp
2.7183
5.4366
```

```python solution id=dual-exp
import math
class Dual:
    def __init__(self, a, b=0.0): self.a, self.b = a, b
    def __mul__(s, o): o = o if isinstance(o, Dual) else Dual(o); return Dual(s.a * o.a, s.a * o.b + s.b * o.a)
def dexp(d): return Dual(math.exp(d.a), math.exp(d.a) * d.b)
x = Dual(1.0, 1.0)
y = x * dexp(x)
print(f"{y.a:.4f}")
print(f"{y.b:.4f}")
```

By hand: `f(1) = e ≈ 2.7183`, `f'(x) = (1 + x)e^x`, so `f'(1) = 2e ≈ 5.4366`.

## Exercise: cost of computing a Jacobian

A function has `n = 1_000_000` inputs and `m = 10` outputs. Print how many passes forward mode needs for the full Jacobian, then reverse mode, then the name of the cheaper mode.

```python exercise id=ad-cost
n, m = 1_000_000, 10
# TODO
print(0)
print(0)
print("")
```

```text expect id=ad-cost
1000000
10
reverse
```

```python solution id=ad-cost
n, m = 1_000_000, 10
print(n)
print(m)
print("reverse" if m < n else "forward")
```

## Interview check

**Q: Forward vs reverse mode, when do you use each?**
> Forward costs one pass per input (JVP); reverse costs one pass per output (VJP). With millions of parameters and one scalar loss, reverse mode wins; for few inputs and many outputs, forward wins.

**Q: How is autodiff different from symbolic and numeric differentiation?**
> It differentiates the executed program exactly (to floating-point precision) by applying the chain rule to primitives; no finite-difference truncation error and no symbolic expression blow-up. It also handles control flow.

**Q: Why does training use so much more memory than inference?**
> Reverse mode keeps forward activations to compute local derivatives in the backward pass, plus gradients and optimizer state (Adam keeps two moments per parameter).

**Q: What is gradient checkpointing?**
> Saving only some activations and recomputing the others during backward, cutting memory from `O(L)` to about `O(√L)` for roughly one extra forward pass.

**Q: How do you get a Hessian-vector product with autodiff?**
> Forward-over-reverse: take the JVP of the gradient function in direction `v`, costing a small multiple of one gradient.
