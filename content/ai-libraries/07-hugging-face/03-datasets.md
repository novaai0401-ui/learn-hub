---
title: Hugging Face datasets
description: load_dataset, Arrow-backed memory mapping, map with batched=True, filter, train_test_split, streaming and caching.
minutes: 13
objectives:
  - Load, map, filter and split a dataset
  - Explain why batched map and Arrow memory mapping matter
  - Choose streaming for datasets larger than disk or memory
---

## Explain it like I'm 10

**What it is for:** getting training data, often millions of rows, cleaned and ready without running out of memory.

**Analogy:** a library with a reading room. You do not carry every book home (load it all into memory). You read
pages straight off the shelf when you need them. That is **memory mapping**: the data stays in a file on disk, and
the computer reads only the parts you touch. **Apache Arrow** is the tidy shelf format: every column is stored as one
long strip, so reading a column is quick.

**`map`** means "do this to every row", like stamping every book. **`batched=True`** means "stamp 1,000 books at
once", which is much faster than one at a time. **Streaming** means reading the books as they arrive on a conveyor
belt, without ever storing the whole library.

**Tiny example:** `ds.filter(lambda r: len(r["text"]) > 20)` keeps only longer rows.

## The real API

```python
from datasets import load_dataset

ds = load_dataset("imdb")                                  # DatasetDict: {"train", "test", "unsupervised"}
train = ds["train"].shuffle(seed=0).select(range(2000))
train = train.filter(lambda r: len(r["text"]) > 200)

def tokenize(batch):                                       # batch is a dict of lists
    return tok(batch["text"], truncation=True, max_length=256)

train = train.map(tokenize, batched=True, batch_size=1000, num_proc=4, remove_columns=["text"])
split = train.train_test_split(test_size=0.1, seed=0)
split["train"].set_format("torch", columns=["input_ids", "attention_mask", "label"])

big = load_dataset("HuggingFaceFW/fineweb", split="train", streaming=True)   # IterableDataset
for row in big.take(3):
    print(row["text"][:80])

ds_local = load_dataset("json", data_files={"train": "train.jsonl"})
train.push_to_hub("me/my-dataset", private=True)
```

* Results of `map` are **cached** on disk, keyed by a fingerprint of the function and arguments. Rerunning is
  instant. Change the function and the cache is invalidated.
* `batched=True` cuts per-row Python overhead and lets fast tokenizers work on a whole batch in Rust.
* With `streaming=True` you get an `IterableDataset`: no random access, `shuffle` uses a buffer, and there is no `len`.

## Runnable: a columnar mini dataset

```python run
class MiniDataset:
    def __init__(self, columns):
        self.cols = columns                                  # column name -> list (columnar, like Arrow)
    def __len__(self):
        return len(next(iter(self.cols.values())))
    def __getitem__(self, i):
        return {k: v[i] for k, v in self.cols.items()}
    def map(self, fn, batched=False, batch_size=2, remove_columns=()):
        keep = [k for k in self.cols if k not in remove_columns]
        out = {k: [] for k in keep}
        calls = 0
        step = batch_size if batched else 1
        for s in range(0, len(self), step):
            batch = {k: v[s:s + step] for k, v in self.cols.items()}
            res = fn(batch) if batched else {k: [v] for k, v in fn({k: b[0] for k, b in batch.items()}).items()}
            calls += 1
            for k in keep:
                out[k].extend(batch[k])
            for k, v in res.items():
                out.setdefault(k, []).extend(v)
        print("fn calls:", calls)
        return MiniDataset(out)
    def filter(self, pred):
        keep = [i for i in range(len(self)) if pred(self[i])]
        return MiniDataset({k: [v[i] for i in keep] for k, v in self.cols.items()})

ds = MiniDataset({"text": ["good film", "bad", "great acting here", "meh", "superb"], "label": [1, 0, 1, 0, 1]})
tok = ds.map(lambda b: {"n_words": [len(t.split()) for t in b["text"]]}, batched=True, batch_size=2)
print(tok[2])
one = ds.map(lambda r: {"n_words": len(r["text"].split())})
print(one.cols["n_words"] == tok.cols["n_words"])
print(len(ds.filter(lambda r: r["label"] == 1)))
```

## Exercise: deterministic split

Implement `train_test_split(n, test_size, seed)` that returns `(train_idx, test_idx)` by permuting `range(n)` with
`np.random.default_rng(seed)` and taking the **first** `ceil(n * test_size)` indices as test. Both lists are returned
sorted. Print the test indices and the sizes.

```python exercise id=split
import math
import numpy as np

def train_test_split(n, test_size, seed):
    # TODO
    return [], []

tr, te = train_test_split(10, 0.25, seed=0)
print(te, len(tr), len(te))
print(train_test_split(10, 0.25, seed=0) == (tr, te))
```

```text expect id=split
[2, 4, 6] 7 3
True
```

```python solution id=split
import math
import numpy as np

def train_test_split(n, test_size, seed):
    perm = np.random.default_rng(seed).permutation(n)
    k = math.ceil(n * test_size)
    return sorted(perm[k:].tolist()), sorted(perm[:k].tolist())

tr, te = train_test_split(10, 0.25, seed=0)
print(te, len(tr), len(te))
print(train_test_split(10, 0.25, seed=0) == (tr, te))
```

## Interview check

**Q: Why is `datasets` fast on data bigger than RAM?**
> Data is stored as Apache Arrow files and memory-mapped, so the operating system pages in only what you touch. Columnar layout makes column access and zero-copy conversion to numpy, pandas or torch cheap.

**Q: Why use `batched=True` in `map`?**
> One Python call per batch instead of per row, and tokenizers process the whole batch in Rust in parallel. It is often ten times faster or more. Batched functions may also return a different number of rows, which is how you chunk long documents.

**Q: When does `map` recompute instead of using the cache?**
> When the fingerprint changes: a different function body, arguments or input dataset. Lambdas that capture changing globals can defeat caching. Pass `load_from_cache_file=False` to force recomputation.

**Q: Streaming versus downloading?**
> Stream when the dataset is too big to store or you only need part of it. You give up random access, exact shuffling (a buffer is used instead), `len`, and multi-epoch caching. Download when you will iterate many epochs.

**Q: How do you avoid evaluation leakage with near-duplicate rows?**
> Deduplicate before splitting (exact hashing plus near-duplicate detection such as MinHash), and split by group (document, user or source) rather than by row. Then check for overlap between splits explicitly.
