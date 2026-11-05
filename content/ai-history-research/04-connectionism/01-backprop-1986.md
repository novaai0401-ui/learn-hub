---
title: Backpropagation (1986) solves XOR
description: Who invented backprop and when, the chain rule in one paragraph, and a two-layer net that learns XOR from random weights.
minutes: 15
objectives:
  - Give the real history of backprop (Linnainmaa, Werbos, Rumelhart-Hinton-Williams)
  - Train a 2-2-1 sigmoid network on XOR with hand-written gradients
  - Check gradients numerically
---

## Explain it like I'm 10

A network with hidden layers is like a team passing a ball down a line to score a goal. If they miss, the
coach needs to tell *each* player how to change. **Backpropagation** starts from the miss and walks backwards along the
line, telling each player how much they contributed and which way to adjust. Then everyone adjusts a little. Repeat
thousands of times and the team scores every time.

**Example:** the net says 0.9 when the answer was 0. The error is 0.9. The last layer gets told "you were too high by this
much", it passes a share of the blame back to the layer before it, and so on.

Words to know: **gradient** means "which way is downhill, and how steep" for each weight. **Gradient descent** means take a
small step downhill. **Loss** is the number that says how wrong the network is.

Now the full adult version.

## Who invented it?

| Year | Who | What |
|---|---|---|
| 1970 | Seppo Linnainmaa | Reverse-mode automatic differentiation (master's thesis) |
| 1974 | Paul Werbos | Applied it to train neural networks (PhD thesis), little noticed |
| 1986 | Rumelhart, Hinton, Williams | *Learning representations by back-propagating errors*, Nature. Showed hidden units learn useful internal features |

The 1986 paper and the *Parallel Distributed Processing* books (Rumelhart and McClelland, 1986) restarted neural-net
research, called **connectionism** then. Credit is a touchy subject in the field; the safe answer names all three rows.

## The idea in one paragraph

A network is a chain of functions. The loss depends on the output, which depends on the last layer, and so on back. The
chain rule gives the gradient of the loss with respect to every weight. Backprop computes those gradients in **one
backward pass** by reusing each layer's upstream gradient, so the cost is about the same as a forward pass instead of one
pass per weight. Then gradient descent moves each weight a small step downhill.

## XOR, learned

```python run
import numpy as np

rng = np.random.default_rng(0)
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=float)
y = np.array([[0], [1], [1], [0]], dtype=float)
sig = lambda z: 1 / (1 + np.exp(-z))

W1 = rng.normal(0, 1, (2, 3)); b1 = np.zeros(3)
W2 = rng.normal(0, 1, (3, 1)); b2 = np.zeros(1)
lr = 2.0
for step in range(3001):
    h = sig(X @ W1 + b1)            # forward
    out = sig(h @ W2 + b2)
    loss = np.mean((out - y) ** 2)
    d_out = 2 * (out - y) / len(X) * out * (1 - out)   # backward
    dW2 = h.T @ d_out; db2 = d_out.sum(0)
    d_h = d_out @ W2.T * h * (1 - h)
    dW1 = X.T @ d_h; db1 = d_h.sum(0)
    W1 -= lr * dW1; b1 -= lr * db1; W2 -= lr * dW2; b2 -= lr * db2
    if step % 1000 == 0:
        print(step, round(float(loss), 4))
print("outputs:", np.round(out.ravel(), 2).tolist())
```

The loss falls and the outputs approach [0, 1, 1, 0]. The thing Minsky and Papert doubted could be trained just was.
(Three hidden units instead of two makes it reliable from a random start; with two, some seeds get stuck in a local
minimum, which was a real complaint in 1986.)

## Always check your gradients

Analytic gradients are easy to get wrong. Compare one against a finite difference.

```python exercise id=gradcheck
import numpy as np
rng = np.random.default_rng(0)
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=float)
y = np.array([[0], [1], [1], [0]], dtype=float)
sig = lambda z: 1 / (1 + np.exp(-z))
W1 = rng.normal(0, 1, (2, 3)); b1 = np.zeros(3)
W2 = rng.normal(0, 1, (3, 1)); b2 = np.zeros(1)

def loss_fn(W2):
    h = sig(X @ W1 + b1)
    return np.mean((sig(h @ W2 + b2) - y) ** 2)

h = sig(X @ W1 + b1); out = sig(h @ W2 + b2)
d_out = 2 * (out - y) / len(X) * out * (1 - out)
analytic = (h.T @ d_out)[0, 0]

eps = 1e-5
numeric = 0.0  # TODO: (loss(W2 with [0,0] += eps) - loss(W2 with [0,0] -= eps)) / (2*eps)
print(f"{analytic:.6f}")
print(f"{numeric:.6f}")
print(abs(analytic - numeric) < 1e-8)
```

```python solution id=gradcheck
import numpy as np
rng = np.random.default_rng(0)
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=float)
y = np.array([[0], [1], [1], [0]], dtype=float)
sig = lambda z: 1 / (1 + np.exp(-z))
W1 = rng.normal(0, 1, (2, 3)); b1 = np.zeros(3)
W2 = rng.normal(0, 1, (3, 1)); b2 = np.zeros(1)

def loss_fn(W2):
    h = sig(X @ W1 + b1)
    return np.mean((sig(h @ W2 + b2) - y) ** 2)

h = sig(X @ W1 + b1); out = sig(h @ W2 + b2)
d_out = 2 * (out - y) / len(X) * out * (1 - out)
analytic = (h.T @ d_out)[0, 0]

eps = 1e-5
Wp = W2.copy(); Wp[0, 0] += eps
Wm = W2.copy(); Wm[0, 0] -= eps
numeric = (loss_fn(Wp) - loss_fn(Wm)) / (2 * eps)
print(f"{analytic:.6f}")
print(f"{numeric:.6f}")
print(abs(analytic - numeric) < 1e-8)
```

```text expect id=gradcheck
0.036929
0.036929
True
```

For a full autograd engine built from scratch see [tiny autograd engine](/learn/ml-foundations/10-neural-networks/03-tiny-autograd-engine).
In production, frameworks do this for you:

```python
import torch
model = torch.nn.Sequential(torch.nn.Linear(2, 3), torch.nn.Sigmoid(), torch.nn.Linear(3, 1), torch.nn.Sigmoid())
loss = torch.nn.functional.mse_loss(model(X), y)
loss.backward()          # reverse-mode autodiff: Linnainmaa 1970, in one call
```

## Interview check

**Q: Who invented backpropagation?**
> Reverse-mode autodiff is Linnainmaa (1970); Werbos applied it to neural nets in 1974; Rumelhart, Hinton and Williams popularised it in their 1986 Nature paper, showing hidden layers learn useful representations.

**Q: Why is backprop efficient?**
> It reuses each layer's upstream gradient, so all gradients come out of one backward pass costing about the same as the forward pass. Finite differences would need one pass per parameter.

**Q: Why did backprop not take over in 1986?**
> Computers and datasets were small, deep sigmoid nets suffered vanishing gradients, and SVMs in the 1990s gave strong results with convex training and theory. Deep learning won only once data and GPUs arrived around 2012.

**Q: What is gradient checking?**
> Comparing an analytic gradient with a central finite difference, (L(w+e) - L(w-e)) / 2e, on a few parameters. The relative error should be tiny, around 1e-7 or less in float64.

**Q: Does gradient descent find the global minimum here?**
> Not guaranteed; the loss is non-convex. Small nets can get stuck; over-parameterising (more hidden units) and good initialisation make it reliable in practice.
