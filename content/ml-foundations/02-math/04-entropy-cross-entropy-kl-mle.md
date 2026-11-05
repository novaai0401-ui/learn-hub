---
title: Entropy, cross-entropy, KL divergence and maximum likelihood
description: Information theory from scratch, why cross-entropy is the classification loss, KL divergence and its asymmetry, and how MLE produces MSE and cross-entropy.
minutes: 18
objectives:
  - Compute entropy, cross-entropy and KL divergence by hand
  - Show that minimizing cross-entropy equals maximizing likelihood
  - Derive MSE as Gaussian MLE
---

## Explain it like I'm 10

These ideas measure surprise, and they give us the scoring rule that trains almost every classifier and chatbot.

- **Entropy**: a friend who always picks vanilla never surprises you (low entropy); one who picks randomly from 4 flavours always surprises you a bit (high). Entropy is average surprise.
- **Cross-entropy**: your surprise when you believe one thing and reality is another. As a loss, it punishes being confidently wrong.
- **KL divergence**: the extra surprise from believing the wrong thing instead of the truth. It is zero only when belief matches reality, and differs depending on which way round you measure.
- **Maximum likelihood**: pick the explanation that makes what you saw most likely. Seven heads in 10 flips suggests a heads chance of 7 in 10.

Tiny example: the answer is "dog". Saying dog with 80% costs about 0.22; saying dog with 1% costs about 4.6.

Words to know:

- **Surprise**: minus the log of a probability; rarer is more surprising.
- **Nats / bits**: units of surprise, from natural log or log base 2.
- **One-hot label**: 1 for the right class, 0 elsewhere.
- **Likelihood**: how probable the data is under given parameters.
- **NLL**: negative log-likelihood, the quantity we minimize.
- **MSE**: mean squared error, which is maximum likelihood under bell-curve noise.
- **MAP**: maximum likelihood plus a prior belief.

## Entropy: average surprise

The **surprise** of an event with probability p is `-log p` (rare events are surprising). **Entropy**
is the expected surprise: `H(p) = -Σ p(x) log p(x)`. It is the average number of nats (natural log)
or bits (log₂) needed to encode samples from p. Uniform distributions have maximum entropy; a
certain outcome has zero.

## Cross-entropy and KL divergence

**Cross-entropy** `H(p, q) = -Σ p(x) log q(x)`: the average surprise when the truth is p but you
believe q. **KL divergence** `KL(p || q) = Σ p log(p/q) = H(p, q) - H(p)`: the *extra* surprise from
using q instead of p. KL is ≥ 0, equals 0 only when p = q, and is **not symmetric**.

In classification the true label is one-hot, so `H(p) = 0` and cross-entropy reduces to
`-log q(correct class)`. Minimizing cross-entropy, minimizing KL to the labels and maximizing the
log-likelihood are the **same optimization**.

```python run
import numpy as np
def H(p): p = np.asarray(p); return float(-(p[p > 0] * np.log(p[p > 0])).sum())
def CE(p, q): p, q = np.asarray(p), np.asarray(q); return float(-(p * np.log(q)).sum())
def KL(p, q): return CE(p, q) - H(p)

print("entropy fair coin (nats):", round(H([0.5, 0.5]), 4), " bits:", round(H([0.5, 0.5]) / np.log(2), 4))
print("entropy biased coin:", round(H([0.9, 0.1]), 4))
print("entropy uniform over 4:", round(H([0.25] * 4), 4), "= log 4 =", round(np.log(4), 4))

p = [0.7, 0.2, 0.1]; q = [0.5, 0.3, 0.2]
print("H(p,q):", round(CE(p, q), 4), " KL(p||q):", round(KL(p, q), 4), " KL(q||p):", round(KL(q, p), 4))

label = [0, 1, 0]
for pred in ([0.1, 0.8, 0.1], [0.4, 0.3, 0.3], [0.98, 0.01, 0.01]):
    print("pred", pred, "loss", round(CE(label, pred), 4))
```

The confidently wrong prediction costs 4.6 nats: cross-entropy punishes overconfidence hard. A model
that predicts uniformly over K classes has loss `log K`, a useful sanity check at step 0 of training
(for a 50,000-token vocabulary, about 10.8).

**Forward vs reverse KL**: `KL(p||q)` (fit q to data p) is *mass-covering*: q must put probability
wherever p does. `KL(q||p)` is *mode-seeking*: q may collapse onto one mode. Variational inference uses
the reverse; distillation and PPO-style penalties use KL between model distributions.

## Maximum likelihood estimation (MLE)

Choose parameters θ that make the observed data most probable: `θ* = argmax Π p(xᵢ | θ)`. Products of
small numbers underflow, so maximize the **log-likelihood** `Σ log p(xᵢ | θ)`, or equivalently minimize
the **negative log-likelihood (NLL)**.

