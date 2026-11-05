---
title: Gradient descent and its variants, with convergence maths
description: GD convergence on quadratics, the 2/L step-size limit and condition number, SGD noise, momentum and Nesterov as dynamical systems, AdaGrad, RMSProp and Adam with bias correction derived, and AdamW's decoupled decay.
minutes: 18
objectives:
  - Derive the stable learning-rate range and convergence rate of GD on a quadratic
  - Explain momentum and Adam mathematically, including bias correction
  - Compare optimizers on an ill-conditioned problem
---

AI 1 builds these optimizers in [momentum, RMSProp, Adam](/learn/ml-foundations/05-optimization/02-momentum-rmsprop-adam); here we prove why they behave as they do.

## Explain it like I'm 10

You are on a foggy hill and want to reach the bottom. You can only feel the slope under your feet. **Gradient descent**:
take a step downhill, feel again, step again. Big steps are fast but you may jump over the bottom and land higher on the
other side; tiny steps are safe but slow.

* **Momentum**: be like a rolling ball. Keep some of your previous speed, so you zoom along long gentle slopes and do not
  zig-zag so much in narrow valleys.
* **Adam**: give every direction its own step size. Directions where the ground is always steep get smaller steps;
  flat directions get bigger ones.
* **Stochastic** gradient descent: instead of feeling the whole hill, feel just a small random patch (a mini-batch). Cheaper,
  a bit wobbly, and the wobble can even help shake you out of bad spots.

## Formal statements

* **GD**: `w_{t+1} = w_t − η ∇L(w_t)`.
* On a quadratic `L = ½ w^T H w` with eigenvalues `λ_i`, along eigenvector `i`: `w_i ← (1 − ηλ_i) w_i`.
  Converges iff `|1 − ηλ_i| < 1` for all `i` ⇔ `0 < η < 2/λ_max`. Best fixed `η = 2/(λ_max + λ_min)` gives rate `(κ − 1)/(κ + 1)` per step, `κ = λ_max/λ_min`.
* For `L`-smooth convex `f`, `η = 1/L` gives `f(w_t) − f* ≤ L‖w_0 − w*‖²/(2t)`, i.e. `O(1/t)`; with `μ`-strong convexity, linear `O((1 − 1/κ)^t)`.
* **SGD**: unbiased gradient `g_t`, `E[g_t] = ∇L`. Needs decaying `η` (`Σ η = ∞`, `Σ η² < ∞`) to converge exactly; constant `η` hovers in a noise ball of size `∝ η`.
* **Momentum (heavy ball)**: `v ← βv + ∇L`, `w ← w − ηv`. Effective step `η/(1 − β)` on consistent gradients; with tuned `β` the rate improves to about `(√κ − 1)/(√κ + 1)`. **Nesterov** evaluates the gradient at the look-ahead point `w − ηβv`.
* **AdaGrad** `w ← w − η g/√(Σ g²)`; **RMSProp** uses an EMA `s ← ρs + (1−ρ)g²`.
* **Adam**: `m ← β1 m + (1−β1)g`, `v ← β2 v + (1−β2)g²`, `m̂ = m/(1−β1^t)`, `v̂ = v/(1−β2^t)`, `w ← w − η m̂/(√v̂ + ε)`.
  **Bias correction**: with `m_0 = 0`, `E[m_t] = (1 − β1^t)E[g]` (geometric series), so dividing by `1 − β1^t` removes the startup bias.
