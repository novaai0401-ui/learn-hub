---
title: Embeddings and word2vec
description: One-hot vs dense embeddings, an embedding layer as a lookup table, skip-gram with negative sampling derived and trained in numpy on a tiny corpus, similarity and analogies, and how embeddings feed transformers.
minutes: 22
objectives:
  - Explain embeddings as learned dense vectors and an embedding layer as a lookup
  - Derive and implement skip-gram with negative sampling
  - Evaluate embeddings with cosine similarity
---

## Explain it like I'm 10

An **embedding** turns a word (or any item) into a short list of numbers, chosen so similar things get similar lists. Then a computer can see "cat" is closer to "dog" than to "carburettor". Every chatbot starts this way.

The old way, **one-hot**, gives each word its own switch on a panel of 50,000 switches, so every word is equally different from every other.

Story: you learn about a new classmate from who they hang out with; two children who always sit with the same friends are probably alike. **word2vec** learns the same way: words that keep appearing near the same neighbours get similar numbers.

Training is a guessing game. Shown "king" and a real neighbour "rules", the computer should say "together". Shown "king" and a random word like "meows", it should say "not together". Those random pairs are **negative samples**, sparing it from scoring all 50,000 words each time.

Tiny example: looking up word number 2 in a 4-row table just reads row 2, the same as multiplying a one-hot switch panel by the table.

Where the picture stops working: word2vec gives one fixed list per word, so river "bank" and money "bank" are mixed. Transformers make lists that change with context.

Words to know:

- **Embedding layer**: the lookup table of learned vectors.
- **Skip-gram**: predicting neighbours from the centre word.
- **Cosine similarity**: comparing embeddings by direction.
- **Static / contextual embeddings**: one vector per word, or one depending on the sentence.

## From one-hot to dense vectors

One-hot vectors for a 50,000-word vocabulary are 50,000-dimensional, sparse, and every pair of words is
equally distant: "cat" is no closer to "dog" than to "carburettor". An **embedding** maps each token to
a dense vector (say 300 numbers) learned so that similar tokens get similar vectors.

An **embedding layer** is just a matrix `E` of shape (vocab, dim); looking up token i is row `E[i]`,
which equals `onehot(i) @ E` without the multiply. Its gradient only touches the rows used in the batch
(sparse updates). Every LLM starts with one: token ids go in, vectors come out.

## The distributional hypothesis and skip-gram

"You shall know a word by the company it keeps" (Firth). **Skip-gram** (word2vec, Mikolov et al. 2013):
for each centre word, predict the words within a window around it. Two matrices: input vectors `V`
(centre) and output vectors `U` (context).

Full softmax over the vocabulary is expensive, so use **negative sampling**: for each true
(centre, context) pair, also draw k random "negative" words, and train a binary classifier:

`L = -log σ(u_o · v_c) - Σₖ log σ(-u_k · v_c)`

Gradients (with s = σ(u·v)): for the positive, `∂L/∂v_c = (s_o - 1) u_o` and `∂L/∂u_o = (s_o - 1) v_c`;
for each negative, `∂L/∂v_c += s_k u_k` and `∂L/∂u_k = s_k v_c`. Negatives are drawn from the unigram
distribution raised to the 3/4 power, which boosts rare words.

```python setup
import numpy as np
corpus = ("the king rules the kingdom . the queen rules the kingdom . "
          "the king is a man . the queen is a woman . a man walks . a woman walks . "
          "the dog barks . the cat meows . a dog runs . a cat runs . "
          "the dog eats food . the cat eats food . the king eats food . the queen eats food . ") * 8
tokens = corpus.split()
vocab = sorted(set(tokens)); idx = {w: i for i, w in enumerate(vocab)}
ids = np.array([idx[w] for w in tokens])

def skipgram_pairs(ids, window=2):
    pairs = []
    for i, c in enumerate(ids):
        for j in range(max(0, i - window), min(len(ids), i + window + 1)):
            if j != i:
                pairs.append((c, ids[j]))
    return np.array(pairs)

def cosine_neighbours(E, word, k=3):
    En = E / np.linalg.norm(E, axis=1, keepdims=True)
    sims = En @ En[idx[word]]
    order = [i for i in np.argsort(-sims) if vocab[i] != word and vocab[i] != "."]
    return [(vocab[i], round(float(sims[i]), 2)) for i in order[:k]]
```

The hidden `setup` cell builds a tiny repetitive corpus, a vocabulary, the (centre, context) pairs and a
cosine-neighbour helper.

