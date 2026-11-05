---
title: Batch normalization and layer normalization
description: Batch norm and layer norm implemented forward and with running statistics, which axis each normalizes over, train vs eval behaviour, RMSNorm, and why transformers use layer norm.
minutes: 16
objectives:
  - Implement batch norm with running statistics and layer norm
  - Explain which axis each normalizes and why it matters
  - Explain pre-norm vs post-norm and RMSNorm
---

## Explain it like I'm 10

Normalization layers keep numbers flowing through a network at a sensible size, making training faster and steadier. The two big ones differ only in **which numbers** they compare.

Story: a teacher's table of test scores, one row per student, one column per subject.

- **Batch norm** adjusts each subject column using the class: "how did you do in maths compared with today's class?" It needs a group to compare with, so when testing one student later it uses averages remembered from training.
- **Layer norm** adjusts each student's row on its own: "how was your maths compared with your other subjects?" It never needs other students, so it behaves the same in training and real use. That is why transformers use it.

Afterwards, two learnable knobs stretch and shift the result again, in case the network wants a different scale.

Tiny example: 3 students, 2 subjects: (1, 10), (2, 20), (3, 30). Batch-norm averages are per subject: 2 and 20. Layer-norm averages are per student: 5.5, 11 and 16.5.

Words to know:

- **Normalize**: shift to average zero, scale to typical size one.
- **Running statistics**: averages remembered for test time.
- **Gamma and beta**: the learned stretch and shift.
- **RMSNorm**: a cheaper layer norm that only rescales.
- **Pre-norm / post-norm**: normalizing before a block, or after adding its output back.
- **Epsilon**: a tiny number preventing division by zero.

## The operation

Both normalize activations to zero mean and unit variance, then apply a learned scale γ and shift β so
the network can undo it if useful: `y = γ · (x - μ) / √(σ² + ε) + β`.

The difference is **which axis** the statistics come from, for activations of shape (batch, features):

| | statistics over | depends on batch? | train vs eval |
|---|---|---|---|
| **BatchNorm** | the batch, per feature (axis 0) | yes | train uses batch stats and updates running averages; eval uses the running averages |
| **LayerNorm** | the features, per example (axis -1) | no | identical in train and eval |
| RMSNorm | features, scale only by `√mean(x²)`, no mean subtraction, no β | no | identical |
| GroupNorm | groups of channels, per example | no | identical |

```python run
import numpy as np
class BatchNorm1d:
    def __init__(self, d, momentum=0.1, eps=1e-5):
        self.g, self.b = np.ones(d), np.zeros(d)
        self.rm, self.rv = np.zeros(d), np.ones(d); self.mom, self.eps = momentum, eps
        self.training = True
    def __call__(self, x):
        if self.training:
            mu, var = x.mean(0), x.var(0)
            n = x.shape[0]
            self.rm = (1 - self.mom) * self.rm + self.mom * mu
            self.rv = (1 - self.mom) * self.rv + self.mom * var * n / (n - 1)   # unbiased, like PyTorch
        else:
            mu, var = self.rm, self.rv
        return self.g * (x - mu) / np.sqrt(var + self.eps) + self.b

def layer_norm(x, g=1.0, b=0.0, eps=1e-5):
    mu = x.mean(-1, keepdims=True); var = x.var(-1, keepdims=True)
    return g * (x - mu) / np.sqrt(var + eps) + b
def rms_norm(x, g=1.0, eps=1e-6):
    return g * x / np.sqrt((x ** 2).mean(-1, keepdims=True) + eps)

rng = np.random.default_rng(0)
x = rng.normal(5.0, 3.0, size=(64, 4))
bn = BatchNorm1d(4)
y = bn(x)
print("BN train: per-feature mean", np.round(y.mean(0), 4), " std", np.round(y.std(0), 3))
for _ in range(200):
    bn(rng.normal(5.0, 3.0, size=(64, 4)))
bn.training = False
print("running mean after 200 batches:", np.round(bn.rm, 2), " running var:", np.round(bn.rv, 2))
one = np.array([[5.0, 5.0, 5.0, 5.0]])
print("BN eval on a single example works:", np.round(bn(one), 3))
ln = layer_norm(x)
print("LN: per-example mean of row 0", round(float(ln[0].mean()), 4), " std", round(float(ln[0].std()), 3))
print("RMSNorm row 0 rms:", round(float(np.sqrt((rms_norm(x)[0] ** 2).mean())), 3))
```

