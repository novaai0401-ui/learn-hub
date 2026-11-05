---
title: "Experiment: n-gram vs neural language model"
description: A head-to-head on a tiny corpus where the neural model generalises to word pairs it never saw and the count model cannot.
minutes: 15
objectives:
  - Train a neural bigram LM with embeddings in numpy
  - Compare its held-out perplexity with a smoothed count model
  - Explain where the neural model's advantage comes from
---

## Explain it like I'm 10

A counting model is like a kid who only repeats sentences they have heard word for word. If they heard "the cat runs"
but never "the dog runs", they think "the dog runs" is very strange, even though dogs and cats do the same things.

A neural model is like a kid who notices "cats and dogs show up in the same kinds of sentences, so they are similar".
Then "the dog runs" sounds fine even if they never heard it. Sharing what you learned between similar words is called
**generalisation**.

**Example below:** training text has "cat runs" but never "dog runs". We test both models on "dog runs".

Now the full adult version.

## The setup

Training sentences put `cat` and `dog` in the same contexts (`the _ eats`, `a _ sleeps`), but only `cat` is ever followed
by `runs`. The test asks for `P(runs | dog)`.

- **Count model:** add-k smoothed bigram. It has no idea `dog` is like `cat`, so `P(runs | dog)` is just the smoothing
  floor.
- **Neural model:** embedding `E[w]` (dimension 2), then logits `E[w] @ W + b`, softmax, trained with cross-entropy
  (Bengio 2003, shrunk to a bigram). Because `cat` and `dog` are pushed towards the same next-word distribution, their
  embeddings become similar and `runs` leaks over to `dog`.

```python run
import numpy as np
from collections import Counter, defaultdict

train = ("the cat eats . the dog eats . a cat sleeps . a dog sleeps . the cat runs . a cat runs . "
         "the dog eats . a dog sleeps .").split()
vocab = sorted(set(train)); ix = {w: i for i, w in enumerate(vocab)}; V = len(vocab)
pairs = np.array([(ix[a], ix[b]) for a, b in zip(train, train[1:])])

counts = defaultdict(Counter)
for a, b in zip(train, train[1:]):
    counts[a][b] += 1
def p_count(b, a, k=0.1):
    return (counts[a][b] + k) / (sum(counts[a].values()) + k * V)

rng = np.random.default_rng(0)
E = rng.normal(0, 0.1, (V, 2)); W = rng.normal(0, 0.1, (2, V)); bias = np.zeros(V)
for step in range(200):
    x, y = pairs[:, 0], pairs[:, 1]
    h = E[x]; logits = h @ W + bias
    p = np.exp(logits - logits.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
    g = p.copy(); g[np.arange(len(y)), y] -= 1; g /= len(y)
    dW = h.T @ g; dh = g @ W.T
    W -= 1.0 * dW; bias -= 1.0 * g.sum(0)
    np.add.at(E, x, -1.0 * dh)
    E -= 0.01 * E; W -= 0.01 * W          # weight decay

def p_neural(b, a):
    l = E[ix[a]] @ W + bias
    q = np.exp(l - l.max()); q /= q.sum()
    return float(q[ix[b]])

for a, b in [("cat", "runs"), ("dog", "runs"), ("dog", "eats")]:
    print(f"P({b}|{a})  count={p_count(b, a):.3f}  neural={p_neural(b, a):.3f}")
c, d = E[ix["cat"]], E[ix["dog"]]
print("cos(cat, dog) =", round(float(c @ d / np.linalg.norm(c) / np.linalg.norm(d)), 3))
```

The count model puts only its smoothing floor on `dog runs`; the neural model gives it a sizeable share because the
`cat` and `dog` embeddings have converged
(cosine about 0.86). The price is that it is less sure about the pair it did see (`P(runs|cat)` about 0.20 against 0.44):
it smooths by **similarity** instead of spreading a uniform floor, which is a better guess about language. That is the whole case for neural LMs in one table, and the reason a 2003 idea
became GPT once it was scaled up. Full build: [neural bigram](/learn/llm-internals/01-language-modelling/03-neural-bigram).

## Exercise: held-out perplexity

Compute the perplexity of both models on the held-out sentence `the dog runs .` (3 predictions:
the->dog, dog->runs, runs->.). Use the `p_count` and `p_neural` functions above (the setup is repeated for you). Print
both rounded to 3 and which one is lower.

