---
title: Learning rate, batch size and schedules
description: The hyperparameters that matter most in fine-tuning, warmup plus cosine decay implemented, gradient accumulation proven equivalent to a larger batch, and typical values for full fine-tuning, LoRA and DPO.
minutes: 15
objectives:
  - Implement linear warmup with cosine decay
  - Show that gradient accumulation reproduces a large-batch gradient (with correct normalisation)
  - Recall sensible defaults for SFT, LoRA and preference tuning
---

## Explain it like I'm 10

Hyperparameters are the settings you choose before training starts. The most important is the learning rate: how big a step the model takes each time it learns. Batch size is how many examples it looks at before taking a step. A schedule changes the step size over time: start gently, go full speed, then slow down at the end.

Think of riding a bike down to a park. You start slowly while you find your balance (warmup), pedal steadily in the middle, and brake gently as you arrive so you stop in the right spot (decay). Pedal too hard and you crash past the park; too softly and you never get there.

Tiny example: you want a batch of 32 but only 8 fit in memory. You look at 4 groups of 8, add up what each group says, and take one step. That equals one step with 32, as long as you divide by the total count across all 4 groups.

Words to know:
- **Hyperparameter**: a setting chosen by you, not learned by the model.
- **Learning rate**: the size of each training step.
- **Batch size**: how many examples are used for one step.
- **Effective batch size**: per-device batch times accumulation steps times number of GPUs.
- **Gradient accumulation**: adding gradients from several small batches before stepping once.
- **Warmup**: slowly raising the learning rate over the first few steps.
- **Cosine decay**: lowering the learning rate smoothly along a curve toward the end.

## What matters, in order

1. **Learning rate**: the most sensitive knob. Too high: loss spikes, forgetting, divergence. Too low: under-fitting.
2. **Number of epochs / steps**: 1 to 3 epochs for SFT; more risks memorising the set.
3. **Effective batch size** = `per_device_batch × gradient_accumulation_steps × num_devices`. Larger batches give
   smoother gradients; with fixed epochs they also mean fewer optimizer steps.
4. **LoRA rank / alpha / targets** (module 5), **max_length**, **warmup**, **weight decay** (0 to 0.1), **gradient
   clipping** (`max_grad_norm=1.0`).

Typical starting points (verify on your eval):

| Method | Learning rate | Notes |
|---|---|---|
| Full fine-tuning (7B) | 1e-5 to 2e-5 | TRL SFTConfig default 2e-5 |
| LoRA / QLoRA SFT | 1e-4 to 2e-4 | adapters start at zero, scaled by α/r |
| DPO full | 5e-7 to 1e-6 | TRL DPOConfig default 1e-6, β = 0.1 |
| DPO with LoRA | ~5e-6 to 1e-5 | |
| GRPO | ~1e-6 | TRL GRPOConfig default 1e-6 |

## Warmup and cosine decay

Adam's early steps use noisy moment estimates; a short **warmup** (linear ramp over the first 1 to 5 % of steps)
avoids a destructive first update. **Cosine decay** then lowers the rate smoothly to (near) zero, which tends to settle
into a better minimum at the end.

```python run
import math

def lr_at(step, total, peak, warmup, min_ratio=0.0):
    if step < warmup:
        return peak * (step + 1) / warmup
    progress = (step - warmup) / max(1, total - warmup)
    return peak * (min_ratio + (1 - min_ratio) * 0.5 * (1 + math.cos(math.pi * progress)))

total, peak, warmup = 100, 2e-4, 5
for s in [0, 2, 4, 5, 25, 50, 75, 99]:
    bar = "#" * int(40 * lr_at(s, total, peak, warmup) / peak)
    print(f"step {s:3d} lr {lr_at(s, total, peak, warmup):.2e} {bar}")
```

## Gradient accumulation

When a batch of 32 does not fit, run 4 micro-batches of 8, **add** their gradients, and step once. The result equals
the 32-example gradient if each micro-batch loss is normalised by the **total** number of loss tokens across all
micro-batches, not by its own count. With per-micro-batch means and unequal token counts (common with variable-length
SFT and masked prompts) naive accumulation weights short micro-batches too heavily; transformers fixed this in late 2024
(normalising by the number of items in the whole accumulated batch).

