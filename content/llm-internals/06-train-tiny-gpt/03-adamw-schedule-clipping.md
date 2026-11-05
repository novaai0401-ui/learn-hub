---
title: AdamW, warmup plus cosine, and gradient clipping
description: Implement AdamW with bias correction and decoupled weight decay, the warmup-cosine learning-rate schedule, and global-norm gradient clipping, and see what each one prevents.
minutes: 16
objectives:
  - Implement an AdamW update and explain bias correction and decoupled decay
  - Implement linear warmup followed by cosine decay to a floor
  - Implement global-norm clipping and explain when it fires
---

## Explain it like I'm 10

Once we know which way to nudge each number, we still need good rules for how big each step should be. This lesson covers three.

- **AdamW** is a smart stepper. It remembers which way each number has been moving lately and how bumpy that has been, so each number gets its own sensible step size. It also gently shrinks numbers toward zero every step (weight decay) so none grow too large.
- **Warmup then cosine** is the speed plan. Start slow while things are wobbly, speed up to a top step size, then slowly ease down so the model settles neatly.
- **Gradient clipping** is a speed limit. If one step would be huge because of a weird batch, we keep its direction but shorten it to a safe length.

Analogy: driving a new car. Pull out of the drive gently, cruise on the open road, slow down smoothly as you arrive, and never exceed the limit even on a sudden downhill.

Tiny example: with a speed limit of 1, a step of length 5 is scaled down by 5 to a length of 1, still pointing the same way.

Words to know:
- **Learning rate**: how big each update step is.
- **Momentum**: a running average of recent gradients.
- **Bias correction**: a fix so the running averages are not too small in the first steps.
- **Weight decay**: shrinking weights a little each step; "decoupled" means applied directly to the weights.
- **Global norm**: the overall length of all gradients together.

## Adam, then AdamW

Adam keeps two running averages per parameter: the gradient (momentum, `m`) and its square (`v`):

```text
m = b1 m + (1 - b1) g            v = b2 v + (1 - b2) g^2
m_hat = m / (1 - b1^t)           v_hat = v / (1 - b2^t)          (bias correction: m, v start at 0)
theta -= lr * m_hat / (sqrt(v_hat) + eps)
```

Dividing by `sqrt(v_hat)` gives each parameter its own step size, so rare tokens' embeddings and busy weights
both move at a sensible rate. **AdamW** (Loshchilov and Hutter) applies weight decay *directly* to the weights,
`theta -= lr * wd * theta`, instead of adding `wd * theta` to the gradient, where Adam's normalisation would
cancel most of it. LLM defaults: `b1 = 0.9, b2 = 0.95, eps = 1e-8, wd = 0.1`, with **no decay on biases, norms
and often embeddings** (in our model: decay only 2-D weight matrices).

Memory cost: Adam stores m and v, two extra fp32 copies of every parameter. With fp32 master weights and bf16
weights and grads that is 16 bytes per parameter: the reason ZeRO exists (module 09).

## Warmup and cosine decay

* **Warmup**: at step 0 Adam's `v` estimate is based on one gradient and the model is far from any basin; big
  steps can blow up the loss or saturate attention. Ramp lr linearly over the first few hundred to few thousand
  steps.
* **Cosine decay** to about 10% of peak over the run: high lr explores, low lr settles into a minimum. Recent
  runs also use **WSD** (warmup, stable, decay), which lets you stop or branch at any point.

```python run
import numpy as np
def lr_at(step, total, peak=1e-2, warm=20, floor=0.1):
    if step < warm:
        return peak * (step + 1) / warm
    progress = (step - warm) / max(1, total - warm)
    return floor * peak + (1 - floor) * peak * 0.5 * (1 + np.cos(np.pi * progress))
for s in (0, 9, 19, 20, 60, 110, 160, 199):
    print(f"step {s:>3}: lr {lr_at(s, 200):.5f}")
```

## Gradient clipping

Compute the **global** L2 norm over all parameter gradients; if it exceeds `max_norm` (1.0 is standard), scale
every gradient by `max_norm / norm`. The direction is kept, only the step length is capped. It protects against
rare loss spikes (a bad batch, an attention logit blow-up). Logging the pre-clip grad norm is one of the best
health signals in a training run: steadily rising norms often precede divergence.

```python run
import numpy as np
grads = {"w1": np.array([3.0, 4.0]), "w2": np.array([[12.0]])}
norm = np.sqrt(sum((g ** 2).sum() for g in grads.values()))
scale = min(1.0, 1.0 / (norm + 1e-6))
clipped = {k: g * scale for k, g in grads.items()}
print("global norm:", round(float(norm), 4), "scale:", round(scale, 4))
print("clipped norm:", round(float(np.sqrt(sum((g ** 2).sum() for g in clipped.values()))), 4))
```

## PyTorch equivalents (static)

