---
title: Dataset, DataLoader and collate
description: Map-style and iterable datasets, batching, shuffling with a seeded generator, collate_fn for padding, and worker processes.
minutes: 14
objectives:
  - Write a map-style Dataset and a custom collate_fn
  - Make shuffling reproducible with a torch.Generator
  - Choose num_workers, pin_memory and drop_last
---

## Explain it like I'm 10

**What it is for:** a model learns from many examples, a few at a time. The **Dataset** knows how to fetch example
number 7. The **DataLoader** grabs a handful of examples (a **batch**), shuffles the order each round, and stacks
them into one grid for the model.

**Analogy:** a teacher with a deck of flash cards. The Dataset is the deck: "give me card 7". The DataLoader shuffles
the deck, deals 4 cards at a time to the class, and starts again when the deck runs out. **Collate** is how the 4
cards are put on one tray. If the cards are sentences of different lengths, collate adds blank spaces (**padding**)
so they line up.

**Tiny example:** 10 examples with `batch_size=4` give batches of 4, 4 and 2 (or just 4 and 4 with `drop_last=True`).

## The real API

```python
import torch
from torch.utils.data import Dataset, DataLoader
from torch.nn.utils.rnn import pad_sequence

class TokenDataset(Dataset):
    def __init__(self, sequences, labels):
        self.seqs, self.labels = sequences, labels
    def __len__(self):
        return len(self.seqs)
    def __getitem__(self, i):
        return torch.tensor(self.seqs[i]), torch.tensor(self.labels[i])

def collate(batch):                                    # list of (seq, label) -> padded tensors + mask
    seqs, labels = zip(*batch)
    x = pad_sequence(seqs, batch_first=True, padding_value=0)
    mask = (x != 0).long()
    return x, mask, torch.stack(labels)

g = torch.Generator().manual_seed(0)
loader = DataLoader(TokenDataset(seqs, labels), batch_size=32, shuffle=True, generator=g,
                    collate_fn=collate, num_workers=4, pin_memory=True,
                    persistent_workers=True, drop_last=True)
```

* **Map-style** datasets implement `__len__` and `__getitem__`. **Iterable** datasets (`IterableDataset`) implement
  `__iter__` for streams (logs, Hugging Face streaming datasets). With workers, each worker gets a copy of an iterable
  dataset, so you must shard by `get_worker_info()` or you will read every record `num_workers` times.
* `num_workers > 0` runs `__getitem__` in subprocesses. On Windows and macOS the start method is spawn, so the
  dataset must be picklable and the entry point needs `if __name__ == "__main__":`.
* Seed workers with `worker_init_fn` for numpy randomness inside augmentations.

## Runnable: a DataLoader in plain Python

```python run
import numpy as np

class DataLoader:
    def __init__(self, dataset, batch_size, shuffle=False, seed=0, drop_last=False, collate_fn=None):
        self.ds, self.bs, self.shuffle, self.drop_last = dataset, batch_size, shuffle, drop_last
        self.rng = np.random.default_rng(seed)        # a generator that advances every epoch
        self.collate = collate_fn or (lambda b: np.stack(b))
    def __len__(self):
        n = len(self.ds)
        return n // self.bs if self.drop_last else -(-n // self.bs)
    def __iter__(self):
        idx = self.rng.permutation(len(self.ds)) if self.shuffle else np.arange(len(self.ds))
        for s in range(0, len(idx), self.bs):
            chunk = idx[s:s + self.bs]
            if self.drop_last and len(chunk) < self.bs:
                return
            yield self.collate([self.ds[i] for i in chunk])

data = [np.array([i, i * 10]) for i in range(10)]
dl = DataLoader(data, batch_size=4, shuffle=True, seed=0)
print("batches per epoch", len(dl))
for epoch in range(2):
    print("epoch", epoch, [b[:, 0].tolist() for b in dl])
print(len(DataLoader(data, 4, drop_last=True)))
```

Two epochs give two different orders from one seeded generator. Re-create the loader with the same seed and you get
the same two orders again. That is reproducibility without repeating the same order every epoch.

## Exercise: a padding collate

Write `collate(batch)` for a batch of `(token_list, label)` pairs: pad on the right with 0 to the longest sequence,
build a mask (1 for real tokens), and return `(x, mask, labels)` as nested lists.

```python exercise id=collate
def collate(batch):
    # TODO
    return [], [], []

x, mask, y = collate([([5, 6, 7], 1), ([8], 0), ([9, 4], 1)])
print(x)
print(mask)
print(y)
```

```text expect id=collate
[[5, 6, 7], [8, 0, 0], [9, 4, 0]]
[[1, 1, 1], [1, 0, 0], [1, 1, 0]]
[1, 0, 1]
```

```python solution id=collate
def collate(batch):
    width = max(len(seq) for seq, _ in batch)
    x = [seq + [0] * (width - len(seq)) for seq, _ in batch]
    mask = [[1] * len(seq) + [0] * (width - len(seq)) for seq, _ in batch]
    y = [label for _, label in batch]
    return x, mask, y

x, mask, y = collate([([5, 6, 7], 1), ([8], 0), ([9, 4], 1)])
print(x)
print(mask)
print(y)
```

Padding to the batch's longest sequence (dynamic padding) wastes far less compute than padding everything to the
model's maximum length. Sorting or bucketing by length reduces waste further.

## Interview check

**Q: How do you make DataLoader shuffling reproducible?**
> Pass `generator=torch.Generator().manual_seed(s)` and seed workers through `worker_init_fn` (and `torch.manual_seed`). The generator advances, so each epoch differs, but the whole sequence of epochs repeats when you rerun.

**Q: GPU utilization is 30%. How do you tell whether the data loader is the bottleneck?**
> Time the loop with the model step removed, or profile with `torch.profiler`. If iterating the loader alone is slow, raise `num_workers`, enable `pin_memory` and `persistent_workers`, move expensive preprocessing offline, or cache tokenized data.

**Q: What goes wrong with an `IterableDataset` and `num_workers=4`?**
> Each worker iterates its own copy of the dataset, so every sample appears four times per epoch. Shard inside `__iter__` using `torch.utils.data.get_worker_info()` (for example take every k-th record by worker id).

**Q: What does `drop_last=True` protect against?**
> A final tiny batch. It can break BatchNorm (a batch of one has no variance), skew the loss, and trigger a recompile in `torch.compile` because the shape changed.

**Q: Why use a custom `collate_fn`?**
> The default stacks same-shaped tensors. Variable-length text needs padding and attention masks, and some batches carry metadata (ids, raw strings) that should not be tensors. Hugging Face's `DataCollatorWithPadding` is a ready-made version of this.