```python run
import numpy as np
rng = np.random.default_rng(0)
w = rng.normal(size=3)
X = rng.normal(size=(10, 3)); y = rng.normal(size=10)
token_mask = np.array([1, 1, 1, 1, 1, 1, 0, 0, 0, 1], dtype=float)  # "tokens" that carry loss

def grad(Xb, yb, mb, denom):
    r = (Xb @ w - yb) * mb
    return Xb.T @ r / denom            # gradient of sum(mask * 0.5 * r^2) / denom

full = grad(X, y, token_mask, token_mask.sum())
chunks = [slice(0, 5), slice(5, 10)]
correct = sum(grad(X[c], y[c], token_mask[c], token_mask.sum()) for c in chunks)
naive = sum(grad(X[c], y[c], token_mask[c], token_mask[c].sum()) for c in chunks) / len(chunks)
print("full batch      ", np.round(full, 4))
print("accum, global N ", np.round(correct, 4), np.allclose(full, correct))
print("accum, per-chunk", np.round(naive, 4), np.allclose(full, naive))
```

## Exercise: steps in a run

A dataset has 12,000 examples. `per_device_train_batch_size=4`, `gradient_accumulation_steps=8`, 2 GPUs, 3 epochs,
warmup 3 % of total steps (rounded up). Print the effective batch size, optimizer steps per epoch (rounded up), total
steps and warmup steps.

```python exercise id=steps
import math
n, per_dev, accum, gpus, epochs = 12000, 4, 8, 2, 3
# TODO
print(0, 0, 0, 0)
```

```text expect id=steps
64 188 564 17
```

```python solution id=steps
import math
n, per_dev, accum, gpus, epochs = 12000, 4, 8, 2, 3
eff = per_dev * accum * gpus
per_epoch = math.ceil(n / eff)
total = per_epoch * epochs
warm = math.ceil(0.03 * total)
print(eff, per_epoch, total, warm)
```

## Exercise: schedule value

Using `lr_at` above (copy it), print the learning rate at steps 10, 55 and 100 of a 100-step run with peak 1e-4, 10 warmup
steps and `min_ratio=0.1`, formatted with `:.3e`.

```python exercise id=sched
import math
# TODO: define lr_at and print the three values
```

```text expect id=sched
1.000e-04
5.500e-05
1.000e-05
```

```python solution id=sched
import math

def lr_at(step, total, peak, warmup, min_ratio=0.0):
    if step < warmup:
        return peak * (step + 1) / warmup
    progress = (step - warmup) / max(1, total - warmup)
    return peak * (min_ratio + (1 - min_ratio) * 0.5 * (1 + math.cos(math.pi * progress)))

for s in [10, 55, 100]:
    print(f"{lr_at(s, 100, 1e-4, 10, 0.1):.3e}")
```

## Interview check

**Q: Your LoRA run's loss spikes to NaN at step 30. What do you check?**
> Learning rate too high (try halving), missing warmup, gradient clipping off, fp16 overflow (use bf16), bad data rows (very long or empty sequences), and a wrong alpha (huge α/r). Look at grad_norm in the logs right before the spike.

**Q: Why is the LoRA learning rate about 10x the full fine-tuning rate?**
> Only the small adapter moves, it starts at zero, and its update is scaled by α/r. A full-FT rate barely moves it; the base weights are frozen, so the higher rate does not destabilise them.

**Q: Explain gradient accumulation and its pitfall.**
> Sum gradients over several micro-batches before one optimizer step to emulate a larger batch. The pitfall is normalisation: the loss must be divided by the total number of loss tokens across the accumulated batch, otherwise micro-batches with few tokens are over-weighted.

**Q: Does doubling the batch size change what learning rate you should use?**
> Often yes: larger batches give less noisy gradients and fewer steps per epoch, so a somewhat higher learning rate (square-root or linear scaling as heuristics) may be needed, but for fine-tuning just re-tune on the eval.

**Q: Why warmup?**
> Adam's second-moment estimate is unreliable in the first steps, so effective step sizes can be huge; warming up the learning rate prevents an early destructive update, which matters more for pretrained weights you do not want to wreck.
