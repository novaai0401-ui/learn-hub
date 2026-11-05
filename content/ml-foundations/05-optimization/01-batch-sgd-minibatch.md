---
title: Batch, stochastic and mini-batch gradient descent
description: How much data each step sees, the noise-speed trade-off, epochs and iterations, shuffling, and why mini-batches won.
minutes: 14
objectives:
  - Implement batch, stochastic and mini-batch GD
  - Explain epochs, iterations and batch size
  - Reason about gradient noise and the batch size trade-off
---

## Explain it like I'm 10

Gradient descent needs a hint about which way is downhill, and that hint comes from looking at examples. The question: how many examples do you look at before each step?

Story: you want to know which crisps your class likes, to adjust the snack order. Ask all 30 children before every change (accurate but slow), ask one child each time (fast but wobbly; one child might be odd), or ask a group of 5 (fairly accurate and quick). Machine learning almost always uses the group idea, a **mini-batch**, partly because computer chips handle a group at once very well.

Tiny example: 1,000 examples in batches of 64 gives 16 steps per pass (the last batch is smaller). Three passes is 48 steps.

Bigger batches give steadier hints but fewer steps, so people often raise the learning rate with the batch size, up to a point.

Words to know:

- **Batch gradient descent**: every example for each step.
- **Stochastic gradient descent (SGD)**: one random example per step; in deep learning it usually means mini-batch.
- **Mini-batch**: a small random group used for one step.
- **Epoch**: one full pass through the training data.
- **Iteration (step)**: one weight update.
- **Shuffling**: mixing the order each epoch.
- **Gradient accumulation**: adding several small batches' hints before one step.
- **Warmup**: ramping the learning rate up gently at the start.

## Three ways to estimate the gradient

| Variant | Examples per step | Steps per epoch | Gradient | Notes |
|---|---|---|---|---|
| **Batch GD** | all n | 1 | exact | smooth, expensive per step, does not fit in memory for big data |
| **Stochastic GD** | 1 | n | very noisy | cheap steps, noise can escape saddles, poor hardware use |
| **Mini-batch GD** | B (32 to 4096) | n / B | noisy, unbiased | vectorizes on GPUs; the default |

An **epoch** is one pass over the training data; an **iteration** (step) is one parameter update.
Shuffle every epoch so batches are not correlated (sorted data gives biased batches). In deep learning
"SGD" almost always means mini-batch SGD.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 512
X = np.column_stack([np.ones(n), rng.normal(size=(n, 2))])
w_true = np.array([1.0, -2.0, 0.5])
y = X @ w_true + rng.normal(0, 0.1, n)

def train(batch, lr, epochs=5, seed=0):
    r = np.random.default_rng(seed)
    w = np.zeros(3); steps = 0
    for _ in range(epochs):
        idx = r.permutation(n)                    # shuffle each epoch
        for s in range(0, n, batch):
            b = idx[s:s + batch]
            g = 2 / len(b) * X[b].T @ (X[b] @ w - y[b])
            w -= lr * g; steps += 1
    return w, steps, np.mean((X @ w - y) ** 2)

for name, B, lr in [("batch", n, 0.5), ("mini-batch", 32, 0.1), ("stochastic", 1, 0.01)]:
    w, steps, loss = train(B, lr)
    print(f"{name:<11} B={B:<4} steps={steps:<5} loss={loss:.4f} w={np.round(w, 2)}")
```

All three reach about the same loss here, because this problem is tiny and well conditioned. Look at
what each one paid for it. Batch GD made 5 updates, each touching all 512 rows: on a dataset of 100
million rows one update would cost a full pass, and you would get very few of them. SGD made 2560 updates
of one row each: cheap, but noisy (note its slightly worse loss and weights) and terrible for hardware,
because a GPU is idle doing one row at a time. Mini-batches get many updates per epoch **and** vectorized
compute.

## The noise trade-off

The mini-batch gradient is an unbiased estimate of the full gradient with variance proportional to
1/B. Some noise helps: it acts as implicit regularization and helps escape sharp minima and saddles.
Large batches give accurate gradients but fewer updates per epoch, and often need the learning rate
scaled up (the **linear scaling rule**, explained below) and can
generalize slightly worse. Memory caps the batch; **gradient accumulation** simulates a larger one by
summing gradients over several micro-batches before stepping.

```python
# Gradient accumulation in PyTorch (static): effective batch = micro_batch * accum
accum = 4
for i, (xb, yb) in enumerate(loader):
    loss = loss_fn(model(xb), yb) / accum      # scale so the sum is an average
    loss.backward()                            # grads accumulate in .grad
    if (i + 1) % accum == 0:
        opt.step(); opt.zero_grad()
