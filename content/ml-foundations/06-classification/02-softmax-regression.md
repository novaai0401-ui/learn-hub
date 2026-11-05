---
title: Softmax and multi-class classification
description: The softmax function, numerical stability with the max trick, log-softmax, softmax regression trained from scratch, temperature, and one-vs-rest.
minutes: 16
objectives:
  - Implement a numerically stable softmax and log-softmax
  - Train softmax regression with the p - y gradient
  - Explain temperature and its link to LLM sampling
---

## Explain it like I'm 10

Softmax is how a model picks among more than two answers, like "cat, dog or rabbit", giving each a probability, all adding to 100%. Chatbots use it to choose every next word.

The model gives each option a raw score. Softmax turns scores into slices of a pie: bigger scores get much bigger slices, every slice is positive, and together they make one whole pie.

Tiny example: scores 2, 1 and 0.1 become about 66%, 24% and 10%.

Adding the same number to every score does not change the slices. Computers use this to stay safe with huge numbers: subtract the biggest score first so nothing overflows.

**Temperature** is a knob on the pie. Turn it low and the biggest slice takes nearly everything (the model always picks its favourite); turn it high and slices even out (more adventurous picks). It is the same "temperature" setting chatbots have.

Words to know:

- **Logits**: the raw scores, one per class.
- **Softmax**: turns logits into probabilities summing to 1.
- **Overflow**: a number too big for the computer to store.
- **Log-softmax / logsumexp**: a safe way to compute log probabilities.
- **One-hot**: 1 for the correct class, 0 elsewhere.
- **One-vs-rest**: a separate yes/no model per class instead.
- **Multi-label**: several answers true at once; use one sigmoid per label.

## Softmax

For K classes, a linear layer produces K **logits** `z = Wx + b`. Softmax turns them into a
probability distribution: `softmax(z)ᵢ = e^zᵢ / Σⱼ e^zⱼ`. It is positive, sums to 1, preserves order,
and is **invariant to adding a constant** to all logits. That invariance gives the stability trick:
subtract `max(z)` before exponentiating, so the largest exponent is `e⁰ = 1` and nothing overflows.

`log_softmax(z) = z - logsumexp(z)`, computed as `z - max - log Σ e^(z - max)`. Frameworks fuse
log-softmax with the NLL loss for exactly this reason.

```python run
import numpy as np
def softmax_naive(z): e = np.exp(z); return e / e.sum()
def softmax(z):
    z = z - z.max(axis=-1, keepdims=True)
    e = np.exp(z); return e / e.sum(axis=-1, keepdims=True)
def log_softmax(z):
    m = z.max(axis=-1, keepdims=True)
    return z - m - np.log(np.exp(z - m).sum(axis=-1, keepdims=True))

z = np.array([2.0, 1.0, 0.1])
print("softmax:", np.round(softmax(z), 4), "sum", softmax(z).sum())
print("shift invariance:", np.allclose(softmax(z), softmax(z + 100)))
big = np.array([1000.0, 999.0])
with np.errstate(over="ignore", invalid="ignore"):
    print("naive on big logits:", softmax_naive(big))
print("stable on big logits:", np.round(softmax(big), 4), " log:", np.round(log_softmax(big), 4))
```

## Temperature

`softmax(z / T)`. T < 1 sharpens towards argmax, T > 1 flattens towards uniform. This is exactly the
`temperature` parameter when sampling from an LLM, and the softened targets used in knowledge distillation.

```python run
import numpy as np
z = np.array([2.0, 1.0, 0.1])
for T in [0.1, 0.5, 1.0, 2.0, 10.0]:
    e = np.exp((z - z.max()) / T); print(f"T={T:<4} {np.round(e / e.sum(), 3)}")
```

## Softmax regression from scratch

Gradient of mean cross-entropy wrt the logits: `(P - Y) / n` with Y one-hot. Wrt weights: `Xᵀ(P - Y)/n`.