## Why batch norm helps, and where it hurts

It allows higher learning rates, reduces sensitivity to initialization and adds mild regularization
(batch statistics are noisy). The original "internal covariate shift" explanation is disputed; the
better-supported view is that it smooths the loss landscape. It hurts with **small batches** (noisy
statistics), when train and eval batches differ (the classic "works in training, garbage in eval"
bug, often a forgotten `model.eval()` or running stats computed on a different distribution), and in
sequence models with variable lengths. In distributed training you need SyncBatchNorm.

## Why transformers use layer norm

LayerNorm is per token, so it does not depend on batch size or on other sequences, behaves the same in
training and inference, and works with any sequence length. Modern LLMs use **pre-norm**
(`x + f(LN(x))`), which keeps a clean residual path and trains stably without long warmup, unlike the
original post-norm (`LN(x + f(x))`), and often **RMSNorm** (LLaMA), which is cheaper and works as well.

```python
# PyTorch (static)
import torch.nn as nn
nn.BatchNorm1d(256)          # (N, C) or (N, C, L); BatchNorm2d for (N, C, H, W) images
nn.LayerNorm(768)            # normalizes over the last dimension
nn.RMSNorm(768)              # available since PyTorch 2.4
```

## Exercise: layer norm by hand

Apply layer norm (γ=1, β=0, ε=0) to the row and print it rounded to 4.

```python exercise id=layernorm
import numpy as np
x = np.array([1.0, 2.0, 3.0, 6.0])
# TODO
print(np.round(x, 4))
```

```text expect id=layernorm
[-1.069  -0.5345  0.      1.6036]
```
```python solution id=layernorm
import numpy as np
x = np.array([1.0, 2.0, 3.0, 6.0])
print(np.round((x - x.mean()) / x.std(), 4))
```

## Exercise: which axis?

For activations of shape (batch=3, features=2), print the batch-norm means (one per feature) and the
layer-norm means (one per example) of `x`, before normalization.

```python exercise id=axis
import numpy as np
x = np.array([[1.0, 10.0], [2.0, 20.0], [3.0, 30.0]])
# TODO
print([], [])
```

```text expect id=axis
[2.0, 20.0] [5.5, 11.0, 16.5]
```
```python solution id=axis
import numpy as np
x = np.array([[1.0, 10.0], [2.0, 20.0], [3.0, 30.0]])
print(x.mean(0).tolist(), x.mean(1).tolist())
```

## Interview check

**Q: Batch norm vs layer norm?**
> Batch norm normalizes each feature using statistics across the batch and keeps running averages for inference, so it depends on batch size and behaves differently in train and eval. Layer norm normalizes each example across its features, independent of the batch and identical at train and test. CNNs typically use batch norm; transformers and RNNs use layer norm.

**Q: Why does batch norm behave differently at inference?**
> At inference you may have a single example, and predictions must not depend on other examples in the batch, so it uses running estimates of mean and variance collected during training instead of batch statistics.

**Q: Why the learnable γ and β?**
> Forcing zero mean and unit variance could limit what a layer can represent (for example a sigmoid stuck in its linear region). γ and β let the network learn any scale and shift, including undoing the normalization.

**Q: Pre-norm vs post-norm transformers?**
> Post-norm applies LayerNorm after the residual addition (original Transformer): strong performance but gradients near the output are large at init, requiring warmup. Pre-norm normalizes the input to each sublayer and leaves the residual stream untouched, so it trains stably at depth; most LLMs use pre-norm, often with RMSNorm.

**Q: Your model works in training mode but gives poor results in eval mode. Why?**
> Commonly batch norm running statistics: they were computed on a different distribution, with a tiny batch size, or the momentum left them stale; or you evaluate a fine-tuned model whose BN stats were frozen/unfrozen inconsistently. Check model.eval(), recompute statistics on representative data, or switch to GroupNorm/LayerNorm.
