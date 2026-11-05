---
title: Training an MLP end to end
description: A vectorized numpy MLP trained with mini-batches and Adam on a two-spirals problem, sanity checks like overfitting one batch, and the equivalent PyTorch and scikit-learn code.
minutes: 18
objectives:
  - Assemble forward, backward and an optimizer into a training loop
  - Use sanity checks - initial loss, overfit a tiny batch, loss curves
  - Map the numpy loop onto PyTorch's nn.Module and optimizer API
---

## Explain it like I'm 10

This lesson puts every piece together, a network, a loss, backpropagation and an optimizer, running in a loop until the network solves a puzzle no straight line can: two spirals twisted into each other.

Think of learning a dance routine: practise one short section (a mini-batch), get feedback, adjust, move on. One run through the whole routine is an epoch, and you shuffle the sections each time so you do not memorise an order.

Before a long rehearsal, do two quick checks. Does the dancer start at a "knows nothing" level? For two classes the starting loss should be about 0.69, pure guessing. And can they perfectly learn just 10 examples? If the network cannot memorise a tiny batch, something is broken.

Tiny example: 400 examples in batches of 64 make 7 updates per epoch (six full batches and one of 16); 40 epochs give 280 updates.

Watch held-back data too: validation loss creeping up while accuracy stays flat means growing overconfidence, the first sign of overfitting.

Words to know:

- **Training loop**: repeat forward, loss, backward, update.
- **MLP**: stacked fully connected layers with activations.
- **Mini-batch / epoch**: a small group of examples, and one full pass.
- **Adam**: an optimizer that adapts step sizes.
- **Sanity check**: a quick test before a long run.
- **train() / eval() mode**: switches for dropout and batch norm behaviour.
- **He initialization**: starting weights scaled for ReLU.

## The problem: two interleaved spirals

No linear model can separate them; an MLP with a couple of hidden layers can.

```python setup
import numpy as np

def make_spirals(n=200, noise=0.15, seed=0):
    rng = np.random.default_rng(seed)
    t = np.sqrt(rng.uniform(0, 1, n)) * 3 * np.pi
    a = np.column_stack([t * np.cos(t), t * np.sin(t)]) / 10
    X = np.vstack([a, -a]) + rng.normal(0, noise / 10 * 3, (2 * n, 2))
    y = np.r_[np.zeros(n, int), np.ones(n, int)]
    return X, y

class MLP:
    def __init__(self, sizes, seed=0):
        rng = np.random.default_rng(seed)
        self.W = [rng.normal(0, np.sqrt(2 / a), (a, b)) for a, b in zip(sizes[:-1], sizes[1:])]  # He init
        self.W[-1] *= 0.1                         # small output layer: logits start near 0, loss near ln K
        self.b = [np.zeros(b) for b in sizes[1:]]
    def params(self):
        return self.W + self.b
    def forward(self, X):
        self.cache = [X]
        A = X
        for i, (W, b) in enumerate(zip(self.W, self.b)):
            Z = A @ W + b
            A = np.maximum(0, Z) if i < len(self.W) - 1 else Z
            self.cache.append(A)
        return A                                  # logits
    def backward(self, dZ):
        gW, gb = [None] * len(self.W), [None] * len(self.W)
        for i in reversed(range(len(self.W))):
            A_prev = self.cache[i]
            gW[i] = A_prev.T @ dZ; gb[i] = dZ.sum(0)
            if i > 0:
                dZ = (dZ @ self.W[i].T) * (self.cache[i] > 0)
        return gW + gb

def softmax_ce(logits, y):
    Z = logits - logits.max(1, keepdims=True)
    P = np.exp(Z); P /= P.sum(1, keepdims=True)
    loss = -np.mean(np.log(P[np.arange(len(y)), y] + 1e-12))
    dZ = P.copy(); dZ[np.arange(len(y)), y] -= 1
    return loss, dZ / len(y), P

class Adam:
    def __init__(self, params, lr=1e-2, b1=0.9, b2=0.999, eps=1e-8):
        self.p = params; self.lr, self.b1, self.b2, self.eps = lr, b1, b2, eps
        self.m = [np.zeros_like(x) for x in params]; self.v = [np.zeros_like(x) for x in params]; self.t = 0
    def step(self, grads):
        self.t += 1
        for p, g, m, v in zip(self.p, grads, self.m, self.v):
            m *= self.b1; m += (1 - self.b1) * g
            v *= self.b2; v += (1 - self.b2) * g * g
            p -= self.lr * (m / (1 - self.b1 ** self.t)) / (np.sqrt(v / (1 - self.b2 ** self.t)) + self.eps)
```

