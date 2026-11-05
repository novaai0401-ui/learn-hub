---
title: Initialization and vanishing or exploding gradients
description: Why zero init fails, how activation variance grows or shrinks with depth, Xavier and He initialization derived and measured, and the cures for vanishing and exploding gradients.
minutes: 17
objectives:
  - Explain symmetry breaking and why zero initialization fails
  - Derive Xavier and He scaling from variance preservation
  - Diagnose and fix vanishing and exploding gradients
---

## Explain it like I'm 10

Before a network learns, its weights need starting values. Pick badly and the signal fades to nothing or blows up as it passes through many layers.

Rule one: do not start every weight the same. Identical neurons get identical feedback and stay twins forever, so 100 neurons act like 1. Random starts break the tie.

Rule two: get the size right. Picture whispers down a line of children. If each speaks a bit quieter than they heard, after 20 children there is silence; a bit louder and it becomes shouting. **Xavier** and **He** initialization choose weight sizes so each layer keeps the volume steady; He doubles it for ReLU, which silences about half the signal.

The same fading or exploding happens to gradients flowing backwards. **Residual connections** are a direct telephone line beside the whisper chain: the message always gets through.

Tiny example: if each sigmoid layer passes on at most a quarter of the gradient, after 10 layers a quarter multiplied by itself 10 times survives: under one millionth.

Words to know:

- **Initialization**: choosing starting weights.
- **Symmetry breaking**: making neurons start different.
- **Variance**: the typical spread of values.
- **Xavier / He**: weight-size rules for tanh-like and ReLU layers.
- **Vanishing / exploding gradients**: gradients shrinking to nearly zero or growing huge.
- **Saturation**: an activation gone flat, slope near zero.
- **Gradient clipping**: capping gradient size.

## Symmetry breaking

If every weight starts equal (say 0), every hidden unit computes the same thing and gets the same
gradient, so they stay identical forever: a layer of 100 units behaves like one. Random init breaks the
symmetry. Biases can start at zero.

## The variance argument

For `z = Σᵢ wᵢ xᵢ` over `n_in` inputs with independent zero-mean weights and inputs,
`Var(z) = n_in · Var(w) · Var(x)`. To keep the signal's variance constant from layer to layer we need
`Var(w) = 1 / n_in`. Too big and activations explode exponentially with depth; too small and they
vanish. The same argument applied to gradients in the backward pass gives `1 / n_out`.

* **Xavier/Glorot** (tanh, sigmoid, linear): `Var(w) = 2 / (n_in + n_out)`, a compromise between forward and backward.
* **He/Kaiming** (ReLU): `Var(w) = 2 / n_in`. ReLU zeroes half its inputs, halving the variance, so double it.

```python run
import numpy as np
rng = np.random.default_rng(0)
x = rng.normal(size=(500, 256))
def run(std_fn, act, depth=20):
    a = x
    for _ in range(depth):
        W = rng.normal(0, std_fn(256, 256), (256, 256))
        a = act(a @ W)
    return float(a.std())
relu = lambda z: np.maximum(0, z)
print("ReLU, std 0.01:         ", f"{run(lambda i, o: 0.01, relu):.2e}")
print("ReLU, std 1.0:          ", f"{run(lambda i, o: 1.0, relu):.2e}")
print("ReLU, Xavier:           ", f"{run(lambda i, o: np.sqrt(2 / (i + o)), relu):.2e}")
print("ReLU, He sqrt(2/n_in):  ", f"{run(lambda i, o: np.sqrt(2 / i), relu):.2e}")
print("tanh, Xavier:           ", f"{run(lambda i, o: np.sqrt(2 / (i + o)), np.tanh):.2e}")
```

After 20 layers: a tiny std collapses the signal to about zero, std 1 explodes it, Xavier with ReLU
halves the *variance* at every layer (a slow vanish, about 0.7x in std per layer), and He keeps it near its starting scale.

## Vanishing and exploding gradients

Backprop multiplies one local Jacobian per layer. If their typical gain is below 1 the gradient shrinks
exponentially (early layers stop learning); above 1 it grows exponentially (NaNs, wild updates).

