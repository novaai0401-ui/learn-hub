---
title: Residuals, LayerNorm, RMSNorm and pre-norm
description: Why deep transformers need residual connections, what LayerNorm and RMSNorm compute, and why every modern LLM puts the norm before each sublayer.
minutes: 15
objectives:
  - Explain the residual stream and why it keeps gradients alive
  - Implement LayerNorm and RMSNorm and compare them
  - Contrast post-norm and pre-norm and their training stability
---

## Explain it like I'm 10

A transformer is a tall stack of layers. Two tricks stop a tall stack from falling over.

- **Residual connection**: each layer does not rewrite the message; it adds a small edit on top. Picture a shared whiteboard that every layer reads and writes a note on, without erasing the rest. Because the original message always passes straight through, the learning signal can travel back down to the first layers.
- **Normalisation**: before each layer, the numbers for each token are rescaled to a standard size, so nothing gets too loud or too quiet. RMSNorm is a simpler, cheaper version of LayerNorm that only fixes the size, not the average.

Modern models put the normalising step before each layer (pre-norm). That keeps the straight-through path clean and makes training steadier.

Tiny example: the token numbers 3 and 4 have an average square of (9 + 16 + 0 + 0) / 4 = 6.25 across four slots; the square root is 2.5, so RMSNorm divides by 2.5 and gets 1.2 and 1.6.

Words to know:
- **Residual stream**: the running set of numbers each layer adds to.
- **Gradient**: the learning signal saying how to change each number.
- **LayerNorm**: subtract the average, divide by the spread, then apply a learned scale and shift.
- **RMSNorm**: divide by the root mean square and apply a learned scale only.
- **Pre-norm / post-norm**: normalise before the layer versus after adding its result.
- **BatchNorm**: normalising across a batch of examples; transformers avoid it.

## The residual stream

Each block *adds* to its input instead of replacing it: `x = x + attn(norm(x))`, then `x = x + mlp(norm(x))`.
Think of x as a shared "residual stream" that every layer reads from and writes into. Two consequences:

* **Gradients have a highway.** d(x + f(x))/dx = I + f'(x), so even if f's gradient is tiny the identity path
  carries the signal to early layers. Without residuals, a 96-layer stack does not train.
* **Layers start near identity.** With small init on the output projections, a fresh deep model behaves like a
  shallow one and gradually uses depth. GPT-2 scales the output projection init by 1/sqrt(2 x n_layers)
  because each layer adds two contributions to the stream.

```python run
import numpy as np
rng = np.random.default_rng(0)
d, L = 64, 50
for residual in (False, True):
    x = rng.normal(size=d); g = np.eye(d)                       # track the Jacobian dx_L/dx_0
    for _ in range(L):
        W = rng.normal(size=(d, d)) * (0.5 / np.sqrt(d))
        J = W if not residual else np.eye(d) + W
        g = J @ g
    print("residual" if residual else "plain   ", "gradient norm after", L, "layers:", f"{np.linalg.norm(g):.3e}")
```

Without the identity path the gradient shrinks geometrically to essentially zero.

## LayerNorm and RMSNorm

**LayerNorm** normalises each token vector across its features, then applies a learned scale and shift:

```text
LN(x) = g * (x - mean(x)) / sqrt(var(x) + eps) + b
```

**RMSNorm** (Zhang and Sennrich 2019) drops the mean-centering and the bias:

```text
RMSNorm(x) = g * x / sqrt(mean(x^2) + eps)
```

It is cheaper (one reduction instead of two), works as well in practice, and is used by Llama, Mistral, Qwen,
Gemma and T5. Note normalisation is per token, over the d features, unlike BatchNorm (per feature, over the
batch), which suits variable-length sequences and autoregressive inference with batch size 1.