* Coin flips with k heads in n: the MLE is `p = k/n`.
* Gaussian noise `y = f(x) + ε, ε ~ N(0, σ²)`: NLL = `Σ (y - f(x))² / 2σ² + const`. **MSE is Gaussian MLE.**
* Bernoulli/categorical labels: NLL = binary/categorical **cross-entropy**.
* Laplace noise gives MAE. Adding a Gaussian prior on weights (MAP) gives L2 regularization; a Laplace prior gives L1.

```python run
import numpy as np
flips = np.array([1, 0, 1, 1, 0, 1, 1, 1, 0, 1])    # 7 heads in 10
ps = np.linspace(0.01, 0.99, 99)
nll = [-(flips * np.log(p) + (1 - flips) * np.log(1 - p)).sum() for p in ps]
print("MLE by search:", round(float(ps[int(np.argmin(nll))]), 2), " closed form k/n:", flips.mean())

rng = np.random.default_rng(0)
data = rng.normal(5.0, 2.0, size=1000)
print("Gaussian MLE mean, std:", round(float(data.mean()), 2), round(float(data.std()), 2))
```

The MLE of the Gaussian variance divides by n (biased); the unbiased estimator divides by n-1.

## Exercise: average cross-entropy of a batch

`probs` holds predicted class probabilities for 4 examples, `labels` the true class indices.
Print the mean negative log probability of the correct class, rounded to 4 decimals.

```python exercise id=batchce
import numpy as np
probs = np.array([[0.7, 0.2, 0.1],
                  [0.1, 0.1, 0.8],
                  [0.3, 0.4, 0.3],
                  [0.25, 0.5, 0.25]])
labels = np.array([0, 2, 0, 1])
# TODO: use fancy indexing probs[np.arange(n), labels]
print(0.0)
```

```text expect id=batchce
0.6192
```
```python solution id=batchce
import numpy as np
probs = np.array([[0.7, 0.2, 0.1],
                  [0.1, 0.1, 0.8],
                  [0.3, 0.4, 0.3],
                  [0.25, 0.5, 0.25]])
labels = np.array([0, 2, 0, 1])
loss = -np.log(probs[np.arange(len(labels)), labels]).mean()
print(round(float(loss), 4))
```

## Exercise: KL is asymmetric

Print `KL(p||q)` and `KL(q||p)` for `p = [0.9, 0.1]`, `q = [0.5, 0.5]`, rounded to 4 decimals, one per line.

```python exercise id=kl
import numpy as np
p = np.array([0.9, 0.1]); q = np.array([0.5, 0.5])
# TODO
print(0.0)
print(0.0)
```

```text expect id=kl
0.3681
0.5108
```
```python solution id=kl
import numpy as np
p = np.array([0.9, 0.1]); q = np.array([0.5, 0.5])
kl = lambda a, b: float((a * np.log(a / b)).sum())
print(round(kl(p, q), 4))
print(round(kl(q, p), 4))
```

## In PyTorch (static)

```python
import torch, torch.nn.functional as F
logits = torch.tensor([[2.0, 0.5, -1.0]])
target = torch.tensor([0])
F.cross_entropy(logits, target)          # takes LOGITS, applies log_softmax internally
F.nll_loss(F.log_softmax(logits, -1), target)   # identical
F.kl_div(F.log_softmax(logits, -1), torch.tensor([[0.7, 0.2, 0.1]]), reduction="batchmean")
# kl_div expects log-probs as input and probs as target: KL(target || input)
```

## Interview check

**Q: Why use cross-entropy rather than MSE for classification?**
> Cross-entropy is the NLL of a categorical/Bernoulli model, so it is the principled MLE loss. With sigmoid/softmax outputs its gradient with respect to the logits is simply (p - y), which stays large when the model is confidently wrong; MSE through a sigmoid has an extra σ'(z) factor that vanishes when saturated, so learning stalls. MSE with sigmoid is also non-convex for logistic regression.

**Q: Relationship between entropy, cross-entropy and KL?**
> H(p, q) = H(p) + KL(p||q). With fixed data p, minimizing cross-entropy over q is minimizing KL. KL is non-negative (Gibbs' inequality) and asymmetric.

**Q: Show MSE is maximum likelihood.**
> Assume y = f(x) + ε with ε Gaussian, variance σ². The log-likelihood of each point is -(y - f(x))²/(2σ²) - log(σ√2π). Summing and dropping constants, maximizing it is minimizing Σ(y - f(x))².

**Q: What loss would you expect at initialization for a 10-class classifier?**
> About ln 10 ≈ 2.30, since a well-initialized model outputs nearly uniform probabilities. A much higher starting loss means overconfident logits (bad init or a bug).

**Q: MLE vs MAP?**
> MLE maximizes P(data|θ). MAP maximizes P(data|θ)P(θ), adding a prior. A zero-mean Gaussian prior on weights adds an L2 penalty; a Laplace prior adds L1. With lots of data they converge.