* **AdamW**: weight decay applied directly `w ← w − ηλw`, not through the gradient (where Adam's per-coordinate scaling would distort L2).

## Worked example by hand

`L = ½(w_1² + 25 w_2²)`: `λ = 1, 25`, `κ = 25`. Stable iff `η < 2/25 = 0.08`. At `η = 0.07`: factors `0.93` and `1 − 1.75 = −0.75`
(oscillating but shrinking). At `η = 0.085` the second factor is `−1.125`: divergence.

Adam bias correction at `t = 1`, `β1 = 0.9`: `m_1 = 0.1 g`, `m̂_1 = 0.1g/0.1 = g` ✓.

```python run
import numpy as np
H = np.diag([1.0, 25.0])
grad = lambda w: H @ w
def run(step_fn, steps=100):
    w, state = np.array([1.0, 1.0]), {}
    for t in range(1, steps + 1):
        w = step_fn(w, grad(w), state, t)
    return 0.5 * w @ H @ w
def gd(eta):
    return lambda w, g, s, t: w - eta * g
def momentum(eta, beta=0.9):
    def f(w, g, s, t):
        s["v"] = beta * s.get("v", 0) + g; return w - eta * s["v"]
    return f
def adam(eta, b1=0.9, b2=0.999, eps=1e-8):
    def f(w, g, s, t):
        s["m"] = b1 * s.get("m", 0) + (1 - b1) * g
        s["v"] = b2 * s.get("v", 0) + (1 - b2) * g * g
        mh, vh = s["m"] / (1 - b1 ** t), s["v"] / (1 - b2 ** t)
        return w - eta * mh / (np.sqrt(vh) + eps)
    return f
for eta in [0.07, 0.085]:
    print(f"GD eta={eta}: loss after 100 steps {run(gd(eta)):.3e}")
print(f"GD best eta=2/(26): {run(gd(2 / 26)):.3e}  rate (k-1)/(k+1) = {24 / 26:.4f}")
print(f"momentum eta=0.02 beta=0.9: {run(momentum(0.02)):.3e}")
print(f"Adam eta=0.1: {run(adam(0.1)):.3e}")
# Adam bias correction: EMA of a constant gradient 1.0 without and with correction
m, b1 = 0.0, 0.9
for t in range(1, 4):
    m = b1 * m + (1 - b1) * 1.0
    print(f"t={t}: raw m {m:.3f}, corrected {m / (1 - b1 ** t):.3f}")
```

## Production code

```python
import torch
opt = torch.optim.AdamW(model.parameters(), lr=3e-4, betas=(0.9, 0.95), weight_decay=0.1)
sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=3e-4, total_steps=10_000)   # warmup + cosine-like decay
torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
```

LLM recipes use AdamW with `β2 ≈ 0.95`, warmup then cosine decay, and clipping at 1.0 ([AdamW, schedule, clipping](/learn/llm-internals/06-train-tiny-gpt/03-adamw-schedule-clipping)).

## Where it is used in ML/AI

* Every training run. The `2/λ_max` limit explains learning-rate blow-ups and the "edge of stability" phenomenon.
* Warmup exists because Adam's `v` estimate is noisy early and curvature is high at initialisation.
* Ill-conditioning (large `κ`) motivates normalisation layers, preconditioning and adaptive methods.

## Exercise: stable learning-rate range

For `L(w) = ½ w^T H w` with `H` below, print `λ_max`, the largest stable learning rate `2/λ_max`, and the optimal fixed `η = 2/(λ_max + λ_min)`, all to 4 decimals.

```python exercise id=lr-range
import numpy as np
H = np.array([[4.0, 1.0], [1.0, 2.0]])
# TODO
print(0)
print(0)
print(0)
```

```text expect id=lr-range
4.4142
0.4531
0.3333
```

```python solution id=lr-range
import numpy as np
H = np.array([[4.0, 1.0], [1.0, 2.0]])
ev = np.linalg.eigvalsh(H)
print(f"{ev.max():.4f}")
print(f"{2 / ev.max():.4f}")
print(f"{2 / (ev.max() + ev.min()):.4f}")
```

By hand: `λ = 3 ± √2 = 4.4142, 1.5858`; `2/4.4142 = 0.4531`; `2/6 = 0.3333`.

## Interview check

**Q: Why does gradient descent diverge if the learning rate is too large?**
> Along the top curvature direction the error is multiplied by `1 − ηλ_max` each step; if `η > 2/λ_max` its magnitude exceeds 1 and grows.

**Q: Why does momentum help on ill-conditioned problems?**
> It accumulates consistent gradient components (along the valley) and cancels oscillating ones (across it), improving the dependence from `κ` to `√κ`.

**Q: Derive Adam's bias correction.**
> `m_t = (1−β1)Σ β1^{t−k} g_k`; if `E[g]` is constant, `E[m_t] = (1−β1^t)E[g]`, so divide by `1 − β1^t`. Same for `v` with `β2`.

**Q: Adam with L2 vs AdamW?**
> L2 in the gradient gets divided by `√v̂`, so heavily updated weights are barely regularised; AdamW decays all weights uniformly by `ηλ`, which generalises better.

**Q: Why does SGD with a constant learning rate not converge exactly?**
> Gradient noise keeps kicking the iterate; it settles in a neighbourhood of size proportional to `η·noise variance`. Decaying the rate shrinks it.
