---
title: Neurons, activations and the forward pass
description: The artificial neuron, why non-linearity is essential, sigmoid, tanh, ReLU, GELU and friends, layers as matrix multiplies, and a full MLP forward pass solving XOR.
minutes: 16
objectives:
  - Compute a neuron and a layer as matrix operations
  - Compare common activation functions and their derivatives
  - Explain why stacking linear layers without activations is still linear
---

## Explain it like I'm 10

A neural network is built from tiny calculators called neurons. Each adds up its inputs with different importance, then decides how strongly to "fire". Stack many in layers and the network can learn very complicated patterns, like recognising faces.

Story: a neuron is a talent-show judge. She gives points for singing, dancing and costume, caring about each differently (the weights), adds them, then applies a rule such as "if the total is below zero, give nothing". That rule is the **activation**.

The activation is essential. Without it, stacking layers is like multiplying by 2 then by 3: you could have just multiplied by 6. However many layers, you would only get one straight-line model.

Tiny example: XOR means "output 1 if exactly one of two switches is on". No single straight line separates those cases, but two hidden ReLU neurons feeding one output neuron turn inputs (0,0), (0,1), (1,0), (1,1) into exactly 0, 1, 1, 0.

Words to know:

- **Neuron**: weighted sum plus bias, through an activation.
- **Weight / bias**: how much each input counts, and a starting offset.
- **ReLU**: keep positives, turn negatives into zero.
- **Sigmoid / tanh**: smooth S-shaped squashing functions.
- **GELU / SiLU**: smooth ReLU-like functions used in language models.
- **Layer / MLP**: neurons computed as one matrix multiply, and a stack of layers.
- **Forward pass**: running inputs through to outputs.
- **Logits**: raw final scores before softmax.

## A neuron

`a = φ(wᵀx + b)`: a weighted sum (a dot product), plus a bias, through a non-linear **activation** φ.
A **layer** of m neurons is one matrix multiply: `A = φ(X W + b)` with `X` of shape (batch, in), `W` of
shape (in, m). A **multilayer perceptron (MLP)** stacks layers; the last one outputs logits.

## Why non-linearity

Two linear layers collapse into one: `(X W₁) W₂ = X (W₁ W₂)`. Without activations, any depth is just
linear regression. With a non-linearity in between, an MLP with one wide enough hidden layer can
approximate any continuous function on a bounded domain (the **universal approximation theorem**); depth
makes that efficient.

| Activation | Formula | Derivative | Notes |
|---|---|---|---|
| sigmoid | `1/(1+e⁻ˣ)` | `σ(1-σ)`, max 0.25 | saturates, not zero-centred; use for binary outputs and gates |
| tanh | `(eˣ-e⁻ˣ)/(eˣ+e⁻ˣ)` | `1 - tanh²`, max 1 | zero-centred, still saturates; RNNs |
| **ReLU** | `max(0, x)` | 1 if x>0 else 0 | cheap, no saturation for x>0; "dead ReLU" when stuck negative |
| Leaky ReLU | `max(αx, x)` | α or 1 | fixes dead units |
| **GELU** | `x · Φ(x)` | smooth | BERT, GPT |
| SiLU / Swish | `x · σ(x)` | smooth | LLaMA (in SwiGLU) |
| softmax | `eᶻ/Σeᶻ` | Jacobian `diag(p) - ppᵀ` | output layer for classes |

```python run
import numpy as np
from math import erf
x = np.array([-3.0, -1.0, 0.0, 1.0, 3.0])
sig = 1 / (1 + np.exp(-x))
acts = {
    "sigmoid": sig,
    "tanh": np.tanh(x),
    "relu": np.maximum(0, x),
    "leaky": np.where(x > 0, x, 0.01 * x),
    "gelu": x * 0.5 * (1 + np.array([erf(v / np.sqrt(2)) for v in x])),
    "silu": x * sig,
}
for k, v in acts.items():
    print(f"{k:<8}", np.round(v, 4))
print("sigmoid'  ", np.round(sig * (1 - sig), 4), " <- never above 0.25")
print("linear layers collapse:", np.allclose((x[None] @ np.eye(5) * 2) @ (np.eye(5) * 3), x[None] @ (np.eye(5) * 6)))
```