```python exercise id=heldout-ppl
import numpy as np, math
from collections import Counter, defaultdict
train = ("the cat eats . the dog eats . a cat sleeps . a dog sleeps . the cat runs . a cat runs . "
         "the dog eats . a dog sleeps .").split()
vocab = sorted(set(train)); ix = {w: i for i, w in enumerate(vocab)}; V = len(vocab)
pairs = np.array([(ix[a], ix[b]) for a, b in zip(train, train[1:])])
counts = defaultdict(Counter)
for a, b in zip(train, train[1:]): counts[a][b] += 1
def p_count(b, a, k=0.1): return (counts[a][b] + k) / (sum(counts[a].values()) + k * V)
rng = np.random.default_rng(0)
E = rng.normal(0, 0.1, (V, 2)); W = rng.normal(0, 0.1, (2, V)); bias = np.zeros(V)
for step in range(200):
    x, y = pairs[:, 0], pairs[:, 1]
    h = E[x]; logits = h @ W + bias
    p = np.exp(logits - logits.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
    g = p.copy(); g[np.arange(len(y)), y] -= 1; g /= len(y)
    dW = h.T @ g; dh = g @ W.T
    W -= dW; bias -= g.sum(0); np.add.at(E, x, -dh); E -= 0.01 * E; W -= 0.01 * W
def p_neural(b, a):
    l = E[ix[a]] @ W + bias; q = np.exp(l - l.max()); q /= q.sum(); return float(q[ix[b]])

test = "the dog runs .".split()
def ppl(pfn):
    return 0.0  # TODO: exp of the mean negative log prob over the 3 transitions
pc, pn = ppl(p_count), ppl(p_neural)
print(round(pc, 3), round(pn, 3), "neural" if pn < pc else "count")
```

```python solution id=heldout-ppl
import numpy as np, math
from collections import Counter, defaultdict
train = ("the cat eats . the dog eats . a cat sleeps . a dog sleeps . the cat runs . a cat runs . "
         "the dog eats . a dog sleeps .").split()
vocab = sorted(set(train)); ix = {w: i for i, w in enumerate(vocab)}; V = len(vocab)
pairs = np.array([(ix[a], ix[b]) for a, b in zip(train, train[1:])])
counts = defaultdict(Counter)
for a, b in zip(train, train[1:]): counts[a][b] += 1
def p_count(b, a, k=0.1): return (counts[a][b] + k) / (sum(counts[a].values()) + k * V)
rng = np.random.default_rng(0)
E = rng.normal(0, 0.1, (V, 2)); W = rng.normal(0, 0.1, (2, V)); bias = np.zeros(V)
for step in range(200):
    x, y = pairs[:, 0], pairs[:, 1]
    h = E[x]; logits = h @ W + bias
    p = np.exp(logits - logits.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
    g = p.copy(); g[np.arange(len(y)), y] -= 1; g /= len(y)
    dW = h.T @ g; dh = g @ W.T
    W -= dW; bias -= g.sum(0); np.add.at(E, x, -dh); E -= 0.01 * E; W -= 0.01 * W
def p_neural(b, a):
    l = E[ix[a]] @ W + bias; q = np.exp(l - l.max()); q /= q.sum(); return float(q[ix[b]])

test = "the dog runs .".split()
def ppl(pfn):
    nll = [-math.log(pfn(b, a)) for a, b in zip(test, test[1:])]
    return math.exp(sum(nll) / len(nll))
pc, pn = ppl(p_count), ppl(p_neural)
print(round(pc, 3), round(pn, 3), "neural" if pn < pc else "count")
```

```text expect id=heldout-ppl
5.269 2.364 neural
```

## Caveats

**The capacity lesson.** Try it: set the embedding size to 4, train 400 steps and drop the weight decay. The neural model
then memorises the training pairs, `P(runs|dog)` collapses to about 0.01, and its held-out perplexity becomes *worse* than
the count model's. Generalisation came from the bottleneck (2 dimensions) and regularisation, which force similar words to
share parameters. Big models generalise for subtler reasons (lots of data, implicit regularisation of SGD), but the
principle is the same: the model must not be able to store every case separately.

This is a toy: 30 words, and the smoothing constant `k` changes the count model's numbers a lot. The real historical
evidence is Bengio et al. (2003) and Mikolov's RNN LM (2010), which beat well-tuned Kneser-Ney n-grams on standard
corpora. Real n-gram systems also backed off to unigram counts, which helps them on unseen pairs.

## Interview check

**Q: Why does a neural LM generalise better than an n-gram?**
> Words live in a continuous embedding space, so evidence about one word transfers to words with similar vectors. An n-gram table treats every context as unrelated.

**Q: What did Bengio's 2003 model look like?**
> Concatenated embeddings of the previous n-1 words, a tanh hidden layer, and a softmax over the vocabulary, trained jointly by backprop. The softmax over a big vocabulary was the bottleneck.

**Q: How do you compare two language models fairly?**
> Perplexity on the same held-out text with the same tokenisation; perplexities across different tokenisers are not comparable, so use bits per byte or per character then.

**Q: What made neural LMs win in practice?**
> Recurrent LMs (Mikolov 2010), then LSTMs, beat tuned Kneser-Ney on benchmarks, and GPUs made them affordable; Transformers then made them parallel and scalable.

**Q: Where would an n-gram still be useful today?**
> As a fast baseline, for data deduplication and contamination checks (n-gram overlap), in speculative decoding drafts, and in very low-resource settings.