```

## The linear scaling rule and its limits

Why multiply the learning rate by k when the batch grows by k (Goyal et al. 2017, ResNet-50 on ImageNet
in one hour)? One SGD step with batch B and rate η moves the weights by `-η · (1/B) Σ gᵢ`. Compare k
small steps of batch B with one big step of batch kB. If the gradient barely changes over those k steps,
the k small steps move by about `-η Σ_{all kB} gᵢ / B`. The one big step moves `-η' Σ gᵢ / (kB)`. They
match when **η' = kη**. Two consequences follow:

* **warmup is needed**: early in training the gradient changes fast, so the "barely changes" assumption
  is false and a large η' diverges. Ramp it up over the first few epochs;
* **it breaks past a critical batch size**: once B is large enough that gradient noise is small,
  doubling B no longer halves the steps needed, and extra data per step is wasted (McCandlish et al.
  2018, "gradient noise scale"). For Adam, a √k scaling is the common heuristic, because Adam's update
  is normalized by the gradient's second moment.

**Gradient accumulation** reaches a large effective batch on small memory. Run k micro-batches, sum their
gradients (dividing each loss by k), and step once. It is mathematically the same as the big batch,
except for BatchNorm statistics, which are still computed per micro-batch.

## Exercise: count the steps

With 1000 examples, batch size 64, and 3 epochs, where the last partial batch is kept, print the number
of steps per epoch and the total number of steps.

```python exercise id=steps
import math
n, B, epochs = 1000, 64, 3
# TODO
print(0, 0)
```

```text expect id=steps
16 48
```
```python solution id=steps
import math
n, B, epochs = 1000, 64, 3
per_epoch = math.ceil(n / B)
print(per_epoch, per_epoch * epochs)
```

## Exercise: a mini-batch iterator

Write a generator `batches(n, B, seed)` that yields index arrays for one shuffled epoch. Print the size
of each batch for n=10, B=4.

```python exercise id=batchiter
import numpy as np
def batches(n, B, seed):
    # TODO: permute 0..n-1 with np.random.default_rng(seed), yield chunks of size B
    yield np.arange(n)
print([len(b) for b in batches(10, 4, 0)])
print(sorted(np.concatenate(list(batches(10, 4, 0))).tolist()) == list(range(10)))
```

```text expect id=batchiter
[4, 4, 2]
True
```
```python solution id=batchiter
import numpy as np
def batches(n, B, seed):
    idx = np.random.default_rng(seed).permutation(n)
    for s in range(0, n, B):
        yield idx[s:s + B]
print([len(b) for b in batches(10, 4, 0)])
print(sorted(np.concatenate(list(batches(10, 4, 0))).tolist()) == list(range(10)))
```

## Interview check

**Q: Batch vs stochastic vs mini-batch gradient descent?**
> Batch uses all data per step (exact, slow, memory heavy). SGD uses one example (noisy, cheap, poor hardware utilization). Mini-batch uses B examples, an unbiased estimate with variance about 1/B that vectorizes well on GPUs; it is the standard.

**Q: How does batch size affect training?**
> Larger batches give less noisy gradients and better throughput but fewer updates per epoch, need a larger learning rate (linear scaling plus warmup), use more memory and can generalize slightly worse. Small batches add regularizing noise but underuse hardware.

**Q: Why shuffle the data each epoch?**
> So mini-batches are i.i.d. samples. Ordered data (by class or time) makes consecutive gradients biased and correlated, causing oscillation or forgetting. For time series you shuffle windows within the training period, never across the split.

**Q: What is gradient accumulation and when do you use it?**
> Running several forward/backward passes and summing gradients before one optimizer step, to emulate a large batch that does not fit in memory. Scale each loss by 1/k. Batch norm statistics still see only the micro-batch.

**Q: Is the mini-batch gradient unbiased?**
> Yes, if examples are sampled uniformly: its expectation equals the full-data gradient. Its variance shrinks as 1/B.
