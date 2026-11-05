---
title: Token embeddings, sinusoidal and learned positions
description: The embedding table, weight tying, why self-attention is permutation-invariant, and the two classic ways to inject position.
minutes: 14
objectives:
  - Explain the embedding lookup and weight tying with the output head
  - Show that attention without positions is permutation-equivariant
  - Implement sinusoidal positional encodings and explain learned ones
---

## Explain it like I'm 10

A model cannot do maths on the word "cat", so each token is swapped for a list of numbers called an embedding. Think of it as a secret code card for every token, kept in one big box of cards. Similar words end up with similar cards after training.

There is a second problem. The attention part of the model looks at all the tokens like a pile of cards on a table, with no idea which came first. "Dog bites man" and "man bites dog" would look the same. So we also hand each token a note saying where it sits.

- **Sinusoidal positions**: the note is made from waves, like a set of clocks ticking at different speeds. Reading all the clock hands together tells you the position, and it works for any position.
- **Learned positions**: the model just learns one card per seat number, seat 1 to seat 1024. Simple, but there is no card for seat 1025.

Tiny example: token "cat" in seat 3 gets "cat card + seat-3 note" added together.

Words to know:
- **Embedding**: the list of numbers standing for one token.
- **Embedding table**: the big grid holding one embedding per token in the vocabulary.
- **Weight tying**: reusing the same table to turn the model's final numbers back into token scores.
- **Permutation-invariant/equivariant**: shuffling the inputs just shuffles the outputs, so order is invisible.
- **Positional encoding**: extra numbers that tell the model each token's position.
- **Extrapolate**: work on lengths longer than anything seen in training.

## The embedding table

An embedding is a learned V x d matrix `wte`; token id i selects row i. It is mathematically `onehot(i) @ wte`,
implemented as an index for speed. Input to the first transformer block is `wte[ids] + position_info`.

**Weight tying** (GPT-2, many small models) reuses `wte` as the output projection: `logits = h @ wte.T`. It saves
V x d parameters (38.6M of GPT-2 small's 124M) and makes "input meaning" and "output meaning" share a space.
Large models often untie them.

## Attention has no idea of order

Self-attention computes weighted averages over a *set*. Permute the input tokens and the outputs are permuted the
same way, nothing else changes. "dog bites man" and "man bites dog" would look identical. So position must be
injected.

```python run
import numpy as np
rng = np.random.default_rng(0)
X = rng.normal(size=(4, 8)); Wq, Wk, Wv = (rng.normal(size=(8, 8)) for _ in range(3))
def attn(X):
    s = (X @ Wq) @ (X @ Wk).T / np.sqrt(8)
    w = np.exp(s - s.max(1, keepdims=True)); w /= w.sum(1, keepdims=True)
    return w @ (X @ Wv)
perm = [2, 0, 3, 1]
print("permutation-equivariant:", np.allclose(attn(X)[perm], attn(X[perm])))
```

## Sinusoidal encodings (original transformer)

```text
PE[pos, 2i]   = sin(pos / 10000^(2i/d))
PE[pos, 2i+1] = cos(pos / 10000^(2i/d))
```

Each pair of dimensions is a clock with a different frequency, from fast (period 2 pi) to very slow
(period 10000 x 2 pi). Two properties make it good: it is defined for any position (no table limit), and
`PE[pos + k]` is a fixed **rotation** of `PE[pos]` for each frequency pair, so relative offsets are linearly
accessible. The dot product `PE[a] . PE[b]` depends only on `a - b`.

```python run
import numpy as np
def sinusoidal(T, d):
    pos = np.arange(T)[:, None]; i = np.arange(d // 2)[None, :]
    ang = pos / 10000 ** (2 * i / d)
    pe = np.zeros((T, d)); pe[:, 0::2] = np.sin(ang); pe[:, 1::2] = np.cos(ang)
    return pe
pe = sinusoidal(50, 16)
print("row 1:", np.round(pe[1, :6], 4))
print("PE[3].PE[7] =", round(float(pe[3] @ pe[7]), 4), " PE[20].PE[24] =", round(float(pe[20] @ pe[24]), 4))
```

Same offset (4), same dot product: the relative-position property.

## Learned absolute positions

GPT-2 and BERT simply learn a `wpe` table of shape (max_len, d): 1024 x 768 for GPT-2. Simple and works well
within the trained length, but it **cannot extrapolate** past max_len (there is no row 1025) and positions seen
rarely in training are undertrained. Modern decoder LLMs use RoPE (next lesson) instead.

## Exercise: tied-embedding parameter saving

GPT-2 small has V = 50257, d = 768, a 1024-position learned table. Print the parameter counts of `wte`, `wpe`, and
how many parameters weight tying saves, as integers.

```python exercise id=tie
V, d, T = 50257, 768, 1024
# TODO
print(0, 0, 0)
```

```text expect id=tie
38597376 786432 38597376
```

```python solution id=tie
V, d, T = 50257, 768, 1024
wte = V * d; wpe = T * d
print(wte, wpe, wte)
```

## Interview check

**Q: Why does a transformer need positional information?**
> Self-attention is permutation-equivariant: it treats the input as a set. Without positions, reordering tokens only reorders outputs, so word order is invisible.

**Q: Why sines and cosines at geometric frequencies?**
> Each frequency pair encodes position as an angle; shifting position by k rotates every pair by a fixed angle, so relative offsets are a linear function of the encoding and dot products depend only on the offset. It also extends to any length.

**Q: What are the drawbacks of learned absolute positions?**
> They are capped at the trained maximum length and do not extrapolate, rare positions get few updates, and they encode absolute rather than relative position.

**Q: What is weight tying and why use it?**
> Sharing the input embedding matrix with the output projection (logits = h @ wte.T). It cuts V x d parameters and often improves small models. Big models frequently untie to give the output head its own capacity.

**Q: Are positional encodings added or concatenated?**
> Added in the original transformer, GPT-2 and BERT. Adding keeps the width d; the model learns to use different subspaces. RoPE instead rotates queries and keys inside attention and adds nothing to the residual stream.