The hidden `setup` cell defines `make_spirals`, an `MLP` class with forward and backward, a fused
`softmax_ce` loss, and an `Adam` optimizer that updates parameter arrays **in place**. Everything is
what you built in earlier lessons, packaged.

## Sanity checks before training

1. **Initial loss** should be about `ln(num_classes)` (0.693 for 2 classes).
2. **Overfit a tiny batch**: 10 examples, no regularization, loss should go to about 0. If it cannot, there is a bug.

```python run
X, y = make_spirals()
model = MLP([2, 32, 32, 2])
loss, _, _ = softmax_ce(model.forward(X), y)
print("initial loss:", round(float(loss), 3), " ln 2 =", round(float(np.log(2)), 3))

tiny = MLP([2, 32, 32, 2], seed=1); opt = Adam(tiny.params(), lr=1e-2)
Xs, ys = X[::40], y[::40]
for step in range(300):
    loss, dZ, _ = softmax_ce(tiny.forward(Xs), ys)
    opt.step(tiny.backward(dZ))
print("loss after overfitting", len(ys), "examples:", round(float(loss), 4))
```

## The full training loop

```python run
X, y = make_spirals()
rng = np.random.default_rng(0)
idx = rng.permutation(len(y)); tr, va = idx[:300], idx[300:]
model = MLP([2, 64, 64, 2]); opt = Adam(model.params(), lr=1e-2)
B = 32
for epoch in range(1, 41):
    perm = rng.permutation(tr)
    for s in range(0, len(perm), B):
        b = perm[s:s + B]
        loss, dZ, _ = softmax_ce(model.forward(X[b]), y[b])
        opt.step(model.backward(dZ))
    if epoch % 10 == 0:
        tl, _, Pt = softmax_ce(model.forward(X[tr]), y[tr])
        vl, _, Pv = softmax_ce(model.forward(X[va]), y[va])
        print(f"epoch {epoch:2d}  train loss {tl:.3f} acc {np.mean(Pt.argmax(1) == y[tr]):.3f}  "
              f"val loss {vl:.3f} acc {np.mean(Pv.argmax(1) == y[va]):.3f}")

```

A logistic regression on the same split scores about 0.76 (try `LogisticRegression().fit(X[tr], y[tr]).score(X[va], y[va])`):
a single straight line cannot follow the spirals. Watch the val loss creep up in the later epochs while accuracy stays flat: the model is getting overconfident,
the first sign of overfitting, and where early stopping would kick in.

## The same in PyTorch (static)

```python
import torch, torch.nn as nn
from torch.utils.data import TensorDataset, DataLoader
ds = TensorDataset(torch.tensor(X_tr, dtype=torch.float32), torch.tensor(y_tr))
loader = DataLoader(ds, batch_size=32, shuffle=True)
model = nn.Sequential(nn.Linear(2, 64), nn.ReLU(), nn.Linear(64, 64), nn.ReLU(), nn.Linear(64, 2))
opt = torch.optim.Adam(model.parameters(), lr=1e-2)
loss_fn = nn.CrossEntropyLoss()
for epoch in range(60):
    model.train()
    for xb, yb in loader:
        loss = loss_fn(model(xb), yb)
        opt.zero_grad(); loss.backward(); opt.step()
    model.eval()
    with torch.no_grad():
        val_acc = (model(X_va_t).argmax(1) == y_va_t).float().mean().item()
```

