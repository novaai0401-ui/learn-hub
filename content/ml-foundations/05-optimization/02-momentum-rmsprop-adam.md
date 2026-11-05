---
title: Momentum, RMSProp and Adam
description: Implement SGD with momentum, Nesterov, AdaGrad, RMSProp, Adam and AdamW from scratch, race them on an ill-conditioned valley, and know the PyTorch defaults.
minutes: 20
objectives:
  - Implement momentum, RMSProp and Adam update rules
  - Explain bias correction in Adam
  - Explain why AdamW decouples weight decay
---

## Explain it like I'm 10

Plain gradient descent can be clumsy. These optimizers are smarter ways to take each step, and one of them (AdamW) trains most modern language models.

Picture a long, narrow valley, steep at the sides and gently sloped along its length. A plain walker bounces wall to wall and creeps forward.

- **Momentum**: be a heavy rolling ball. Side-to-side wobbles cancel; the steady forward pull builds speed.
- **RMSProp**: give each direction its own step size: smaller where the ground has been steep, bigger where gentle.
- **Adam**: both at once, plus a fix for the first steps, when its running averages start at zero.
- **AdamW**: shrink weights a little each step, separately from Adam's step resizing.

Tiny example with momentum: start at 5 on "x times x", learning rate 0.1. The ball goes to 4, then 2.3, then 0.31, speeding up.

Where the picture stops working: "smarter" is not always faster. On a simple valley Adam can lose to momentum, because it moves every direction by about the same amount whatever the steepness.

Words to know:

- **Optimizer**: the rule turning gradients into updates.
- **Velocity**: momentum's running total of gradients.
- **Moving average**: an average that slowly forgets old values.
- **Bias correction**: Adam's fix for averages starting at zero.
- **Weight decay**: gently shrinking weights to prevent overfitting.

## The test problem: a long, thin valley

`f(x, y) = 0.5·(x² + 25 y²)`: curvature 1 in x and 25 in y (condition number 25). Plain GD must use a
small LR because of y, and then crawls along x. Every optimizer below is a fix for this.

## The update rules

With gradient `g` at step t:

| Optimizer | State | Update |
|---|---|---|
| SGD | none | `θ -= η g` |
| **Momentum** | velocity v | `v = β v + g`;  `θ -= η v` (β≈0.9) |
| Nesterov | v | gradient evaluated at the look-ahead point `θ - ηβv` |
| AdaGrad | sum of squares s | `s += g²`;  `θ -= η g / (√s + ε)` (LR decays forever) |
| **RMSProp** | EMA of squares s | `s = ρ s + (1-ρ) g²`;  `θ -= η g / (√s + ε)` |
| **Adam** | m, v | `m = β₁m + (1-β₁)g`; `v = β₂v + (1-β₂)g²`; `m̂ = m/(1-β₁ᵗ)`; `v̂ = v/(1-β₂ᵗ)`; `θ -= η m̂/(√v̂ + ε)` |
| **AdamW** | m, v | Adam, plus `θ -= η λ θ` applied **directly**, not through the gradient |

Momentum averages gradients, so oscillating components cancel and consistent ones accumulate (like a
ball rolling downhill). RMSProp divides each coordinate by its recent gradient size, giving
**per-parameter learning rates**: steep directions get smaller steps. Adam is both.

```python run
import numpy as np
H = np.array([1.0, 25.0])
grad = lambda p: H * p
f = lambda p: 0.5 * float((H * p * p).sum())

def sgd(p, lr=0.035, steps=100):
    for _ in range(steps): p = p - lr * grad(p)
    return p
def momentum(p, lr=0.035, beta=0.9, steps=100):
    v = np.zeros_like(p)
    for _ in range(steps):
        v = beta * v + grad(p); p = p - lr * v
    return p
def rmsprop(p, lr=0.1, rho=0.9, eps=1e-8, steps=100):
    s = np.zeros_like(p)
    for _ in range(steps):
        g = grad(p); s = rho * s + (1 - rho) * g * g; p = p - lr * g / (np.sqrt(s) + eps)
    return p
def adam(p, lr=0.1, b1=0.9, b2=0.999, eps=1e-8, steps=100):
    m = np.zeros_like(p); v = np.zeros_like(p)
    for t in range(1, steps + 1):
        g = grad(p)
        m = b1 * m + (1 - b1) * g
        v = b2 * v + (1 - b2) * g * g
        mh = m / (1 - b1 ** t); vh = v / (1 - b2 ** t)
        p = p - lr * mh / (np.sqrt(vh) + eps)
    return p

start = np.array([10.0, 1.0])
for name, opt in [("SGD", sgd), ("Momentum", momentum), ("RMSProp", rmsprop), ("Adam", adam)]:
    p = opt(start.copy())
    print(f"{name:<9} final loss {f(p):.6f}   at {np.round(p, 4)}")
```

Read the result carefully, because it is a classic surprise. Momentum wins this race. RMSProp and Adam
look *worse* than SGD after 100 steps. The reason: dividing by `√v` normalizes the step, so each
coordinate moves by roughly `η` per step whatever the gradient size. Starting at x=10 with η=0.1, Adam
needs about 100 steps just to travel the distance, and near the minimum it keeps hopping by about η
instead of settling. Adaptive methods shine when gradient scales differ by orders of magnitude across
parameters (embeddings, sparse features, deep nets with very different layer scales). They still need an
LR **schedule** to converge precisely. Change the `lr` values in the cell and watch how sensitive each optimizer is: a too-large Adam LR on this problem does not settle at all.

## Adam's bias correction

