---
title: Learning rates and schedules
description: Finding a good learning rate, step decay, exponential, cosine annealing, linear warmup, one-cycle, and gradient clipping, each implemented.
minutes: 14
objectives:
  - Implement step, cosine and warmup schedules
  - Explain why transformers need warmup
  - Use a learning-rate range test and gradient clipping
---

## Explain it like I'm 10

The learning rate is the size of each learning step, and it is the most important setting to get right. A **schedule** changes it during training instead of keeping it fixed.

Think of parking a car: drive fast to reach the car park, then slow down to stop neatly in the space. Full speed all the way and you overshoot. Schedules do the same: big steps early, small steps late.

**Warmup** is starting gently on a frosty morning: at the beginning everything is random, and one huge step can send the model somewhere it never recovers from.

**Gradient clipping** is a speed limiter: if a step would be dangerously large, shrink it to a safe size but keep its direction.

Tiny example: warm up over 4 steps (0.25, 0.5, 0.75, 1.0), then shrink evenly to 0 by step 12.

Words to know:

- **Schedule**: a plan for the learning rate over time.
- **Step decay**: cut the rate by a fixed factor every so often.
- **Cosine annealing**: lower the rate along a smooth half-wave curve.
- **Warmup**: start tiny and ramp up.
- **One-cycle**: rise to a peak, then fall below the start.
- **LR range test**: try rising rates to find where the loss blows up, then pick well below that.
- **Gradient clipping**: capping the overall gradient size.

## The most important hyperparameter

If you can tune one thing, tune the learning rate. A good recipe: try values on a log scale
(1e-4, 3e-4, 1e-3, 3e-3...), or run an **LR range test** (increase the LR exponentially over a few
hundred steps, plot loss vs LR, pick a value about 10x below where the loss blows up).

A **schedule** changes the LR over training: big steps early to make progress, small steps late to
settle into a minimum instead of bouncing around it.

| Schedule | Formula at step t of T |
|---|---|
| constant | `η₀` |
| step decay | `η₀ · γ^floor(t / k)` (e.g. x0.1 every 30 epochs) |
| exponential | `η₀ · γᵗ` |
| **cosine annealing** | `η_min + 0.5 (η₀ - η_min)(1 + cos(π t / T))` |
| **linear warmup** | `η₀ · t / W` for the first W steps |
| warmup + cosine | the standard for LLM training |
| one-cycle | warm up to a max, then anneal below the start |
| reduce on plateau | divide by 10 when validation loss stops improving |

```python run
import math
def step_decay(t, lr0=0.1, gamma=0.5, every=30): return lr0 * gamma ** (t // every)
def cosine(t, T, lr0=0.1, lr_min=0.0): return lr_min + 0.5 * (lr0 - lr_min) * (1 + math.cos(math.pi * t / T))
def warmup_cosine(t, T, W, lr0=0.1):
    if t < W: return lr0 * (t + 1) / W
    return cosine(t - W, T - W, lr0)
T = 100
for t in [0, 5, 9, 10, 30, 50, 75, 99]:
    print(f"t={t:3d}  step {step_decay(t):.4f}  cosine {cosine(t, T):.4f}  warmup+cos {warmup_cosine(t, T, 10):.4f}")
```

## Why warmup

At the start, weights are random, gradients are large and Adam's second-moment estimate is based on
very few samples, so a full-size step can push the model into a bad region (or NaN) it never recovers
from. Warmup ramps the LR over the first few hundred or thousand steps. It is essential for
transformers and for large-batch training.

## Gradient clipping

Clip the global gradient norm to a maximum (often 1.0): if `|g| > c`, rescale `g ← g · c/|g|`. It
keeps the direction and caps the step, protecting against rare exploding-gradient spikes (RNNs, LLM
training).

```python run
import numpy as np
def clip_by_global_norm(grads, max_norm):
    total = np.sqrt(sum(float((g ** 2).sum()) for g in grads))
    scale = min(1.0, max_norm / (total + 1e-6))
    return [g * scale for g in grads], total
grads = [np.array([3.0, 4.0]), np.array([12.0])]      # global norm 13
clipped, norm = clip_by_global_norm(grads, 1.0)
print("norm before:", norm, " after:", round(float(np.sqrt(sum((g**2).sum() for g in clipped))), 4))
print("direction kept:", np.round(np.concatenate(clipped) * 13, 3))
```

## In PyTorch (static)

```python
from torch.optim.lr_scheduler import CosineAnnealingLR, LambdaLR, OneCycleLR, ReduceLROnPlateau
sched = CosineAnnealingLR(opt, T_max=total_steps)
sched = OneCycleLR(opt, max_lr=1e-3, total_steps=total_steps)
warm = 1000
sched = LambdaLR(opt, lambda s: min(1.0, (s + 1) / warm) * 0.5 * (1 + math.cos(math.pi * min(1.0, s / total_steps))))
for batch in loader:
    loss = ...; opt.zero_grad(); loss.backward()
    torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
    opt.step(); sched.step()          # step the scheduler AFTER the optimizer
# ReduceLROnPlateau is stepped with a metric: sched.step(val_loss)
```

## Exercise: warmup then linear decay

Implement `lr(t)` that warms up linearly from `lr0/W` at t=0 to `lr0` at t=W-1, then decays linearly to
0 at t=T. Use lr0=1.0, W=4, T=12. Print the schedule for t=0..12 rounded to 3 decimals.

```python exercise id=warmlin
lr0, W, T = 1.0, 4, 12
def lr(t):
    # TODO
    return lr0
print([round(lr(t), 3) for t in range(T + 1)])
```

```text expect id=warmlin
[0.25, 0.5, 0.75, 1.0, 1.0, 0.875, 0.75, 0.625, 0.5, 0.375, 0.25, 0.125, 0.0]
```
```python solution id=warmlin
lr0, W, T = 1.0, 4, 12
def lr(t):
    if t < W:
        return lr0 * (t + 1) / W
    return lr0 * (T - t) / (T - W)
print([round(lr(t), 3) for t in range(T + 1)])
```

Note the jump: t=3 gives 1.0 from warmup and t=4 gives 1.0 from decay, then 0.875, 0.75 and so on down to 0.

## Interview check

**Q: Your training loss plateaus early and stays flat. What do you try?**
> Check the LR first: too low gives slow progress, too high gives a noisy plateau. Run an LR range test, add a schedule or warmup, check data and labels, check for dead ReLUs or saturated activations, and verify the model can overfit a single batch.

**Q: Why use a learning-rate schedule?**
> Large steps early make fast progress, but with a constant LR the noisy SGD iterate bounces around the minimum at a level proportional to the LR. Decaying it lets the model settle into a lower loss. Cosine and step decay are standard; warmup protects the early phase.

**Q: Why do transformers need warmup?**
> Early gradients are large and Adam's second-moment estimates are unreliable, and post-LayerNorm transformers in particular have large gradients near the output at initialization. A small initial LR avoids divergence; once statistics settle, the full LR is safe.

**Q: What does gradient clipping do and not do?**
> It rescales the gradient when its global norm exceeds a threshold, preserving direction and bounding the step size. It prevents exploding-gradient spikes but does not fix vanishing gradients, and constant clipping can hide a too-high LR.

**Q: How should the learning rate change when you double the batch size?**
> Roughly double it for SGD (linear scaling rule) with warmup, or scale by √2 for Adam as a common heuristic. Beyond a critical batch size the returns diminish and you must re-tune.
