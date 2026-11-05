---
title: The full decoder-only forward pass and parameter counting
description: Assemble embeddings, N pre-norm blocks, a final norm and the LM head into a working GPT forward pass, then count GPT-2's 124M parameters exactly.
minutes: 16
objectives:
  - Write the complete GPT forward pass in numpy and compute its initial loss
  - Count parameters for any GPT configuration and reproduce GPT-2 small's 124,439,808
  - Use the 12 L d^2 approximation and the 6N FLOPs-per-token rule
---

## Explain it like I'm 10

This lesson snaps all the pieces together into a working GPT. Token numbers go in, each becomes an embedding plus a position note, then passes up through a stack of identical blocks (attention, then MLP, each adding to the whiteboard), gets one last normalising step, and finally turns into a score for every possible next token.

Think of a factory line: raw material passes through the same kind of station many times, gets a final polish, and comes out as a next-token guess.

We also learn to count the model's adjustable numbers. Each block has about 12 times the width squared of them, so a model with 12 layers of width 768 has about 85 million in its blocks, plus about 39 million in the token table: around 124 million in total.

Tiny example: a brand-new model with 20 possible tokens should start with a loss of about the natural log of 20, roughly 3, because it is guessing evenly. If it starts much higher, something is broken.

Words to know:
- **Decoder-only**: a model that only predicts forward, using a causal mask.
- **Block / layer**: one attention plus one MLP, with norms and residuals.
- **LM head**: the final step that turns numbers into a score per vocabulary token.
- **Parameters**: the learned numbers inside the model.
- **6N rule**: training costs about 6 times the parameter count in operations per token.
- **Sanity check**: a quick test that the numbers look as expected before training.

## The architecture

```text
ids (B, T)
  -> x = wte[ids] + wpe[0:T]                         (B, T, d)
  -> for each of L blocks:
        x = x + Attn(LN1(x))                         causal multi-head self-attention
        x = x + MLP(LN2(x))                          d -> 4d -> d with GELU
  -> x = LN_f(x)
  -> logits = x @ W_head                             (B, T, V)   (W_head may be tied to wte)
  -> loss = cross_entropy(logits[:, t], ids[:, t+1])
```

This is GPT-2 exactly; Llama swaps LayerNorm for RMSNorm, GELU MLP for SwiGLU, learned positions for RoPE, drops
biases, and uses GQA (module 08). The skeleton is identical.

```python run
import numpy as np
text = "the cat sat on the mat. the dog sat on the log. "
chars = sorted(set(text)); V = len(chars); stoi = {c: i for i, c in enumerate(chars)}
data = np.array([stoi[c] for c in text])
T, D, H, L = 8, 16, 2, 2
rng = np.random.default_rng(0); n = lambda *s: rng.normal(0, 0.02, s)
p = {"wte": n(V, D), "wpe": n(T, D), "lnf": (np.ones(D), np.zeros(D)), "head": n(D, V), "blocks": []}
for _ in range(L):
    p["blocks"].append({"ln1": (np.ones(D), np.zeros(D)), "wqkv": n(D, 3 * D), "wo": n(D, D),
                        "ln2": (np.ones(D), np.zeros(D)), "w1": n(D, 4 * D), "w2": n(4 * D, D)})
def ln(x, gb):
    g, b = gb; mu = x.mean(-1, keepdims=True); var = x.var(-1, keepdims=True)
    return g * (x - mu) / np.sqrt(var + 1e-5) + b
def gelu(x): return 0.5 * x * (1 + np.tanh(0.7978845608 * (x + 0.044715 * x ** 3)))
def attn(x, blk):
    B, t, _ = x.shape; hd = D // H
    q, k, v = [z.reshape(B, t, H, hd).transpose(0, 2, 1, 3) for z in np.split(x @ blk["wqkv"], 3, -1)]
    s = q @ k.transpose(0, 1, 3, 2) / np.sqrt(hd)
    s = np.where(np.tril(np.ones((t, t), bool)), s, -1e9)
    a = np.exp(s - s.max(-1, keepdims=True)); a /= a.sum(-1, keepdims=True)
    return (a @ v).transpose(0, 2, 1, 3).reshape(B, t, D) @ blk["wo"]
def forward(ids):
    x = p["wte"][ids] + p["wpe"][: ids.shape[1]]
    for blk in p["blocks"]:
        x = x + attn(ln(x, blk["ln1"]), blk)
        x = x + gelu(ln(x, blk["ln2"]) @ blk["w1"]) @ blk["w2"]
    return ln(x, p["lnf"]) @ p["head"]
xb = np.stack([data[i:i + T] for i in (0, 10, 20)]); yb = np.stack([data[i + 1:i + T + 1] for i in (0, 10, 20)])
logits = forward(xb)
z = logits - logits.max(-1, keepdims=True); lp = z - np.log(np.exp(z).sum(-1, keepdims=True))
loss = -np.take_along_axis(lp, yb[..., None], -1).mean()
print("logits", logits.shape, "| initial loss", round(float(loss), 4), "| ln V =", round(float(np.log(V)), 4))
```