scikit-learn also has a small MLP: `MLPClassifier(hidden_layer_sizes=(64, 64), solver="adam")`.

## Exercise: wire up one training step

Using the setup's `MLP`, `softmax_ce` and `Adam`, write `train(epochs, batch_size)` that runs **mini-batch**
training: each epoch, shuffle the row indices with `rng.permutation`, step once per slice of
`batch_size` rows (the last batch may be smaller), and count the updates. Return the number of updates
and the final full-data training accuracy. Print the update count and whether accuracy exceeds 0.9 after
40 epochs with batch size 64.

```python exercise id=trainstep
X, y = make_spirals()
def train(epochs, batch_size):
    model = MLP([2, 64, 64, 2], seed=0)
    opt = Adam(model.params(), lr=1e-2)
    rng = np.random.default_rng(0); updates = 0
    for _ in range(epochs):
        pass   # TODO: shuffle, loop over mini-batches: forward, loss, backward, step
    _, _, P = softmax_ce(model.forward(X), y)
    return updates, float(np.mean(P.argmax(1) == y))
updates, acc = train(40, 64)
print(updates, acc > 0.9)
```

```text expect id=trainstep
280 True
```
```python solution id=trainstep
X, y = make_spirals()
def train(epochs, batch_size):
    model = MLP([2, 64, 64, 2], seed=0)
    opt = Adam(model.params(), lr=1e-2)
    rng = np.random.default_rng(0); updates = 0
    for _ in range(epochs):
        idx = rng.permutation(len(y))                   # reshuffle every epoch
        for s in range(0, len(y), batch_size):
            b = idx[s:s + batch_size]
            loss, dZ, _ = softmax_ce(model.forward(X[b]), y[b])
            opt.step(model.backward(dZ))
            updates += 1
    _, _, P = softmax_ce(model.forward(X), y)
    return updates, float(np.mean(P.argmax(1) == y))
updates, acc = train(40, 64)
print(updates, acc > 0.9)
```

The update count is `epochs · ceil(n / batch_size)` = 40 · ceil(400 / 64) = 40 · 7 = 280: six full batches
and one of 16 rows per epoch. That is 280 updates from 40 passes over the data, where full-batch
training would make 40. This is why mini-batch training converges in far fewer epochs.

## Interview check

**Q: What are the steps of a training loop?**
> For each epoch: shuffle, then for each mini-batch run the forward pass, compute the loss, zero gradients, backpropagate, (optionally clip), take an optimizer step and a scheduler step. Periodically evaluate on validation data in eval mode without gradients, log metrics and checkpoint the best model.

**Q: What sanity checks do you run before a long training job?**
> Initial loss near ln(K); the model can overfit a handful of examples to near-zero loss; gradients are non-zero and finite in every layer; a quick LR sweep; inputs and labels look right after the data pipeline (visualize a batch); train loss decreases in the first few hundred steps.

**Q: Training loss decreases but validation accuracy does not. Causes?**
> Overfitting, a train/validation distribution mismatch, a preprocessing difference between the two pipelines, label leakage in training only, forgetting model.eval() (dropout/batch norm), or evaluating the wrong checkpoint.

**Q: What does `model.train()` vs `model.eval()` change?**
> Only modules whose behaviour depends on mode: dropout is active only in train, and batch norm uses batch statistics in train and running statistics in eval. It does not disable gradients; use torch.no_grad() for that.

**Q: Why is the loss sometimes NaN in the first steps?**
> LR too high, log of zero from an unfused softmax, exploding activations from bad init, invalid inputs (NaN or inf in data), or fp16 overflow. Use fused losses, lower LR or warmup, gradient clipping and check data.
