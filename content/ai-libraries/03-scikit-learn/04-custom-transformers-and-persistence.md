---
title: Custom transformers, embeddings in pipelines and persistence
description: Write a TransformerMixin that fits only on training data, plug LLM embeddings into sklearn, and save models safely.
minutes: 14
objectives:
  - Write a stateful custom transformer with fit and transform
  - Use FunctionTransformer for stateless steps
  - Persist pipelines with joblib or skops and know the pickle risk
---

## Explain it like I'm 10

**What it is for:** sometimes no built-in cleaning step does what you need, so you make your own and give it the
same buttons (`fit` and `transform`), so it slots into a pipeline like a Lego brick.

**Analogy:** a cookie cutter you make yourself. As long as it is the standard size, it fits the same tray as the
shop-bought ones. **Stateful** means the step remembers something from the training data (like "the average height
in this class"); **stateless** means it needs no memory (like "turn every word lowercase").

**Saving a model** is like freezing a cooked meal to reheat later. **Pickle** is Python's freezer bag, but opening a
pickle from a stranger can run their code, like accepting a sealed box from a stranger that might contain a prank.

**Tiny example:** a `ClipOutliers` step learns the 1st and 99th percentile at `fit` time and clips new data to that
range at `transform` time.

## A stateful transformer

```python run
import numpy as np
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.utils.validation import check_is_fitted

class ClipOutliers(TransformerMixin, BaseEstimator):
    def __init__(self, low=1.0, high=99.0):
        self.low = low          # store as given, no validation here
        self.high = high

    def fit(self, X, y=None):
        X = np.asarray(X, dtype=float)
        self.lo_ = np.percentile(X, self.low, axis=0)
        self.hi_ = np.percentile(X, self.high, axis=0)
        self.n_features_in_ = X.shape[1]
        return self

    def transform(self, X):
        check_is_fitted(self)
        return np.clip(np.asarray(X, dtype=float), self.lo_, self.hi_)

train = np.array([[1.0], [2.0], [3.0], [4.0], [100.0]])
c = ClipOutliers(low=0, high=75).fit(train)
print(c.hi_.tolist(), c.transform([[50.0], [2.5]]).ravel().tolist())
try:
    ClipOutliers().transform([[1.0]])
except Exception as e:
    print(type(e).__name__)
```

`TransformerMixin` gives `fit_transform` and `set_output` for free. `check_is_fitted` looks for attributes that end in
an underscore.

## LLM embeddings as a feature step

A common production pattern: turn text into embeddings with a model, then train a cheap sklearn classifier on top.
Wrap the embedder as a **stateless** transformer. Here a deterministic hashing embedder stands in for a real
embedding API, which would be something like `client.embeddings.create(model="text-embedding-3-small", input=texts)`.

```python run
import numpy as np, zlib
from sklearn.preprocessing import FunctionTransformer, Normalizer
from sklearn.pipeline import make_pipeline
from sklearn.linear_model import LogisticRegression

def fake_embed(texts, dim=16):
    out = np.zeros((len(texts), dim))
    for i, t in enumerate(texts):
        for w in t.lower().split():
            out[i, zlib.crc32(w.encode()) % dim] += 1.0
    return out

texts = ["refund my order", "where is my refund", "love this app", "great app thanks",
         "refund please", "app is great"]
y = [1, 1, 0, 0, 1, 0]
pipe = make_pipeline(FunctionTransformer(fake_embed), Normalizer(), LogisticRegression())
pipe.fit(texts, y)
print(pipe.predict(["i want a refund", "this app is great"]).tolist())
```

In production you would cache embeddings (they are expensive), batch the API calls, and pin the embedding model
version, because a new model version changes every vector and the classifier must be retrained.

## Persistence

```python
import joblib
joblib.dump(pipe, "model.joblib")            # pickle under the hood; fast for big numpy arrays
pipe = joblib.load("model.joblib")           # only load files you trust: unpickling runs code

import skops.io as sio                       # safer format: no arbitrary code on load
sio.dump(pipe, "model.skops")
unknown = sio.get_untrusted_types(file="model.skops")
pipe = sio.load("model.skops", trusted=unknown)   # review the list before trusting it
```

Pickles are tied to the library versions that wrote them. Save the scikit-learn version next to the model, and
reload in the same version. scikit-learn warns (`InconsistentVersionWarning`) when versions differ.

## Exercise: a top-words transformer

Write a stateful `TopWords` transformer. `fit` learns the `k` most frequent lowercase words, skipping the stop words
in `STOP` and breaking ties alphabetically, and stores them sorted in `vocab_`. `transform` returns, for each text,
a list of 0/1 flags, one per learned word. Print the vocabulary and the transform of two texts.

```python exercise id=topwords
from collections import Counter
from sklearn.base import BaseEstimator, TransformerMixin

STOP = {"a", "an", "the", "and"}

class TopWords(TransformerMixin, BaseEstimator):
    def __init__(self, k=3):
        self.k = k

    def fit(self, X, y=None):
        # TODO: self.vocab_ = sorted list of the k most common non-stop words
        return self

    def transform(self, X):
        # TODO
        return []

tw = TopWords(k=3).fit(["The cat", "the dog", "A cat and the dog", "a bird", "fish fish"])
print(tw.vocab_)
print(tw.transform(["Dog and cat", "bird"]))
```

```text expect id=topwords
['cat', 'dog', 'fish']
[[1, 1, 0], [0, 0, 0]]
```

```python solution id=topwords
from collections import Counter
from sklearn.base import BaseEstimator, TransformerMixin

STOP = {"a", "an", "the", "and"}

class TopWords(TransformerMixin, BaseEstimator):
    def __init__(self, k=3):
        self.k = k

    def fit(self, X, y=None):
        counts = Counter(w for t in X for w in t.lower().split() if w not in STOP)
        ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
        self.vocab_ = sorted(w for w, _ in ranked[: self.k])
        return self

    def transform(self, X):
        out = []
        for t in X:
            words = set(t.lower().split())
            out.append([1 if v in words else 0 for v in self.vocab_])
        return out

tw = TopWords(k=3).fit(["The cat", "the dog", "A cat and the dog", "a bird", "fish fish"])
print(tw.vocab_)
print(tw.transform(["Dog and cat", "bird"]))
```

By hand: after removing stop words, cat=2, dog=2, fish=2, bird=1, so the top 3 are cat, dog and fish, and "bird"
is outside the vocabulary. That is the point of a learned vocabulary: words unseen or rare at fit time map to nothing.

## Interview check

**Q: Why must a custom transformer learn its state in `fit` and not in `transform`?**
> So that the statistics come only from training data. If `transform` computed percentiles from whatever it was given, test data would be scaled with its own statistics, which leaks information and makes train and serve behave differently.

**Q: When is `FunctionTransformer` enough?**
> For stateless functions: log transforms, lowercasing, calling a frozen embedding model. If the step needs anything learned from data (a vocabulary, a mean, a percentile), write a class with `fit`.

**Q: Why is loading a pickle dangerous?**
> Unpickling can execute arbitrary code through `__reduce__`. Only load pickles or joblib files you produced or trust. Use `skops.io` (which refuses unknown types unless you trust them) or ONNX for models from outside, and the same reasoning is why the Hugging Face Hub prefers safetensors.

**Q: You upgraded scikit-learn and a saved model behaves differently. Why?**
> Pickles store object state, not code. A new version may change internals or defaults, and scikit-learn warns with `InconsistentVersionWarning`. Pin the version with the artifact, retrain on upgrade, or export to a version-independent format such as ONNX.

**Q: Why put an embedding model inside the pipeline rather than precomputing?**
> So training and serving apply exactly the same featurization, and the artifact is self-contained. In practice you cache embeddings behind the transformer for cost, and you pin the embedding model version, because changing it changes every feature.