## A forward pass that solves XOR

XOR is not linearly separable. Two hidden ReLU units are enough, with weights chosen by hand here (the
next lessons learn them).

```python run
import numpy as np
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=float)
W1 = np.array([[1.0, 1.0], [1.0, 1.0]]); b1 = np.array([0.0, -1.0])
W2 = np.array([[1.0], [-2.0]]);           b2 = np.array([0.0])
H = np.maximum(0, X @ W1 + b1)          # hidden layer: h1 = x1+x2, h2 = relu(x1+x2-1)
out = H @ W2 + b2                         # h1 - 2*h2
print("hidden:\n", H)
print("XOR outputs:", out.ravel())
```

## In PyTorch (static)

```python
import torch.nn as nn
mlp = nn.Sequential(
    nn.Linear(2, 64), nn.ReLU(),
    nn.Linear(64, 64), nn.GELU(),
    nn.Linear(64, 3),            # logits; no softmax here, CrossEntropyLoss applies log-softmax
)
print(sum(p.numel() for p in mlp.parameters()))   # 2*64+64 + 64*64+64 + 64*3+3 = 4547
```

## Exercise: forward pass and parameter count

Implement the forward pass of a 3 → 4 → 2 MLP with ReLU on the hidden layer for the given input and
weights, print the output rounded to 3, and print the total number of parameters.

```python exercise id=forward
import numpy as np
x = np.array([[1.0, -1.0, 2.0]])
W1 = np.arange(12, dtype=float).reshape(3, 4) / 10 - 0.5
b1 = np.array([0.1, -0.1, 0.0, 0.2])
W2 = np.arange(8, dtype=float).reshape(4, 2) / 10 - 0.3
b2 = np.array([0.0, 0.5])
# TODO
out = np.zeros((1, 2))
print(np.round(out, 3))
print(0)
```

```text expect id=forward
[[0.24 0.96]]
26
```
```python solution id=forward
import numpy as np
x = np.array([[1.0, -1.0, 2.0]])
W1 = np.arange(12, dtype=float).reshape(3, 4) / 10 - 0.5
b1 = np.array([0.1, -0.1, 0.0, 0.2])
W2 = np.arange(8, dtype=float).reshape(4, 2) / 10 - 0.3
b2 = np.array([0.0, 0.5])
h = np.maximum(0, x @ W1 + b1)
out = h @ W2 + b2
print(np.round(out, 3))
print(W1.size + b1.size + W2.size + b2.size)
```

## Interview check

**Q: Why do neural networks need non-linear activations?**
> A composition of linear maps is linear, so without non-linearities a deep network equals a single linear layer. Non-linearities let networks represent complex functions; with them a single hidden layer is a universal approximator.

**Q: Why did ReLU replace sigmoid in hidden layers?**
> Sigmoid saturates (gradient near 0 for large |x|) and its derivative is at most 0.25, so gradients vanish through many layers; it is also not zero-centred. ReLU has gradient 1 for positive inputs, is cheap, and gives sparse activations. Downside: dead units with permanently negative inputs.

**Q: What is a dead ReLU and how do you fix it?**
> A unit whose pre-activation is negative for all inputs outputs 0 and gets zero gradient, so it never recovers. Caused by large LRs or bad init. Use Leaky ReLU/GELU, a lower LR, proper He initialization, or normalization.

**Q: Why GELU or SiLU in transformers?**
> They are smooth, non-monotonic near zero and empirically train slightly better than ReLU in large models. SwiGLU (a gated SiLU) is used in LLaMA-style feed-forward blocks.

**Q: How many parameters does nn.Linear(512, 256) have?**
> 512 × 256 weights + 256 biases = 131,328. PyTorch stores the weight as shape (256, 512) and computes x @ W.T + b.
