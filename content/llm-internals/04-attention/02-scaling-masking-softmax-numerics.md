---
title: Why sqrt(d), causal masks and softmax numerics
description: Show experimentally that dot products grow with dimension and saturate softmax, how masking works in practice, and how to compute softmax safely.
minutes: 15
objectives:
  - Derive that q.k has variance dk and why dividing by sqrt(dk) fixes it
  - Implement causal and padding masks correctly
  - Write a numerically stable softmax and log-softmax
---

## Explain it like I'm 10

This lesson covers three safety rules that keep attention working.

- **Divide by the square root of the size.** When you add up many multiplied numbers, the total tends to get big. Big scores make softmax put nearly all the weight on one word, and then learning stalls. Dividing by the square root of the list length shrinks scores back to a sensible size.
- **Mask before softmax.** To hide future words, we set their scores to "minus infinity" before softmax, so they get weight zero and the rest still add up to 1. Zeroing them afterwards would leave the weights adding up to less than 1.
- **Do softmax safely.** Computers overflow on huge numbers like e to the 1000. Subtracting the biggest score first gives the same answer without blowing up.

Analogy: a microphone with the volume too high just screeches. Turning the gain down lets you hear every voice.

Tiny example: scores 1000, 1001 and 1002 become minus 2, minus 1 and 0 after subtracting the biggest (1002). Softmax gives exactly the same weights as before, with no overflow.

Words to know:
- **Variance**: how spread out numbers are.
- **Saturated softmax**: one weight near 1 and the rest near 0, so gradients almost vanish.
- **Padding mask**: hides filler tokens added to make sequences the same length.
- **Log-softmax / log-sum-exp**: a safe way to compute the logarithm of softmax in one step.
- **NaN**: "not a number", the broken result of something like 0 divided by 0.

## Why divide by sqrt(dk)?

If the components of q and k are independent with mean 0 and variance 1, then `q . k = sum_i q_i k_i` is a sum
of dk terms each with variance 1, so **Var(q . k) = dk** and the standard deviation is sqrt(dk). With dk = 128
scores are typically +-11; softmax of such values is nearly one-hot, and the gradient of a saturated softmax is
almost zero (`p (1 - p)` with p near 1). Dividing by sqrt(dk) restores unit variance at initialisation.

```python run
import numpy as np
rng = np.random.default_rng(0)
for dk in (4, 64, 512):
    q = rng.normal(size=(2000, dk)); k = rng.normal(size=(2000, dk))
    dots = (q * k).sum(1)
    print(f"dk={dk:>3}: var(q.k) = {dots.var():8.2f}   var after /sqrt(dk) = {(dots / np.sqrt(dk)).var():.3f}")

def softmax(z):
    z = z - z.max(); e = np.exp(z); return e / e.sum()
scores = rng.normal(size=8)
for scale in (1, np.sqrt(512)):
    p = softmax(scores * scale)
    print(f"scale {scale:6.2f}: max weight {p.max():.4f}, entropy {-(p * np.log(p + 1e-30)).sum():.4f}")
```

Unscaled scores at dk = 512 put almost all weight on one token: the softmax is saturated and learning stalls.
(Some models instead normalise Q and K, "QK-norm", or use a learned temperature; the goal is the same.)

## Causal masking, in practice

* Mask *scores before softmax* with `-inf` (or a large negative like `-1e9`, or `torch.finfo(dtype).min`), never
  multiply the weights by zero after softmax: the rows would no longer sum to 1.
* A row that is fully masked (e.g. a padding query) gives `exp(-inf)/0 = NaN` with true `-inf`. Using a large
  finite negative avoids NaNs; frameworks special-case it.
* **Padding masks** hide pad tokens in a batch of different-length sequences: mask the *key* positions that are
  padding. In decoder-only training you usually avoid padding by packing documents into full rows separated by
  `<|endoftext|>` (and optionally a block-diagonal mask so documents do not attend to each other).