`m` and `v` start at zero, so early on they are biased towards zero (after step 1, `m = 0.1 g`).
Dividing by `1 - βᵗ` undoes that: at t=1, `m̂ = g` exactly. Without it the first `v` is tiny, the
effective step `m/√v` is distorted, and early training is unstable.

```python run
b1, b2, g = 0.9, 0.999, 2.0
m = (1 - b1) * g; v = (1 - b2) * g * g
print("raw m, v after step 1:", round(m, 4), round(v, 6))
print("corrected:", round(m / (1 - b1), 4), round(v / (1 - b2), 4))
print("first Adam step is about lr * sign(g):", round((m / (1 - b1)) / ((v / (1 - b2)) ** 0.5), 4))
```

## Weight decay: Adam vs AdamW

L2 regularization adds `λθ` to the gradient. For SGD that is the same as shrinking weights. For Adam
it is not: the `λθ` term gets divided by `√v̂`, so weights with large gradients are barely regularized.
**AdamW** (Loshchilov and Hutter) applies the decay directly to the weights, decoupled from the adaptive
scaling. AdamW is the default for transformers.

## In PyTorch (static)

```python
import torch
opt = torch.optim.SGD(model.parameters(), lr=0.1, momentum=0.9, nesterov=True, weight_decay=5e-4)
opt = torch.optim.RMSprop(model.parameters(), lr=1e-3, alpha=0.99)      # alpha is rho
opt = torch.optim.Adam(model.parameters(), lr=1e-3, betas=(0.9, 0.999), eps=1e-8)  # weight_decay=0
opt = torch.optim.AdamW(model.parameters(), lr=3e-4, weight_decay=0.01)  # default weight_decay 0.01
# Common practice: no weight decay on biases and norm weights
decay = [p for n, p in model.named_parameters() if p.ndim >= 2]
no_decay = [p for n, p in model.named_parameters() if p.ndim < 2]
opt = torch.optim.AdamW([{"params": decay, "weight_decay": 0.1},
                         {"params": no_decay, "weight_decay": 0.0}], lr=3e-4)
```

PyTorch's momentum form is `v = μv + g; θ -= ηv` (as above), slightly different from the textbook
`v = μv + ηg`; they are equivalent for a constant LR.

## Exercise: implement momentum

Implement one function that runs `steps` of SGD with momentum on `f(x) = x²` (gradient `2x`), from
`x = 5`, `lr = 0.1`, `beta = 0.9`, using `v = beta*v + g; x -= lr*v`. Print x after 3 steps rounded to 4.

```python exercise id=momentum
def run(steps, lr=0.1, beta=0.9):
    x, v = 5.0, 0.0
    # TODO
    return x
print(round(run(3), 4))
```

```text expect id=momentum
0.31
```
```python solution id=momentum
def run(steps, lr=0.1, beta=0.9):
    x, v = 5.0, 0.0
    for _ in range(steps):
        g = 2 * x
        v = beta * v + g
        x -= lr * v
    return x
print(round(run(3), 4))
```

Check by hand: step 1: g=10, v=10, x=4. Step 2: g=8, v=17, x=2.3. Step 3: g=4.6, v=19.9, x=0.31.

## Exercise: one Adam step

Implement a single Adam step (t=1) for parameters `p` and gradient `g` with lr 0.01. Print the new
parameters rounded to 4 decimals. Hint: with bias correction, the first step is almost `lr * sign(g)`.

```python exercise id=adamstep
import numpy as np
p = np.array([1.0, -2.0, 0.5])
g = np.array([0.3, -4.0, 0.0])
lr, b1, b2, eps = 0.01, 0.9, 0.999, 1e-8
# TODO
print(np.round(p, 4))
```

```text expect id=adamstep
[ 0.99 -1.99  0.5 ]
```
```python solution id=adamstep
import numpy as np
p = np.array([1.0, -2.0, 0.5])
g = np.array([0.3, -4.0, 0.0])
lr, b1, b2, eps = 0.01, 0.9, 0.999, 1e-8
m = (1 - b1) * g; v = (1 - b2) * g * g
mh = m / (1 - b1); vh = v / (1 - b2)
p = p - lr * mh / (np.sqrt(vh) + eps)
print(np.round(p, 4))
```

## Interview check

**Q: Explain Adam.**
> Adam keeps an exponential moving average of gradients (first moment, like momentum) and of squared gradients (second moment, like RMSProp), bias-corrects both because they start at zero, and updates θ -= η m̂/(√v̂ + ε). The result is momentum plus per-parameter step sizes that are roughly invariant to gradient scale. Defaults β₁=0.9, β₂=0.999, ε=1e-8.

**Q: Why does momentum help?**
> It accumulates a velocity, so components of the gradient that keep the same sign add up (faster along shallow valleys) and components that oscillate cancel (damping across steep walls). It effectively increases the step by up to 1/(1-β) in consistent directions.

**Q: Adam vs AdamW?**
> With Adam, L2 regularization enters through the gradient and gets rescaled by 1/√v̂, so it is weaker for parameters with large gradients. AdamW decouples weight decay, shrinking weights directly by ηλθ. It regularizes as intended and is standard for transformers.

**Q: When might SGD with momentum beat Adam?**
> On some vision tasks (ResNets on ImageNet), well-tuned SGD with momentum and a schedule often generalizes slightly better. Adam converges faster with less tuning and dominates for transformers and sparse gradients.

**Q: What does epsilon do in Adam, and why might you change it?**
> It prevents division by zero when v̂ is tiny. In low precision (fp16) the default 1e-8 can underflow; larger values like 1e-6 improve stability and make Adam behave more like momentum SGD for small-gradient parameters.