Causes: saturating activations (sigmoid's derivative is at most 0.25), bad init, deep plain stacks, and
recurrence (an RNN multiplies by the same matrix at every time step).

| Problem | Fixes |
|---|---|
| vanishing | ReLU/GELU, He init, **residual connections** (`x + f(x)` gives a gradient path with gain 1), batch/layer norm, LSTM/GRU gates for RNNs |
| exploding | gradient clipping, lower LR, proper init, normalization |

```python run
import numpy as np
rng = np.random.default_rng(1)
def grad_norms(act, dact, residual, depth=30, width=64):
    x = rng.normal(size=(32, width))
    Ws = [rng.normal(0, np.sqrt(1 / width), (width, width)) for _ in range(depth)]
    hs, zs = [x], []
    for W in Ws:
        z = hs[-1] @ W; zs.append(z)
        hs.append(hs[-1] + act(z) if residual else act(z))
    g = np.ones_like(hs[-1]); norms = []
    for W, z in zip(reversed(Ws), reversed(zs)):
        local = (g * dact(z)) @ W.T
        g = g + local if residual else local
        norms.append(np.linalg.norm(g))
    return norms[-1] / norms[0]
sig = lambda z: 1 / (1 + np.exp(-z)); dsig = lambda z: sig(z) * (1 - sig(z))
print("sigmoid plain, grad at layer 1 / grad at layer 30:", f"{grad_norms(sig, dsig, False):.2e}")
print("tanh plain:                                       ", f"{grad_norms(np.tanh, lambda z: 1 - np.tanh(z)**2, False):.2e}")
print("sigmoid with residual connections:                ", f"{grad_norms(sig, dsig, True):.2e}")
```

The plain sigmoid stack shrinks the gradient by many orders of magnitude; the residual version keeps it
alive. This is exactly why ResNets and transformers are built from residual blocks.

## In PyTorch (static)

```python
import torch.nn as nn
layer = nn.Linear(256, 256)              # default: kaiming_uniform_ with a=sqrt(5), i.e. U(-1/sqrt(in), 1/sqrt(in))
nn.init.kaiming_normal_(layer.weight, nonlinearity="relu")   # He
nn.init.xavier_uniform_(layer.weight)                        # Glorot
nn.init.zeros_(layer.bias)
# GPT-2 style: normal(0, 0.02), and residual projections scaled by 1/sqrt(2 * n_layers)
```

## Exercise: He and Xavier standard deviations

For a layer with 512 inputs and 128 outputs, print the He std `sqrt(2/n_in)` and the Xavier normal std
`sqrt(2/(n_in+n_out))`, rounded to 4.

```python exercise id=initstd
import math
n_in, n_out = 512, 128
# TODO
print(0.0, 0.0)
```

```text expect id=initstd
0.0625 0.0559
```
```python solution id=initstd
import math
n_in, n_out = 512, 128
print(round(math.sqrt(2 / n_in), 4), round(math.sqrt(2 / (n_in + n_out)), 4))
```

## Exercise: gradient through a sigmoid stack

The best case for sigmoid is a derivative of 0.25 per layer. Print the largest factor by which a
gradient can survive 10 sigmoid layers with unit weights, in scientific notation with 2 decimals.

```python exercise id=sigstack
# TODO
print(f"{0.0:.2e}")
```

```text expect id=sigstack
9.54e-07
```
```python solution id=sigstack
print(f"{0.25 ** 10:.2e}")
```

## Interview check

**Q: Why can't you initialize all weights to zero?**
> All units in a layer would compute identical outputs and receive identical gradients, so they remain identical (symmetry is never broken) and the layer has the capacity of a single unit. Random init breaks symmetry; biases may be zero.

**Q: Derive He initialization.**
> For z = Σ wᵢxᵢ with independent zero-mean terms, Var(z) = n_in Var(w) E[x²]. With ReLU inputs, E[x²] = Var(z_prev)/2 because half the pre-activations are zeroed. Keeping Var(z) constant across layers requires Var(w) = 2/n_in.

**Q: What causes vanishing gradients and how do you fix them?**
> The gradient is a product of per-layer Jacobians; with saturating activations, small weights or long recurrences, these factors are below 1 and the product decays exponentially. Fix with ReLU-family activations, He init, residual connections, normalization layers, and gated RNNs (LSTM/GRU) or attention.

**Q: How do residual connections help gradient flow?**
> y = x + f(x) has Jacobian I + ∂f/∂x, so the gradient always has an identity path straight back to earlier layers, no matter how small ∂f/∂x is. This lets very deep networks (ResNet-152, 100-layer transformers) train.

**Q: How do you detect exploding or vanishing gradients in practice?**
> Log per-layer gradient norms (and weight/update ratios, ideally around 1e-3) during training. Exploding shows as spikes and NaN losses; vanishing as early layers with near-zero gradient norm and weights that barely change.