The initial loss is almost exactly ln V: with 0.02 init the logits are near zero and predictions near uniform.
That is the first sanity check you run on any new model. Module 06 adds the backward pass and trains it.

## Counting parameters

Per block (GPT-2 style, with biases): two LayerNorms (2 x 2d), QKV (d x 3d + 3d), attention out (d x d + d),
MLP up (d x 4d + 4d), MLP down (4d x d + d). Ignoring small terms: **12 d^2 per layer**, so the non-embedding
count is about `N = 12 L d^2`.

Rule of thumb for compute: training costs about **6N FLOPs per token** (2N forward, 4N backward) and inference
about **2N per token** (plus attention's T-dependent term).

```python run
def count_gpt(V, T, d, L, tied=True):
    per_layer = 2 * 2 * d + (d * 3 * d + 3 * d) + (d * d + d) + (d * 4 * d + 4 * d) + (4 * d * d + d)
    emb = V * d + T * d
    total = emb + L * per_layer + 2 * d + (0 if tied else d * V)
    return total, per_layer
total, per = count_gpt(50257, 1024, 768, 12)
print("GPT-2 small:", f"{total:,}", "| per layer:", f"{per:,}", "| 12*L*d^2:", f"{12 * 12 * 768 ** 2:,}")
```

## Exercise: GPT-2 XL

GPT-2 XL has V = 50257, T = 1024, d = 1600, L = 48 with tied embeddings. Using the same formula, print the exact
total (comma-separated), then the training FLOPs for 300 billion tokens with the 6N rule using the total, in
scientific notation with 3 significant figures (`f"{x:.2e}"`).

```python exercise id=xl
def count_gpt(V, T, d, L):
    per_layer = 2 * 2 * d + (d * 3 * d + 3 * d) + (d * d + d) + (d * 4 * d + 4 * d) + (4 * d * d + d)
    return V * d + T * d + L * per_layer + 2 * d
# TODO
N = 0
print(f"{N:,}", f"{0.0:.2e}")
```

```text expect id=xl
1,557,611,200 2.80e+21
```

```python solution id=xl
def count_gpt(V, T, d, L):
    per_layer = 2 * 2 * d + (d * 3 * d + 3 * d) + (d * d + d) + (d * 4 * d + 4 * d) + (4 * d * d + d)
    return V * d + T * d + L * per_layer + 2 * d
N = count_gpt(50257, 1024, 1600, 48)
print(f"{N:,}", f"{6 * N * 300e9:.2e}")
```

1,557,611,200 is the "1.5B" GPT-2 XL. Check with the shortcut: 12 x 48 x 1600^2 = 1.47B non-embedding plus
80M of embeddings.

## Interview check

**Q: Walk through a GPT forward pass.**
> Token embedding plus position embedding; L blocks of pre-norm causal multi-head attention and pre-norm MLP, each added to the residual stream; final norm; linear head to vocabulary logits; cross-entropy of position t against token t+1.

**Q: How many parameters in a transformer layer with width d?**
> About 12 d^2: 4 d^2 for Q, K, V and output projections and 8 d^2 for a 4x MLP. Norms and biases are O(d). So N is roughly 12 L d^2 plus V d for embeddings.

**Q: How many FLOPs to train a model?**
> About 6 N D for N parameters and D tokens: 2N per token forward (one multiply-add per weight), twice that backward. A 7B model on 2T tokens is 6 x 7e9 x 2e12 = 8.4e22 FLOPs.

**Q: What initial loss do you expect and why?**
> ln(V), because small initial weights give near-zero logits and near-uniform predictions. A much higher value signals overconfident init or a bug.

**Q: What changes between GPT-2 and Llama?**
> RMSNorm instead of LayerNorm, SwiGLU instead of GELU MLP, RoPE instead of learned positions, no biases, grouped-query attention in larger models, untied embeddings, bigger vocabulary and context. Same decoder-only, pre-norm skeleton.