```python run
import numpy as np
rng = np.random.default_rng(0)                     # 3 Gaussian blobs, 50 points each, 4 features
centers = np.array([[0, 0, 0, 0], [2, 2, 0, 0], [0, 2.5, 2, 1]])
y = np.repeat(np.arange(3), 50)
X = centers[y] + rng.normal(0, 1.0, size=(150, 4))
X = (X - X.mean(0)) / X.std(0)
n, d = X.shape; K = 3
Y = np.eye(K)[y]                                   # one-hot
W = np.zeros((d, K)); b = np.zeros(K)
for step in range(301):
    Z = X @ W + b
    Z -= Z.max(1, keepdims=True)
    P = np.exp(Z); P /= P.sum(1, keepdims=True)
    if step % 100 == 0:
        print(f"step {step} loss {-np.mean(np.log(P[np.arange(n), y])):.4f}")
    G = (P - Y) / n
    W -= 0.5 * X.T @ G; b -= 0.5 * G.sum(0)
print("train accuracy:", round(float(np.mean(P.argmax(1) == y)), 3))
```

Step 0 loss is `ln 3 ≈ 1.0986`: uniform predictions, the sanity check from module 02.

**One-vs-rest** (K binary classifiers) is the alternative; softmax is a single model whose probabilities
are coherent (sum to 1). For multi-label problems use independent sigmoids instead.

## Exercise: stable softmax for a batch

Implement a row-wise stable softmax for a 2-D array and print the result rounded to 4 decimals.

```python exercise id=softmax
import numpy as np
Z = np.array([[1.0, 2.0, 3.0], [1000.0, 1000.0, 1000.0]])
def softmax(Z):
    # TODO: subtract the row max, exponentiate, normalize each row
    return Z
print(np.round(softmax(Z), 4))
```

```text expect id=softmax
[[0.09   0.2447 0.6652]
 [0.3333 0.3333 0.3333]]
```
```python solution id=softmax
import numpy as np
Z = np.array([[1.0, 2.0, 3.0], [1000.0, 1000.0, 1000.0]])
def softmax(Z):
    Z = Z - Z.max(axis=1, keepdims=True)
    E = np.exp(Z)
    return E / E.sum(axis=1, keepdims=True)
print(np.round(softmax(Z), 4))
```

## Exercise: the gradient wrt logits

For logits `z` and true class 2, print the gradient of `-log softmax(z)[2]` with respect to `z`, rounded to 4.

```python exercise id=smgrad
import numpy as np
z = np.array([1.0, 0.5, 2.0])
target = 2
# TODO: p - onehot(target)
print(np.round(np.zeros(3), 4))
```

```text expect id=smgrad
[ 0.2312  0.1402 -0.3715]
```
```python solution id=smgrad
import numpy as np
z = np.array([1.0, 0.5, 2.0])
target = 2
p = np.exp(z - z.max()); p /= p.sum()
p[target] -= 1
print(np.round(p, 4))
```

## Interview check

**Q: How do you make softmax numerically stable?**
> Subtract the maximum logit before exponentiating. Softmax is invariant to a constant shift, so the result is unchanged but the largest exponent is e⁰ and nothing overflows. For the loss, compute log-softmax via logsumexp rather than log(softmax).

**Q: What is the gradient of softmax cross-entropy wrt the logits?**
> softmax(z) - onehot(y). It is bounded in [-1, 1] per component and pushes the correct logit up and others down in proportion to their probability.

**Q: What does temperature do?**
> Divides logits by T before softmax. T→0 approaches argmax (greedy decoding), T=1 is the model distribution, T>1 flattens it (more diverse samples). Distillation uses T>1 to expose the teacher's relative preferences among wrong classes.

**Q: Softmax vs sigmoid outputs?**
> Softmax for mutually exclusive classes (one label), probabilities sum to 1. Independent sigmoids for multi-label, each output its own Bernoulli. With 2 classes, softmax on two logits equals a sigmoid on their difference.

**Q: Why are the softmax weights not identifiable?**
> Adding the same vector to every class's weight row leaves all probabilities unchanged, so there are infinitely many optima. Regularization or fixing one class's logit to zero (as binary logistic regression does) removes the ambiguity.
