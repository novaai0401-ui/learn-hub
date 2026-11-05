---
title: The neural bigram model
description: Replace the count table with a trained weight matrix, derive the softmax cross-entropy gradient, and show gradient descent converges to the counts.
minutes: 15
objectives:
  - Train a one-layer neural bigram with softmax cross-entropy by hand
  - Derive and use the gradient (softmax minus one-hot)
  - Explain why a neural model generalises where a table cannot
---

## Explain it like I'm 10

This lesson builds the same "which letter comes next?" model as the counting one, but the computer learns the numbers by trial and error: random guesses, check how wrong, nudge each number a little the right way, repeat.

It is like tuning a guitar by ear. You pluck, hear that it is a bit flat, turn the peg a little, pluck again. Each turn is guided by how far off it sounded. Eventually it settles where counting would have put it.

Tiny example: after "t" the model gives "h" only 20 percent, but "h" came next. The nudge rule says: raise the score for "h" a bit, lower the others a bit. Repeat hundreds of times and "h" climbs toward its true share.

Why bother if it ends up the same? Because the learning version can later become a smarter function that looks at many earlier letters, which a counting table cannot do without growing enormous.

Words to know:
- **Weight matrix**: the learned grid of numbers; here, one row of scores per letter.
- **One-hot**: a list of zeros with a single 1 marking which letter it is.
- **Gradient**: the direction and size of the nudge that makes the error smaller.
- **Gradient descent**: repeatedly nudging the numbers along the gradient.
- **Embedding lookup**: picking out one row of the weight matrix for a given token.
- **Scatter-add**: adding up all the nudges that land on the same row.
- **Regularisation (L2)**: a gentle pull toward small numbers, which acts like smoothing.

## From counts to weights

Give every character an index; one-hot encode the previous character; multiply by a V x V weight matrix W to get
logits; softmax; cross-entropy with the true next character. With one-hot input, `onehot(a) @ W` is just row
`W[a]`, so the "network" is a lookup of logits. This is literally an **embedding lookup** followed by nothing.

The gradient of mean cross-entropy w.r.t. the logits is the identity you derived in `ml-foundations`:

```text
dL/dlogits = (softmax(logits) - onehot(target)) / N
```

Gradient descent on W converges to `W[a] = log P(.|a) + const`: the neural model learns the same distribution as
the counts. The point of going neural is what comes next: replace the lookup with a function of **many**
previous tokens that shares parameters, which a count table cannot do without exploding.

```python run
import numpy as np
text = "the cat sat on the mat. the dog sat on the log."
chars = sorted(set(text)); V = len(chars); stoi = {c: i for i, c in enumerate(chars)}
xs = np.array([stoi[c] for c in text[:-1]]); ys = np.array([stoi[c] for c in text[1:]])
W = np.random.default_rng(0).normal(0, 0.01, (V, V))
for step in range(301):
    logits = W[xs]                                   # (N, V) lookup = onehot @ W
    z = logits - logits.max(1, keepdims=True)        # stable softmax
    p = np.exp(z); p /= p.sum(1, keepdims=True)
    loss = -np.log(p[np.arange(len(ys)), ys]).mean()
    d = p.copy(); d[np.arange(len(ys)), ys] -= 1; d /= len(ys)
    dW = np.zeros_like(W); np.add.at(dW, xs, d)      # scatter-add rows: gradient of a lookup
    W -= 5.0 * dW
    if step % 100 == 0:
        print(step, round(float(loss), 4))
# compare to the count model's loss
N = np.zeros((V, V)); np.add.at(N, (xs, ys), 1)
P = N / N.sum(1, keepdims=True)
print("count-model NLL:", round(float(-np.log(P[xs, ys]).mean()), 4))
```

The neural loss approaches the count model's loss from above: same model family, found by optimisation.
Note `np.add.at`: the gradient of an embedding lookup is a **scatter-add**, because a row used k times receives k
gradient contributions. Using `dW[xs] += d` would silently drop repeats.

## Regularisation equals smoothing

Adding an L2 penalty `lambda * sum(W**2)` pulls logits toward 0, i.e. toward uniform, which is the neural version
of add-k smoothing. Larger lambda, smoother distributions.

## Exercise: the gradient of a lookup

Verify the analytic gradient with a finite difference. For the given tiny `W`, compute the analytic `dW[1, 2]`
and the central-difference estimate with `eps = 1e-5`. Print both to 6 dp.

```python exercise id=gradcheck
import numpy as np
W = np.array([[0.1, -0.2, 0.3], [0.0, 0.5, -0.1], [0.2, 0.2, 0.2]])
xs = np.array([0, 1, 1, 2]); ys = np.array([1, 2, 0, 2])
def loss_fn(W):
    lg = W[xs]; z = lg - lg.max(1, keepdims=True); p = np.exp(z); p /= p.sum(1, keepdims=True)
    return -np.log(p[np.arange(len(ys)), ys]).mean(), p
loss, p = loss_fn(W)
# TODO: analytic dW via (p - onehot)/N and np.add.at; numeric via central difference on W[1,2]
analytic = 0.0
numeric = 0.0
print(f"{analytic:.6f} {numeric:.6f}")
```

```text expect id=gradcheck
-0.122686 -0.122686
```

```python solution id=gradcheck
import numpy as np
W = np.array([[0.1, -0.2, 0.3], [0.0, 0.5, -0.1], [0.2, 0.2, 0.2]])
xs = np.array([0, 1, 1, 2]); ys = np.array([1, 2, 0, 2])
def loss_fn(W):
    lg = W[xs]; z = lg - lg.max(1, keepdims=True); p = np.exp(z); p /= p.sum(1, keepdims=True)
    return -np.log(p[np.arange(len(ys)), ys]).mean(), p
loss, p = loss_fn(W)
d = p.copy(); d[np.arange(len(ys)), ys] -= 1; d /= len(ys)
dW = np.zeros_like(W); np.add.at(dW, xs, d)
analytic = dW[1, 2]
eps = 1e-5
Wp = W.copy(); Wp[1, 2] += eps; Wm = W.copy(); Wm[1, 2] -= eps
numeric = (loss_fn(Wp)[0] - loss_fn(Wm)[0]) / (2 * eps)
print(f"{analytic:.6f} {numeric:.6f}")
```

## Interview check

**Q: What is the gradient of softmax cross-entropy with respect to the logits?**
> softmax(logits) minus the one-hot target, divided by the batch size for a mean loss. It is bounded in [-1, 1] per element, which is one reason this pairing trains stably.

**Q: Why is the gradient of an embedding lookup a scatter-add?**
> The lookup copies a row for every occurrence of that token, so in the backward pass every occurrence contributes gradient to the same row; contributions must be summed (np.add.at, index_add_ in torch).

**Q: The neural bigram and the count bigram reach the same loss. So why bother?**
> Because the neural form generalises: you can replace the lookup with a function of many context tokens that shares parameters (an MLP, then a transformer), whereas a count table over long contexts grows as V^n and is almost all zeros.

**Q: What is the neural analogue of smoothing?**
> Weight decay / L2 regularisation on the logit weights, which pulls distributions toward uniform. Dropout and early stopping play similar roles in bigger models.

**Q: Why subtract the max before exponentiating?**
> softmax is invariant to adding a constant to all logits, and subtracting the max makes the largest exponent exp(0) = 1, so nothing overflows. Without it a logit of 1000 overflows float32/64 to inf and produces NaN.
