---
title: Backpropagation derived and implemented
description: Computational graphs, deriving the backward pass for a two-layer MLP with softmax cross-entropy layer by layer, implementing it in numpy, and verifying with a gradient check.
minutes: 22
objectives:
  - Derive gradients for linear, ReLU and softmax cross-entropy layers
  - Implement forward and backward passes for an MLP
  - Verify a backward pass with numerical gradient checking
---

## Explain it like I'm 10

Backpropagation is how a neural network works out, for every weight, which way to nudge it to be less wrong. It is the engine of all deep-learning training.

Story: a team makes a sandwich in a relay. A slices bread, B adds filling, C wraps it. The customer says it is too dry. C passes the complaint back to B ("too little sauce, by this much"), and B passes back to A the part caused by his slices. Each passes back blame scaled by how much their step affected the result. If someone's work fed two later steps, they add the blame from both.

Two habits make it efficient: during the forward run everyone writes down what they did, so the backward run can reuse those notes; and each piece of blame is worked out once, then shared.

Tiny example: for "h = tanh(z)", at z = 0 the local slope is 1, so blame passes straight through; at z = 2 the slope is about 0.07, so only a sliver gets through.

Words to know:

- **Computational graph**: the map of every calculation from input to loss.
- **Upstream gradient**: blame arriving from later steps.
- **Local derivative**: how this step's output changes with its input.
- **Cache**: forward-pass values saved for the backward pass.
- **dW, db, dA**: gradients for a layer's weights, biases and inputs.
- **Gradient check**: comparing your formula with nudge-and-measure.
- **Activation checkpointing**: recomputing some notes to save memory.

## The plan

Forward: compute and **cache** every intermediate. Backward: start from `∂L/∂L = 1` and walk the graph
in reverse; at each node multiply the incoming (upstream) gradient by the node's local derivative and
pass it on. When a value feeds several nodes, **add** the gradients flowing back from each.

Network: `Z1 = X W1 + b1`, `H = relu(Z1)`, `Z2 = H W2 + b2`, `P = softmax(Z2)`, `L = -mean log P[y]`.

## The four rules you need

Let `dZ` mean `∂L/∂Z` (same shape as Z), batch size n.

1. **Softmax + cross-entropy**: `dZ2 = (P - Y) / n` (Y one-hot). The derivation: `∂L/∂zⱼ = pⱼ - yⱼ` because `∂(-log pₖ)/∂zⱼ = pⱼ - 1[j=k]`.
2. **Linear layer** `Z = A W + b`: `dW = Aᵀ dZ`, `db = sum of dZ over the batch`, `dA = dZ Wᵀ`. Shapes check it: dW must be (in, out) = (in, n)(n, out).
3. **ReLU**: `dZ1 = dH * (Z1 > 0)`: gradient passes where the unit was active, is blocked elsewhere.
4. **Chain**: apply them in reverse order.

```python run
import numpy as np
rng = np.random.default_rng(0)
n, d, h, k = 6, 4, 5, 3
X = rng.normal(size=(n, d)); y = rng.integers(0, k, n)
params = {"W1": rng.normal(size=(d, h)) * 0.5, "b1": np.zeros(h),
          "W2": rng.normal(size=(h, k)) * 0.5, "b2": np.zeros(k)}

def forward_backward(p, X, y):
    # forward, caching intermediates
    Z1 = X @ p["W1"] + p["b1"]
    H = np.maximum(0, Z1)
    Z2 = H @ p["W2"] + p["b2"]
    Z2s = Z2 - Z2.max(1, keepdims=True)
    P = np.exp(Z2s); P /= P.sum(1, keepdims=True)
    loss = -np.mean(np.log(P[np.arange(len(y)), y]))
    # backward
    dZ2 = P.copy(); dZ2[np.arange(len(y)), y] -= 1; dZ2 /= len(y)
    g = {"W2": H.T @ dZ2, "b2": dZ2.sum(0)}
    dH = dZ2 @ p["W2"].T
    dZ1 = dH * (Z1 > 0)
    g["W1"] = X.T @ dZ1; g["b1"] = dZ1.sum(0)
    return loss, g

loss, grads = forward_backward(params, X, y)
print("loss:", round(float(loss), 4))

# gradient check: perturb every parameter entry
def numgrad(name, eps=1e-6):
    G = np.zeros_like(params[name])
    for idx in np.ndindex(G.shape):
        old = params[name][idx]
        params[name][idx] = old + eps; lp, _ = forward_backward(params, X, y)
        params[name][idx] = old - eps; lm, _ = forward_backward(params, X, y)
        params[name][idx] = old
        G[idx] = (lp - lm) / (2 * eps)
    return G
for name in ["W1", "b1", "W2", "b2"]:
    num = numgrad(name)
    rel = np.abs(num - grads[name]).max() / max(1e-12, np.abs(num).max() + np.abs(grads[name]).max())
    print(f"{name}: max relative error {rel:.2e}  ok={rel < 1e-6}")
```

