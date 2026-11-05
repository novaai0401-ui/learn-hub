---
title: From averaging to queries, keys and values
description: Derive attention in four steps, from a uniform average of the past to data-dependent weights computed by query-key dot products.
minutes: 16
objectives:
  - Build causal averaging with a lower-triangular matrix multiply
  - Replace uniform weights with softmax of query-key scores
  - Explain the roles of Q, K and V and the shapes involved
---

## Explain it like I'm 10

Attention is how each word gathers useful information from earlier words. The simplest version just averages all earlier words. The smart version lets each word decide which earlier words matter most.

Imagine a classroom where every student holds three things. A **question** card: "what am I looking for?" A **name tag**: "here is what I am about." And a **notebook** of useful facts. A student compares their question with everyone's name tag. The better the match, the more of that notebook they copy and mix into their own.

Tiny example: the word "it" in "the cat drank because it was thirsty" might match the name tag of "cat" strongly, so it copies mostly from "cat"'s notebook. Weights like 0.7 for "cat" and 0.3 spread over the rest always add up to 1.

Rule: a word may only look at words before it, never peek ahead. That is the causal mask.

Words to know:
- **Query (Q)**: the question a token asks.
- **Key (K)**: the label a token shows so others can find it.
- **Value (V)**: the information a token passes on when someone attends to it.
- **Dot product**: multiply two lists number by number and add up; a big result means a good match.
- **Softmax**: turns match scores into weights that add up to 1.
- **Causal mask**: hides future tokens so each token sees only the past.
- **Self-attention / cross-attention**: Q, K and V from the same text, versus Q from one text and K, V from another.

## Step 1: let each token see the past by averaging

The simplest way for position t to use context is to average the vectors at positions 0..t. With a
lower-triangular matrix of weights that sum to 1 per row, this is one matrix multiply: `out = W @ X`.

```python run
import numpy as np
X = np.array([[1.0, 0.0], [0.0, 1.0], [1.0, 1.0], [3.0, -1.0]])    # 4 tokens, d = 2
T = len(X)
W = np.tril(np.ones((T, T))); W = W / W.sum(1, keepdims=True)
print(np.round(W, 3))
print(np.round(W @ X, 3))
```

## Step 2: the same thing via softmax and a mask

Start from zero scores, set future positions to minus infinity, softmax each row. `exp(-inf) = 0`, so the future
gets weight 0 and the past is uniform. This form is what lets the weights become *learned*.

```python run
import numpy as np
T = 4
scores = np.zeros((T, T))
scores = np.where(np.tril(np.ones((T, T))) == 1, scores, -np.inf)
w = np.exp(scores - scores.max(1, keepdims=True)); w /= w.sum(1, keepdims=True)
print(np.round(w, 3))
```

## Step 3: data-dependent weights

Uniform averaging treats every past token as equally relevant. Instead each token emits:

* a **query** `q = x Wq`: "what am I looking for?"
* a **key** `k = x Wk`: "what do I contain?"
* a **value** `v = x Wv`: "what do I pass on if you attend to me?"

The affinity of token i for token j is `q_i . k_j`. Softmax over j (masked to j <= i) gives the weights; the
output is the weighted sum of values. Separating keys from values lets a token be *found* by one feature and
*contribute* another.

## Step 4: in matrix form

```text
Q = X Wq   (T, dk)     K = X Wk   (T, dk)     V = X Wv   (T, dv)
S = Q K^T / sqrt(dk)   (T, T)     A = softmax(S + mask)  (rows sum to 1)
out = A V   (T, dv)
```

```python run
import numpy as np
rng = np.random.default_rng(0)
T, d, dk = 4, 8, 4
X = rng.normal(size=(T, d))
Wq, Wk, Wv = (rng.normal(size=(d, dk)) * 0.5 for _ in range(3))
Q, K, V = X @ Wq, X @ Wk, X @ Wv
S = Q @ K.T / np.sqrt(dk)
S = np.where(np.tril(np.ones((T, T), bool)), S, -np.inf)
A = np.exp(S - S.max(1, keepdims=True)); A /= A.sum(1, keepdims=True)
out = A @ V
print("attention weights:\n", np.round(A, 3))
print("row sums:", np.round(A.sum(1), 6))
print("out shape:", out.shape)
```

Row 0 attends only to itself (weight 1). Every row sums to 1. The weights are no longer uniform: they depend on
the content.

**Self-attention** means Q, K and V all come from the same sequence. **Cross-attention** (encoder-decoder, module
05) takes Q from the decoder and K, V from the encoder output.

## Exercise: attention by hand

Compute causal single-head attention for the given Q, K, V (no scaling, scores used as they are). Print the
weight matrix and output to 4 dp.

```python exercise id=byhand
import numpy as np
Q = np.array([[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]])
K = np.array([[1.0, 0.0], [1.0, 1.0], [0.0, 1.0]])
V = np.array([[1.0, 2.0], [3.0, 4.0], [5.0, 6.0]])
# TODO: S = Q K^T, causal mask, softmax, A @ V
A = np.zeros((3, 3)); out = np.zeros((3, 2))
print(np.round(A, 4))
print(np.round(out, 4))
```

```text expect id=byhand
[[1.     0.     0.    ]
 [0.2689 0.7311 0.    ]
 [0.2119 0.5761 0.2119]]
[[1.     2.    ]
 [2.4621 3.4621]
 [3.     4.    ]]
```

```python solution id=byhand
import numpy as np
Q = np.array([[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]])
K = np.array([[1.0, 0.0], [1.0, 1.0], [0.0, 1.0]])
V = np.array([[1.0, 2.0], [3.0, 4.0], [5.0, 6.0]])
S = Q @ K.T
S = np.where(np.tril(np.ones((3, 3), bool)), S, -np.inf)
A = np.exp(S - S.max(1, keepdims=True)); A /= A.sum(1, keepdims=True)
out = A @ V
print(np.round(A, 4))
print(np.round(out, 4))
```

Check row 1 by hand: scores q1.k0 = 0 and q1.k1 = 1, so weights are 1/(1+e) = 0.2689 and e/(1+e) = 0.7311, and
the output is 0.2689 x [1,2] + 0.7311 x [3,4] = [2.4621, 3.4621].

## Interview check

**Q: Explain queries, keys and values without jargon.**
> Each token asks a question (query), advertises what it holds (key) and offers content (value). A token's output is the average of everyone's values, weighted by how well their keys match its query.

**Q: What are the shapes in single-head attention?**
> X is (T, d). Q and K are (T, dk), V is (T, dv). Scores QK^T are (T, T), softmax over the last axis, output AV is (T, dv). With a batch and heads: (B, H, T, dk) and (B, H, T, T) scores.

**Q: Why have separate key and value projections?**
> The feature used to decide relevance need not be the information you want to retrieve. Separate projections let a token be matched on one property and contribute another.

**Q: What does row i of the attention matrix mean?**
> The distribution over positions that token i reads from; it sums to 1 and, with a causal mask, is zero for j > i.

**Q: Self-attention vs cross-attention?**
> In self-attention Q, K and V come from the same sequence. In cross-attention, queries come from one sequence (the decoder) and keys and values from another (the encoder output or image features).
