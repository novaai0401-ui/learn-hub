---
title: Word embeddings and word2vec (2003 to 2014)
description: The distributional hypothesis, Bengio 2003 neural LM, word2vec skip-gram, and embeddings learned from a tiny corpus.
minutes: 14
objectives:
  - Explain the distributional hypothesis
  - Build word vectors from co-occurrence counts and SVD
  - Explain skip-gram with negative sampling and the analogy result
---

## Explain it like I'm 10

You can guess what a strange word means from the words around it. "I spread some blarf on my toast" and "blarf comes
from cows": blarf is probably butter. Computers do the same. They give every word a list of numbers, its **embedding**,
like a home address on a map, so that words used in similar sentences live close together. "Cat" and "dog" end up as
neighbours; "cat" and "carburettor" end up far apart.

**Example:** "cat" might be (0.9, 0.1) and "dog" (0.8, 0.2): close. "car" might be (0.1, 0.9): far away.

A **vector** is just a list of numbers. **Similarity** between two words is measured by how much their vectors point the
same way (**cosine similarity**: 1 means same direction, 0 means unrelated).

Now the full adult version.

## The idea

The **distributional hypothesis** (Harris, 1954; Firth, 1957: "you shall know a word by the company it keeps"): words in
similar contexts have similar meanings. Classic methods built a word-by-context count matrix and reduced it with SVD
(latent semantic analysis, 1990).

Bengio et al. (2003) learned embeddings jointly with a neural language model, which fixed the n-gram sparsity problem:
"cat" and "dog" share statistical strength because their vectors are close. Collobert and Weston (2008 to 2011) showed
pretrained embeddings help many NLP tasks.

**word2vec** (Mikolov et al., Google, 2013) made it fast enough for billions of words with two shallow models: CBOW
(predict a word from its context) and **skip-gram** (predict the context from a word), trained with **negative
sampling** (tell true context words apart from random ones). It produced the famous analogy result
`king - man + woman is closest to queen`. GloVe (Stanford, 2014) did the same from global co-occurrence counts.

## Embeddings from counts, live

```python run
import numpy as np
corpus = ("the cat drinks milk . the dog drinks water . the cat chases the mouse . "
          "the dog chases the cat . a kitten drinks milk . a puppy drinks water .").split()
vocab = sorted(set(corpus)); idx = {w: i for i, w in enumerate(vocab)}
M = np.zeros((len(vocab), len(vocab)))
for i, w in enumerate(corpus):
    for j in range(max(0, i - 1), min(len(corpus), i + 2)):   # window of 1 word each side
        if j != i:
            M[idx[w], idx[corpus[j]]] += 1
P = M / M.sum()                                                 # positive pointwise mutual information
with np.errstate(divide="ignore"):
    pmi = np.log(P / (P.sum(1, keepdims=True) * P.sum(0, keepdims=True)))
U, S, Vt = np.linalg.svd(np.maximum(pmi, 0))
E = U[:, :4] * S[:4]                      # 4-dimensional word vectors

def cos(a, b):
    va, vb = E[idx[a]], E[idx[b]]
    return float(va @ vb / (np.linalg.norm(va) * np.linalg.norm(vb)))

for a, b in [("cat", "dog"), ("kitten", "puppy"), ("milk", "water"), ("cat", "water"), ("drinks", "mouse")]:
    print(f"{a:7}{b:7}{cos(a, b):+.3f}")
```

Words that appear in the same slots (cat and dog, milk and water) get cosine near 1; words from different slots get much
lower scores, from 30 words of text. **PPMI** (positive pointwise mutual information) reweights counts by how much more
often two words co-occur than chance; raw counts would make every word look similar to "the". Levy and Goldberg (2014)
showed skip-gram with negative sampling implicitly factorises a shifted PMI matrix, so this count-and-SVD method and
word2vec are close relatives.

## What embeddings could not do

One vector per word means "bank" (river) and "bank" (money) share a vector. **Contextual** embeddings from ELMo (2018),
then BERT and GPT, give each occurrence its own vector depending on the sentence. Deeper: [word2vec from
scratch](/learn/ml-foundations/11-architectures/03-embeddings-and-word2vec) and
[embeddings in LLMs](/learn/llm-internals/03-embeddings-and-positions/01-embeddings-sinusoidal-learned).

## Exercise: the analogy arithmetic

Given these hand-made 2D vectors (dimension 0 is "royalty", dimension 1 is "femaleness"), compute
`king - man + woman` and return the nearest other word by cosine.

```python exercise id=analogy
import numpy as np
vec = {"king": np.array([0.9, 0.1]), "queen": np.array([0.9, 0.9]),
       "man": np.array([0.1, 0.1]), "woman": np.array([0.1, 0.9]), "apple": np.array([0.0, 0.5])}
target = np.zeros(2)  # TODO: king - man + woman
def cos(a, b): return float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b)))
best = max((w for w in vec if w not in ("king", "man", "woman")), key=lambda w: cos(vec[w], target))
print(np.round(target, 2).tolist(), best)
```

```python solution id=analogy
import numpy as np
vec = {"king": np.array([0.9, 0.1]), "queen": np.array([0.9, 0.9]),
       "man": np.array([0.1, 0.1]), "woman": np.array([0.1, 0.9]), "apple": np.array([0.0, 0.5])}
target = vec["king"] - vec["man"] + vec["woman"]
def cos(a, b): return float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b)))
best = max((w for w in vec if w not in ("king", "man", "woman")), key=lambda w: cos(vec[w], target))
print(np.round(target, 2).tolist(), best)
```

```text expect id=analogy
[0.9, 0.9] queen
```

Note the exclusion of the input words. Without it, the nearest vector to `king - man + woman` in real word2vec is often
"king" itself. Analogy results are partly an artefact of that rule, a point later papers made (Nissim et al., 2020).

## Interview check

**Q: What is the distributional hypothesis?**
> Words that occur in similar contexts tend to have similar meanings. All embedding methods exploit it.

**Q: Skip-gram vs CBOW?**
> Skip-gram predicts surrounding words from the centre word, better for rare words; CBOW predicts the centre word from the averaged context, faster.

**Q: What is negative sampling?**
> Instead of a softmax over the whole vocabulary, train a binary classifier to tell the true context word from a few randomly sampled words, which makes training cheap.

**Q: Main limitation of word2vec?**
> One static vector per word type, so polysemous words get a blend of senses; contextual models (ELMo, BERT, GPT) fixed that.

**Q: Are analogies proof embeddings capture meaning?**
> Partly. The famous examples depend on excluding the input words and on cherry-picking; they show linear structure for some relations, not general understanding. Embeddings also absorb social biases from the corpus.