```python run
pairs = skipgram_pairs(ids)
print("vocab size:", len(vocab), " tokens:", len(tokens), " training pairs:", len(pairs))
print("first pairs:", [(vocab[a], vocab[b]) for a, b in pairs[:4]])

rng = np.random.default_rng(0)
V_, D, K, lr = len(vocab), 16, 4, 0.05
V = rng.normal(0, 0.1, (V_, D)); U = np.zeros((V_, D))
counts = np.bincount(ids, minlength=V_); noise = counts ** 0.75; noise /= noise.sum()
sig = lambda z: 1 / (1 + np.exp(-z))
for epoch in range(5):
    total = 0.0
    for c, o in pairs[rng.permutation(len(pairs))]:
        negs = rng.choice(V_, size=K, p=noise)
        v = V[c]
        s_o = sig(U[o] @ v); s_k = sig(U[negs] @ v)
        total += -np.log(s_o + 1e-9) - np.log(1 - s_k + 1e-9).sum()
        grad_v = (s_o - 1) * U[o] + s_k @ U[negs]
        U[o] -= lr * (s_o - 1) * v
        U[negs] -= lr * s_k[:, None] * v
        V[c] -= lr * grad_v
    if epoch in (0, 4):
        print(f"epoch {epoch} mean loss {total / len(pairs):.3f}")
for w in ["king", "dog", "cat"]:
    print(w, "->", cosine_neighbours(V, w))
```

With a corpus this small and repetitive, words that appear in the same contexts (king/queen,
dog/cat) end up near each other. Other neighbours are noisier (try "walks"): 5 epochs on 544 tokens is very little. On real corpora (billions of words) this produces the famous
analogies `king - man + woman ≈ queen`.

## From word2vec to transformers

word2vec gives one **static** vector per word: "bank" has the same vector for river and money.
Transformers start from a learned token embedding plus positional information, and their layers produce
**contextual** embeddings that depend on the whole sentence. Sentence-embedding models (used in RAG) pool
those into one vector per text, trained with contrastive losses that look a lot like negative sampling.

```python
# PyTorch (static)
import torch.nn as nn
emb = nn.Embedding(num_embeddings=50_000, embedding_dim=768, padding_idx=0)
vectors = emb(token_ids)          # (batch, seq) int64 -> (batch, seq, 768)
# Weight tying: GPT-style models reuse emb.weight as the output projection (lm_head.weight = emb.weight)
```

## Exercise: an embedding lookup is a one-hot matmul

Show that `onehot(ids) @ E` equals `E[ids]` and print the looked-up rows.

```python exercise id=lookup
import numpy as np
E = np.arange(12, dtype=float).reshape(4, 3)
ids = np.array([2, 0, 2])
# TODO: build one-hot (3, 4), compare with fancy indexing
print(False)
print(E[:0])
```

```text expect id=lookup
True
[[6. 7. 8.]
 [0. 1. 2.]
 [6. 7. 8.]]
```
```python solution id=lookup
import numpy as np
E = np.arange(12, dtype=float).reshape(4, 3)
ids = np.array([2, 0, 2])
onehot = np.eye(4)[ids]
print(np.array_equal(onehot @ E, E[ids]))
print(E[ids])
```

## Exercise: negative-sampling loss

For a centre vector `v`, a true context vector `u_o` and two negatives, print the loss
`-log σ(u_o·v) - Σ log σ(-u_k·v)` rounded to 4.

```python exercise id=sgns
import numpy as np
v = np.array([0.5, -0.2, 0.1])
u_o = np.array([1.0, 0.0, 0.5])
u_neg = np.array([[0.2, 0.1, -0.3], [-0.5, 0.4, 0.0]])
sig = lambda z: 1 / (1 + np.exp(-z))
# TODO
print(0.0)
```

```text expect id=sgns
1.7157
```
```python solution id=sgns
import numpy as np
v = np.array([0.5, -0.2, 0.1])
u_o = np.array([1.0, 0.0, 0.5])
u_neg = np.array([[0.2, 0.1, -0.3], [-0.5, 0.4, 0.0]])
sig = lambda z: 1 / (1 + np.exp(-z))
loss = -np.log(sig(u_o @ v)) - np.log(sig(-(u_neg @ v))).sum()
print(round(float(loss), 4))
```

## Interview check

**Q: What is an embedding and why not use one-hot vectors?**
> A learned dense vector representation of a discrete item. One-hot vectors are huge, sparse and carry no similarity information; embeddings are compact, and training places items used in similar contexts close together, so models generalize across related items.

**Q: Explain skip-gram with negative sampling.**
> For each centre word, real context words within a window are positives and k words sampled from a smoothed unigram distribution are negatives. A logistic loss pushes the centre's input vector to have a high dot product with positive context output vectors and a low one with negatives. It avoids the full softmax over the vocabulary, turning it into k+1 binary problems.

**Q: Skip-gram vs CBOW?**
> Skip-gram predicts context words from the centre word, works better for rare words and small data. CBOW predicts the centre word from the averaged context, is faster and smooths over frequent words.

**Q: Static vs contextual embeddings?**
> word2vec/GloVe assign one vector per word type regardless of context, so polysemy is merged. Transformer hidden states are contextual: the same token gets different vectors depending on the surrounding text.

**Q: How do you evaluate embeddings?**
> Intrinsically with word-similarity benchmarks and analogy tasks via cosine similarity; extrinsically, and more meaningfully, by downstream task performance (classification, retrieval recall@k).