```python run
import numpy as np
T = 5
causal = np.tril(np.ones((T, T), bool))
lengths = np.array([5, 3])                           # second sequence has 2 pad tokens
key_ok = np.arange(T)[None, :] < lengths[:, None]    # (B, T)
mask = causal[None] & key_ok[:, None, :]             # (B, T, T)
print(mask[1].astype(int))
```

## Stable softmax and log-softmax

`softmax(z) = softmax(z - c)` for any c; choose c = max(z). For the loss use **log-softmax** directly:
`log_softmax(z) = z - max - log(sum(exp(z - max)))` (the log-sum-exp trick). Computing `log(softmax(z))` in two
steps underflows to `log(0) = -inf` for very negative logits. In fp16 the max-subtraction is mandatory: exp(12)
already exceeds fp16's max of 65504.

```python run
import numpy as np
z = np.array([1000.0, 1001.0, 1002.0])
with np.errstate(over="ignore", invalid="ignore"):
    naive = np.exp(z) / np.exp(z).sum()
stable = np.exp(z - z.max()) / np.exp(z - z.max()).sum()
print("naive:", naive, " stable:", np.round(stable, 4))
z2 = np.array([0.0, -800.0])
with np.errstate(divide="ignore"):
    two_step = np.log(np.exp(z2) / np.exp(z2).sum())
lse = z2 - z2.max() - np.log(np.exp(z2 - z2.max()).sum())
print("log(softmax):", two_step, " log-softmax:", lse)
```

## Exercise: stable log-softmax cross-entropy

Implement `cross_entropy(logits, target)` using log-sum-exp so it works for huge logits. Print the loss for each
case to 4 dp.

```python exercise id=lse
import numpy as np
def cross_entropy(logits, target):
    # TODO: -log_softmax(logits)[target], computed stably
    return 0.0
print(round(float(cross_entropy(np.array([2.0, 1.0, 0.1]), 0)), 4))
print(round(float(cross_entropy(np.array([1000.0, 0.0, -1000.0]), 1)), 4))
print(round(float(cross_entropy(np.array([5.0, 5.0, 5.0, 5.0]), 3)), 4))
```

```text expect id=lse
0.417
1000.0
1.3863
```

```python solution id=lse
import numpy as np
def cross_entropy(logits, target):
    m = logits.max()
    lse = m + np.log(np.exp(logits - m).sum())
    return lse - logits[target]
print(round(float(cross_entropy(np.array([2.0, 1.0, 0.1]), 0)), 4))
print(round(float(cross_entropy(np.array([1000.0, 0.0, -1000.0]), 1)), 4))
print(round(float(cross_entropy(np.array([5.0, 5.0, 5.0, 5.0]), 3)), 4))
```

Checks: equal logits over 4 classes give ln 4 = 1.3863; a target 1000 below the max costs exactly 1000.

## Interview check

**Q: Why scale attention scores by 1/sqrt(dk)?**
> With unit-variance q and k components, q.k has variance dk. Large-magnitude scores saturate softmax into near one-hot distributions whose gradients vanish. Dividing by sqrt(dk) keeps score variance near 1 at initialisation regardless of head size.

**Q: Why mask before the softmax instead of zeroing weights after?**
> Masking with -inf before softmax renormalises over the allowed positions so rows still sum to 1. Zeroing after leaves rows summing to less than 1 and leaks gradient structure.

**Q: What happens if an entire row of scores is -inf?**
> softmax computes 0/0 = NaN, which then propagates through the network. Use a large finite negative value, or make sure every query can attend to at least itself.

**Q: Why compute log-softmax directly in the loss?**
> log(softmax(z)) underflows to -inf when a probability is below the smallest float, giving inf loss and NaN gradients. log-sum-exp keeps everything in a safe range and is also cheaper.

**Q: How do you handle variable-length sequences in a batch?**
> Either pad and apply a key padding mask (combined with the causal mask), or pack documents end-to-end into fixed-length rows with separator tokens, optionally with block-diagonal masks. Packing wastes no compute on pads, so pretraining uses it.