```python
decay = [p for n, p in model.named_parameters() if p.dim() >= 2]
no_decay = [p for n, p in model.named_parameters() if p.dim() < 2]
opt = torch.optim.AdamW([{"params": decay, "weight_decay": 0.1},
                         {"params": no_decay, "weight_decay": 0.0}],
                        lr=6e-4, betas=(0.9, 0.95), eps=1e-8, fused=True)
for g in opt.param_groups: g["lr"] = lr_at(step, total)          # schedule set by hand, as in nanoGPT
norm = torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)    # returns the pre-clip norm: log it
opt.step(); opt.zero_grad(set_to_none=True)
```

## Exercise: one AdamW step

Implement two AdamW steps on `theta` with the given gradients, lr = 0.1, b1 = 0.9, b2 = 0.95, eps = 1e-8,
wd = 0.1 (decoupled, applied before the Adam update as in the setup's `train`). Print theta after each step
to 6 dp.

```python exercise id=adamw
import numpy as np
theta = np.array([1.0, -2.0]); m = np.zeros(2); v = np.zeros(2)
lr, b1, b2, eps, wd = 0.1, 0.9, 0.95, 1e-8, 0.1
for t, g in enumerate([np.array([0.5, -1.0]), np.array([0.1, 0.3])], start=1):
    # TODO: update m, v, bias-correct, decay, step
    print(np.round(theta, 6))
```

```text expect id=adamw
[ 0.89 -1.88]
[ 0.799847 -1.817959]
```

```python solution id=adamw
import numpy as np
theta = np.array([1.0, -2.0]); m = np.zeros(2); v = np.zeros(2)
lr, b1, b2, eps, wd = 0.1, 0.9, 0.95, 1e-8, 0.1
for t, g in enumerate([np.array([0.5, -1.0]), np.array([0.1, 0.3])], start=1):
    m = b1 * m + (1 - b1) * g; v = b2 * v + (1 - b2) * g * g
    mh = m / (1 - b1 ** t); vh = v / (1 - b2 ** t)
    theta = theta - lr * wd * theta
    theta = theta - lr * mh / (np.sqrt(vh) + eps)
    print(np.round(theta, 6))
```

Check step 1 by hand: bias-corrected `m_hat = g` and `v_hat = g^2`, so the Adam step is exactly `lr * sign(g)`
= 0.1. Decay first: 1.0 -> 0.99, then 0.99 - 0.1 = 0.89; and -2.0 -> -1.98, then -1.98 + 0.1 = -1.88.

## Exercise: schedule values

Using the `lr_at` above with peak 3e-4, warm = 100, total = 1000, floor 0.1, print the lr at steps 0, 99, 100,
550 and 999 in `f"{x:.3e}"` format.

```python exercise id=sched
import numpy as np
def lr_at(step, total, peak, warm, floor=0.1):
    # TODO
    return 0.0
for s in (0, 99, 100, 550, 999):
    print(f"{lr_at(s, 1000, 3e-4, 100):.3e}")
```

```text expect id=sched
3.000e-06
3.000e-04
3.000e-04
1.650e-04
3.000e-05
```

```python solution id=sched
import numpy as np
def lr_at(step, total, peak, warm, floor=0.1):
    if step < warm:
        return peak * (step + 1) / warm
    progress = (step - warm) / max(1, total - warm)
    return floor * peak + (1 - floor) * peak * 0.5 * (1 + np.cos(np.pi * progress))
for s in (0, 99, 100, 550, 999):
    print(f"{lr_at(s, 1000, 3e-4, 100):.3e}")
```

Step 550 is the midpoint of the decay, so lr = 0.1p + 0.9p x 0.5 = 0.55p = 1.650e-04.

## Interview check

**Q: What is the difference between Adam with L2 and AdamW?**
> Adam+L2 adds wd*theta to the gradient, which then gets divided by sqrt(v), so heavily-updated weights are barely regularised. AdamW decouples decay, shrinking weights directly by lr*wd*theta, which regularises uniformly and tunes independently of lr.

**Q: Why bias correction?**
> m and v start at zero, so early averages are biased toward zero (v especially, with b2 near 1). Dividing by 1 - b^t corrects this; without it the first steps would be wrongly sized.

**Q: Why do LLMs use learning-rate warmup?**
> Early on Adam's second-moment estimates are noisy and the network is in a sharp region; full-size steps can cause loss spikes or divergence. Warmup lets statistics settle and the model reach a smoother region first.

**Q: What does gradient clipping protect against and what does it not fix?**
> It caps the step size when a rare batch produces a huge gradient, preventing a single update from wrecking the weights. It does not fix a too-high learning rate or a systematically unstable architecture; persistent clipping is a symptom to investigate.

**Q: How much optimizer memory does Adam need for a 7B model?**
> m and v in fp32 are 8 bytes per parameter (56 GB), plus fp32 master weights (28 GB), plus bf16 weights and grads (28 GB): about 16 bytes per parameter, 112 GB, before activations. That is why it is sharded across GPUs.
