---
title: "The Transformer: attention is all you need (2017)"
description: Self-attention with queries, keys and values, causal masking, why dropping recurrence enabled scale, and the paper's numbers.
minutes: 15
objectives:
  - Implement scaled dot-product self-attention with a causal mask
  - Explain why the Transformer parallelises and RNNs do not
  - Quote the original paper's results and design choices
---

## Explain it like I'm 10

In attention, the translator looked back at the input book. **Self-attention** is when every word in a sentence looks at
every other word in the **same** sentence to work out what it means. In "the animal didn't cross the road because **it**
was tired", the word "it" looks around and focuses on "animal". Every word does this at the same time, instead of reading
one word after another, which makes it very fast on graphics chips.

Each word asks a question (**query**: "who am I about?"), offers a label (**key**: "I am an animal"), and has information to
share (**value**). A word's query is compared with every key; good matches get more of that word's value.

**Example:** "it" (query: looking for a noun that can be tired) matches "animal" (key: noun, living) strongly and "road"
weakly.

A **causal mask** stops a word from peeking at words that come after it, which you need when the model writes text one
word at a time.

Now the full adult version.

## The paper

Vaswani et al. (Google Brain and Google Research), *Attention Is All You Need*, June 2017, NeurIPS 2017. It removed
recurrence and convolution entirely. Key parts:

| Part | What |
|---|---|
| Scaled dot-product attention | `softmax(Q K^T / sqrt(d_k)) V` |
| Multi-head attention | 8 heads in the base model, each attends in its own subspace |
| Positional encodings | Sinusoids added to embeddings, since attention itself ignores order |
| Block | Attention then feed-forward, each with residual connection and layer norm |
| Results | 28.4 BLEU English-German, 41.8 English-French (big model), new state of the art at a fraction of the training cost (3.5 days on 8 P100 GPUs for the big model) |

## Self-attention in numpy

```python run
import numpy as np
rng = np.random.default_rng(0)
T, d = 4, 8                                  # 4 tokens, model width 8
X = rng.normal(0, 1, (T, d))
Wq, Wk, Wv = (rng.normal(0, d ** -0.5, (d, d)) for _ in range(3))
Q, K, V = X @ Wq, X @ Wk, X @ Wv
scores = Q @ K.T / np.sqrt(d)                # T x T: every token against every token
mask = np.triu(np.ones((T, T), dtype=bool), k=1)
scores[mask] = -np.inf                       # causal: no peeking at the future
A = np.exp(scores - scores.max(1, keepdims=True)); A /= A.sum(1, keepdims=True)
out = A @ V
print(np.round(A, 3))
print("output shape", out.shape)
```

Row t of `A` has zeros after column t: token t only sees tokens 0..t. All T rows are computed in **one matrix multiply**,
which is the point. An RNN needs T sequential steps.

## Why it won

1. **Parallel training.** All positions in a sequence are processed at once. Training throughput on GPUs and TPUs jumped,
   which made the scale of GPT-3 thinkable.
2. **Short paths.** Any token reaches any other in one layer (path length 1, against T for an RNN).
3. **Generality.** Little built-in bias, so the same block works on text, images (ViT, 2020), audio, proteins and actions.

The cost: attention is O(T^2) in sequence length, which drives the long-context research in module 10. Full derivation and
a trainable tiny GPT are in [queries, keys and values](/learn/llm-internals/04-attention/01-queries-keys-values) and
[the transformer block](/learn/llm-internals/05-transformer-block/03-decoder-only-forward-and-params).

## Exercise: why divide by sqrt(d)?

For random unit-variance q and k of dimension d, the dot product has variance d. Estimate it from 2000 samples for d = 4,
64 and 1024 (seeded), with and without dividing by sqrt(d), and print the variances rounded to 1.

```python exercise id=scaling
import numpy as np
rng = np.random.default_rng(0)
for d in [4, 64, 1024]:
    q = rng.normal(0, 1, (2000, d)); k = rng.normal(0, 1, (2000, d))
    dots = np.zeros(2000)  # TODO: row-wise dot products of q and k
    print(d, round(float(dots.var()), 1), round(float((dots / np.sqrt(d)).var()), 1))
```

```python solution id=scaling
import numpy as np
rng = np.random.default_rng(0)
for d in [4, 64, 1024]:
    q = rng.normal(0, 1, (2000, d)); k = rng.normal(0, 1, (2000, d))
    dots = (q * k).sum(1)
    print(d, round(float(dots.var()), 1), round(float((dots / np.sqrt(d)).var()), 1))
```

```text expect id=scaling
4 4.2 1.0
64 61.6 1.0
1024 1070.5 1.0
```

Without scaling, a variance of about 1000 pushes softmax into near one-hot outputs whose gradients vanish. With scaling the
variance stays near 1 whatever the width.

## Interview check

**Q: Write the attention formula.**
> softmax(Q K^T / sqrt(d_k)) V, with Q, K, V linear projections of the inputs; for decoders a causal mask sets future positions to minus infinity before the softmax.

**Q: Why did the Transformer replace RNNs?**
> It processes all positions in parallel, so it trains much faster on GPUs, and every token reaches every other in one step, so long-range dependencies are easier. That made scaling to billions of parameters practical.

**Q: Why positional encodings?**
> Attention is permutation-equivariant, so without position information "dog bites man" equals "man bites dog". The original used fixed sinusoids; modern models mostly use RoPE.

**Q: What is the main cost of self-attention?**
> Time and memory quadratic in sequence length for the score matrix; FlashAttention cuts memory traffic, and sparse, linear and state-space alternatives try to cut the quadratic term.

**Q: Was the Transformer immediately seen as historic?**
> It was well received as a strong translation model; its importance became clear in 2018 when GPT and BERT showed it as the backbone for pretraining. By 2020 it had spread to vision.
