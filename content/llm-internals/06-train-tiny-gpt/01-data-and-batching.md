---
title: Data, splits and batching
description: Turn a corpus into token ids, split train and validation, sample random context windows, and build input/target pairs shifted by one.
minutes: 12
objectives:
  - Encode and decode a character corpus
  - Build (x, y) batches where y is x shifted by one token
  - Explain packing, epochs vs tokens, and why the validation split must be disjoint
---

## Explain it like I'm 10

Before a model can learn, its reading material has to be prepared. We turn every character into a number, keep a slice of the text aside for testing, and then cut out practice windows: a short run of text as the input, and the same run moved one step along as the answers.

Think of flashcards made from a storybook. The front of a card shows "the ca", the back shows "he cat", the same letters shifted by one. Each position is its own little question: after "t", what comes? After "th"? After "the"? One card gives several practice questions at once.

Tiny example: with the text "the cat" and a window of 5, the input "the c" pairs with the target "he ca". The model learns to predict "h" after "t", "e" after "th", and so on.

The test slice must never overlap with the practice text, or the test score would be cheating, like seeing the exam answers in advance.

Words to know:
- **Encode / decode**: turn text into numbers and numbers back into text.
- **Train / validation split**: the text used for learning versus the text kept aside for honest testing.
- **Context length (T)**: how many tokens fit in one window.
- **Batch**: a group of windows processed together.
- **Packing**: joining documents end to end with a separator so no space is wasted on padding.
- **Epoch**: one full pass over the data; big runs count tokens seen instead.

## The corpus for the rest of the track

We train on a tiny, repetitive corpus on purpose: it lets a 16-wide, 1-layer GPT learn something visible in a
few hundred steps inside your browser. The same code with `T=256, D=384, L=6` and Tiny Shakespeare is
Karpathy's nanoGPT "baby GPT"; the workbench script in `workbench/ai-lab/llm-internals/` does exactly that in
PyTorch.

```python run
import numpy as np
text = ("the cat sat on the mat. the dog sat on the log. "
        "the cat saw the dog. the dog saw the cat. "
        "a cat and a dog sat on a mat and a log. ")
chars = sorted(set(text)); V = len(chars)
stoi = {c: i for i, c in enumerate(chars)}; itos = {i: c for c, i in stoi.items()}
encode = lambda s: [stoi[c] for c in s]
decode = lambda ids: "".join(itos[i] for i in ids)
data = np.array(encode(text))
n_train = int(0.85 * len(data)); train_data, val_data = data[:n_train], data[n_train:]
print("chars:", len(text), "vocab:", V, repr("".join(chars)))
print("encode('cat') =", encode("cat"), "decode back:", decode(encode("cat")))
print("train/val tokens:", len(train_data), len(val_data), "| val text:", repr(decode(val_data)))
```

## Inputs and targets

Pick a random start `i`; the input is `data[i : i+T]` and the target is `data[i+1 : i+T+1]`. One window of T
tokens gives T training examples: predict `y[0]` from `x[:1]`, `y[1]` from `x[:2]`, ... `y[T-1]` from all of x.
The causal mask is what makes these T predictions legitimate in one pass.

```python run
import numpy as np
text = "the cat sat on the mat. the dog sat on the log. "
chars = sorted(set(text)); stoi = {c: i for i, c in enumerate(chars)}
data = np.array([stoi[c] for c in text]); T = 8
rng = np.random.default_rng(0)
ix = rng.integers(0, len(data) - T - 1, 4)
x = np.stack([data[i:i + T] for i in ix]); y = np.stack([data[i + 1:i + T + 1] for i in ix])
print("x shape", x.shape, "y shape", y.shape)
row = x[0]
for t in range(3):
    ctx = "".join(chars[j] for j in row[:t + 1]); nxt = chars[y[0, t]]
    print(f"context {ctx!r:12} -> target {nxt!r}")
```

## How real pretraining feeds data

* Documents are tokenized offline into one long stream of `uint16`/`uint32` ids (a memory-mapped `.bin`),
  separated by `<|endoftext|>`. Batches are random windows: no padding, every token is a target (**packing**).
* Training is measured in **tokens**, not epochs. Big runs see most data about once; repeating data more than
  ~4 times starts to hurt (Muennighoff et al. 2023, data-constrained scaling).
* The validation split must be **disjoint and deduplicated** against training; near-duplicates leak and make
  validation loss lie (module 09).
* Batch size is quoted in tokens: GPT-3 used 3.2M tokens per batch; Llama 3 ramped to 16M.

```python
# nanoGPT-style memmap batching (static)
data = np.memmap("train.bin", dtype=np.uint16, mode="r")
ix = torch.randint(len(data) - block_size, (batch_size,))
x = torch.stack([torch.from_numpy(data[i:i+block_size].astype(np.int64)) for i in ix])
y = torch.stack([torch.from_numpy(data[i+1:i+1+block_size].astype(np.int64)) for i in ix])
x, y = x.pin_memory().to("cuda", non_blocking=True), y.pin_memory().to("cuda", non_blocking=True)
```

## Exercise: build a batch

Given fixed start indices, build `x` and `y` with context length 5 and print each row decoded as `x -> y`.

```python exercise id=batch
import numpy as np
text = "the cat sat on the mat."
chars = sorted(set(text)); stoi = {c: i for i, c in enumerate(chars)}; itos = dict(enumerate(chars))
data = np.array([stoi[c] for c in text]); T = 5
ix = [0, 4, 12]
# TODO: x and y of shape (3, T)
x = y = np.zeros((3, T), int)
for a, b in zip(x, y):
    print(repr("".join(itos[i] for i in a)), "->", repr("".join(itos[i] for i in b)))
```

```text expect id=batch
'the c' -> 'he ca'
'cat s' -> 'at sa'
'on th' -> 'n the'
```

```python solution id=batch
import numpy as np
text = "the cat sat on the mat."
chars = sorted(set(text)); stoi = {c: i for i, c in enumerate(chars)}; itos = dict(enumerate(chars))
data = np.array([stoi[c] for c in text]); T = 5
ix = [0, 4, 12]
x = np.stack([data[i:i + T] for i in ix]); y = np.stack([data[i + 1:i + T + 1] for i in ix])
for a, b in zip(x, y):
    print(repr("".join(itos[i] for i in a)), "->", repr("".join(itos[i] for i in b)))
```

## Interview check

**Q: How many training examples does one sequence of length T give a decoder?**
> T: every position predicts its next token, all in one forward pass thanks to the causal mask.

**Q: Why pack documents instead of padding?**
> Padding wastes compute on tokens that produce no loss. Packing concatenates documents with separator tokens so every position is a real target; optionally a block-diagonal mask stops cross-document attention.

**Q: Why do LLM papers talk about tokens rather than epochs?**
> Corpora are so large that runs see each token about once, and compute scales with tokens processed. Multiple epochs over the same data give diminishing and eventually negative returns.

**Q: What goes wrong if validation data overlaps training data?**
> Validation loss measures memorisation instead of generalisation and looks better than reality; decisions (early stopping, hyperparameters, scaling fits) are then biased. Exact and near-duplicate removal across splits is mandatory.

**Q: How is batch size specified for LLM training?**
> In tokens per optimiser step (sequences x context length x gradient accumulation x data-parallel ranks), often ramped up during training; e.g. millions of tokens per step for large models.
