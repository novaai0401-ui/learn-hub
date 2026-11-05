---
title: tokenizers and byte-pair encoding
description: How BPE is trained and applied, special tokens, offsets and attention masks, and the Hugging Face tokenizers library.
minutes: 15
objectives:
  - Train a tiny BPE tokenizer by hand
  - Explain special tokens, padding side and attention masks
  - Use offsets to map tokens back to text (for citations and highlighting)
---

## Explain it like I'm 10

**What it is for:** turning text into a list of numbers a model can read, and back again.

**Analogy:** texting shorthand. If you write "you" a lot, you invent "u"; if "u r" keeps appearing, you invent a
code for that too. **Byte-pair encoding (BPE)** does this automatically: start with single letters, find the pair
that appears most often, glue it into a new symbol, and repeat. Common words end up as one token; rare words are
spelled out in pieces, so nothing is ever unknown.

**Special tokens** are signals like "start of message" or "padding". **Padding** fills short sentences with blanks so a
batch lines up, and the **attention mask** tells the model "ignore the blanks".

**Tiny example:** "lower" might become `["low", "er"]`, two tokens.

## The real API

```python
from transformers import AutoTokenizer
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
enc = tok(["Hello world", "Hi"], padding=True, return_offsets_mapping=True)
print(enc["input_ids"], enc["attention_mask"], enc["offset_mapping"])
print(tok.convert_ids_to_tokens(enc["input_ids"][0]))
tok.padding_side = "left"           # decoder-only models generate from the right edge, so pad on the left for batched generation

# training your own with the Rust `tokenizers` library
from tokenizers import Tokenizer, models, trainers, pre_tokenizers
t = Tokenizer(models.BPE(unk_token=None))
t.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
t.train(["corpus.txt"], trainers.BpeTrainer(vocab_size=8000, special_tokens=["<|pad|>", "<|eos|>"]))
t.save("tokenizer.json")
```

Facts interviewers check:

* GPT-style tokenizers are **byte-level** BPE: the base alphabet is 256 bytes, so any string, emoji or language
  encodes with no unknown token.
* Token counts drive **cost, latency and context limits**. Non-English text and code often take more tokens per word.
* `tiktoken` is OpenAI's fast BPE library; SentencePiece (used by Llama 2, T5, Gemma) treats spaces as a symbol (`▁`).
* Off-by-one bugs live at the boundaries: leading spaces are part of tokens (`" world"` differs from `"world"`).

## Runnable: train and apply BPE

```python run
from collections import Counter

def train_bpe(words, num_merges):
    corpus = Counter(tuple(w) + ("</w>",) for w in words)
    merges = []
    for _ in range(num_merges):
        pairs = Counter()
        for sym, n in corpus.items():
            for a, b in zip(sym, sym[1:]):
                pairs[(a, b)] += n
        if not pairs:
            break
        best = max(pairs.items(), key=lambda kv: (kv[1], kv[0]))[0]   # most frequent; ties by pair
        merges.append(best)
        new = Counter()
        for sym, n in corpus.items():
            out, i = [], 0
            while i < len(sym):
                if i < len(sym) - 1 and (sym[i], sym[i + 1]) == best:
                    out.append(sym[i] + sym[i + 1]); i += 2
                else:
                    out.append(sym[i]); i += 1
            new[tuple(out)] += n
        corpus = new
    return merges

def encode(word, merges):
    sym = list(word) + ["</w>"]
    for a, b in merges:                       # apply merges in learned order
        i, out = 0, []
        while i < len(sym):
            if i < len(sym) - 1 and sym[i] == a and sym[i + 1] == b:
                out.append(a + b); i += 2
            else:
                out.append(sym[i]); i += 1
        sym = out
    return sym

words = "low low low low lower lower newest newest newest widest widest".split()
merges = train_bpe(words, 6)
print(merges)
for w in ["lowest", "newer", "low"]:
    print(w, encode(w, merges))
```

"lowest" never appeared, yet it encodes from learned pieces. That is the point of subword tokenization.

## Exercise: offsets for citations

Highlighting the source of a cited span needs character offsets for each token. Write `offsets(text, tokens)`,
where `tokens` concatenate exactly to `text`, returning a list of `(start, end)` pairs. Then print the substring for
tokens 1 through 2.

```python exercise id=offsets
def offsets(text, tokens):
    out = []
    # TODO
    return out

text = "Paris is lovely"
tokens = ["Par", "is", " is", " lovely"]
o = offsets(text, tokens)
print(o)
print(repr(text[o[1][0]:o[2][1]]))
```

```text expect id=offsets
[(0, 3), (3, 5), (5, 8), (8, 15)]
'is is'
```

```python solution id=offsets
def offsets(text, tokens):
    out, pos = [], 0
    for t in tokens:
        assert text.startswith(t, pos)
        out.append((pos, pos + len(t)))
        pos += len(t)
    return out

text = "Paris is lovely"
tokens = ["Par", "is", " is", " lovely"]
o = offsets(text, tokens)
print(o)
print(repr(text[o[1][0]:o[2][1]]))
```

## Exercise: left padding for batched generation

Write `left_pad(batch, pad_id=0)` that pads each token list on the **left** to the longest length and returns
`(ids, mask)`, with mask 1 for real tokens. Then print the last token of every row: with left padding it is always a
real token, which is what generation continues from.

```python exercise id=leftpad
def left_pad(batch, pad_id=0):
    # TODO
    return [], []

ids, mask = left_pad([[5, 6, 7], [8], [9, 4]])
print(ids)
print(mask)
print("last real tokens:", [row[-1] for row in ids])
```

```text expect id=leftpad
[[5, 6, 7], [0, 0, 8], [0, 9, 4]]
[[1, 1, 1], [0, 0, 1], [0, 1, 1]]
last real tokens: [7, 8, 4]
```

```python solution id=leftpad
def left_pad(batch, pad_id=0):
    width = max(len(s) for s in batch)
    ids = [[pad_id] * (width - len(s)) + s for s in batch]
    mask = [[0] * (width - len(s)) + [1] * len(s) for s in batch]
    return ids, mask

ids, mask = left_pad([[5, 6, 7], [8], [9, 4]])
print(ids)
print(mask)
print("last real tokens:", [row[-1] for row in ids])
```

Compare the collate exercise in the PyTorch module, which pads on the right: fine for training, wrong for batched
generation with a decoder-only model.

## Interview check

**Q: Why subword tokenization rather than words or characters?**
> Word vocabularies explode and cannot handle unseen words; characters make sequences very long and the model must learn spelling. Subwords give a fixed vocabulary (32k to 200k), short sequences for common text, and a fallback to pieces or bytes for anything rare.

**Q: Why pad on the left for batched generation with a decoder-only model?**
> Generation appends tokens at the right end. With right padding, the newest real token sits before pad tokens, and the model would continue from padding. Left padding keeps every sequence's last real token at the end. For training and classification, right padding with a mask is normal.

**Q: Why do LLMs struggle to count letters in a word?**
> They see tokens, not characters. "strawberry" may be two or three tokens, so the letters are never directly visible. This is a tokenizer effect, not only a reasoning failure.

**Q: How do token counts affect a product?**
> Pricing, latency and context limits are all in tokens. Some languages need two to three times more tokens for the same content. Count with the model's own tokenizer (`tiktoken`, the HF tokenizer, or the provider's token-counting endpoint), not with characters divided by four.

**Q: What is an attention mask?**
> A 0/1 tensor marking real tokens (1) and padding (0). Attention scores for masked positions are set to minus infinity before the softmax, so padding has no effect on the output.