```python run
import numpy as np
def layernorm(x, g, b, eps=1e-5):
    mu = x.mean(-1, keepdims=True); var = x.var(-1, keepdims=True)
    return g * (x - mu) / np.sqrt(var + eps) + b
def rmsnorm(x, g, eps=1e-6):
    return g * x / np.sqrt((x * x).mean(-1, keepdims=True) + eps)
x = np.array([[1.0, 2.0, 3.0, 10.0]])
ln = layernorm(x, np.ones(4), np.zeros(4)); rn = rmsnorm(x, np.ones(4))
print("LN :", np.round(ln, 4), "mean", round(float(ln.mean()), 4), "std", round(float(ln.std()), 4))
print("RMS:", np.round(rn, 4), "rms", round(float(np.sqrt((rn ** 2).mean())), 4))
```

## Post-norm vs pre-norm

* **Post-norm** (original 2017 transformer, BERT): `x = LN(x + f(x))`. The norm sits on the residual path, so
  gradients to early layers must pass through every LN. Needs learning-rate warmup and is unstable when deep.
* **Pre-norm** (GPT-2 onward, all modern LLMs): `x = x + f(LN(x))`, plus a **final norm** before the output head.
  The residual path is a clean identity, so training is stable without careful warmup. Downside: the stream's
  magnitude grows with depth.

## Exercise: implement RMSNorm

Implement RMSNorm with a learned gain and eps = 1e-6 and apply it to each row. Print the result (4 dp) and the
RMS of each output row (4 dp).

```python exercise id=rms
import numpy as np
x = np.array([[3.0, 4.0, 0.0, 0.0], [1.0, 1.0, 1.0, 1.0]])
g = np.array([1.0, 1.0, 2.0, 0.5])
def rmsnorm(x, g, eps=1e-6):
    # TODO
    return x
y = rmsnorm(x, g)
print(np.round(y, 4))
print(np.round(np.sqrt((rmsnorm(x, np.ones(4)) ** 2).mean(-1)), 4))
```

```text expect id=rms
[[1.2 1.6 0.  0. ]
 [1.  1.  2.  0.5]]
[1. 1.]
```

```python solution id=rms
import numpy as np
x = np.array([[3.0, 4.0, 0.0, 0.0], [1.0, 1.0, 1.0, 1.0]])
g = np.array([1.0, 1.0, 2.0, 0.5])
def rmsnorm(x, g, eps=1e-6):
    return g * x / np.sqrt((x * x).mean(-1, keepdims=True) + eps)
y = rmsnorm(x, g)
print(np.round(y, 4))
print(np.round(np.sqrt((rmsnorm(x, np.ones(4)) ** 2).mean(-1)), 4))
```

Row 1 by hand: mean of squares is (9 + 16)/4 = 6.25, rms 2.5, so [1.2, 1.6, 0, 0].

## Interview check

**Q: Why do transformers use residual connections?**
> They give gradients an identity path (the Jacobian is I + f'), so deep stacks train, and they let each layer make small additive edits to a shared residual stream rather than re-encoding everything.

**Q: LayerNorm vs RMSNorm?**
> LayerNorm subtracts the mean, divides by the standard deviation, then scales and shifts. RMSNorm only divides by the root mean square and scales, with no bias. RMSNorm is cheaper and empirically as good, so Llama-family models use it.

**Q: Why LayerNorm rather than BatchNorm in transformers?**
> LayerNorm normalises each token over its features, independent of other examples, so it works with variable sequence lengths, padding, tiny batches and batch-size-1 autoregressive decoding. BatchNorm's batch statistics are unreliable there and differ between training and inference.

**Q: Pre-norm vs post-norm?**
> Post-norm applies LN after the residual addition (original transformer, BERT); pre-norm applies it to the sublayer input and leaves the residual path untouched (GPT-2 onward). Pre-norm trains deep models stably with less warmup; it needs a final norm before the head.

**Q: Why does GPT-2 scale residual projection init by 1/sqrt(2N)?**
> Each of N layers adds two contributions (attention and MLP) to the residual stream, so its variance grows with 2N. Scaling those output projections keeps the stream's variance roughly constant at initialisation.