Relative errors around 1e-9 or smaller mean the backward pass is right. A bug usually shows up as 1e-2
or worse.

## Why it is efficient

The backward pass reuses `dZ2` to get both `dW2` and `dH`, then `dH` for everything below. Every
gradient is computed once, so backward costs roughly **2x the forward** pass (two matrix multiplies per
linear layer instead of one). Memory is the real cost: all activations must be kept until backward.
**Activation checkpointing** trades compute for memory by recomputing some of them.

## Exercise: backprop through one linear layer

Given `A` (batch 2, in 3), `W` (3, 2) and upstream `dZ` (2, 2), compute `dW`, `db` and `dA`. Print their
shapes and `dW` rounded to 3.

```python exercise id=linback
import numpy as np
A = np.array([[1.0, 0.0, 2.0], [0.5, -1.0, 1.0]])
W = np.array([[0.1, 0.2], [0.3, -0.4], [0.5, 0.6]])
dZ = np.array([[1.0, -1.0], [0.5, 2.0]])
# TODO
dW = db = dA = np.zeros(1)
print(dW.shape, db.shape, dA.shape)
print(np.round(dW, 3))
```

```text expect id=linback
(3, 2) (2,) (2, 3)
[[ 1.25  0.  ]
 [-0.5  -2.  ]
 [ 2.5   0.  ]]
```
```python solution id=linback
import numpy as np
A = np.array([[1.0, 0.0, 2.0], [0.5, -1.0, 1.0]])
W = np.array([[0.1, 0.2], [0.3, -0.4], [0.5, 0.6]])
dZ = np.array([[1.0, -1.0], [0.5, 2.0]])
dW = A.T @ dZ
db = dZ.sum(0)
dA = dZ @ W.T
print(dW.shape, db.shape, dA.shape)
print(np.round(dW, 3))
```

## Exercise: backprop through tanh

Forward: `h = tanh(z)`. Given `z` and upstream `dh`, print `dz = dh * (1 - h**2)` rounded to 4.

```python exercise id=tanhback
import numpy as np
z = np.array([-1.0, 0.0, 0.5, 2.0])
dh = np.array([1.0, 1.0, -2.0, 0.5])
# TODO
print(np.round(np.zeros(4), 4))
```

```text expect id=tanhback
[ 0.42    1.     -1.5729  0.0353]
```
```python solution id=tanhback
import numpy as np
z = np.array([-1.0, 0.0, 0.5, 2.0])
dh = np.array([1.0, 1.0, -2.0, 0.5])
h = np.tanh(z)
print(np.round(dh * (1 - h ** 2), 4))
```

## Interview check

**Q: Explain backpropagation.**
> Reverse-mode automatic differentiation on the network's computational graph. The forward pass computes outputs and caches intermediates; the backward pass applies the chain rule from the loss towards the inputs, multiplying each upstream gradient by the local Jacobian and summing over branches, yielding all parameter gradients in about the cost of two forward passes.

**Q: Give the gradients of a linear layer Z = AW + b.**
> dW = Aᵀ dZ, db = Σ over batch of dZ, dA = dZ Wᵀ. Check shapes: dW matches W, dA matches A.

**Q: Why does backprop need so much memory?**
> Every layer's input activations (and some intermediates) must be stored from the forward pass to compute weight gradients. Memory scales with batch size × depth × width. Mitigations: activation checkpointing, mixed precision, smaller batches with gradient accumulation.

**Q: How do you debug a backward pass?**
> Gradient check with central differences in float64 on a tiny network, compare relative error per parameter tensor, disable dropout and avoid ReLU kinks. Also check shapes and that the loss decreases on a single batch.

**Q: What is the gradient through ReLU at exactly 0?**
> Undefined mathematically; frameworks pick 0 (a valid subgradient). It almost never matters because exact zeros are rare with real-valued inputs.
