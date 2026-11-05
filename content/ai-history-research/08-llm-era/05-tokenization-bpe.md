---
title: Tokenisation and byte-pair encoding (1994 to 2026)
description: Why models read sub-word pieces instead of words or letters, the history from a 1994 compression trick to GPT-2's byte-level BPE, and BPE merges learned by hand.
minutes: 13
objectives:
  - Explain why sub-word tokenisation replaced word and character vocabularies
  - Learn BPE merges from word counts and apply them to a new word
  - Name WordPiece, SentencePiece, byte-level BPE and their users
---

## Explain it like I'm 10

A language model cannot read letters the way you do. It reads **tokens**: chunks of text, each with an ID number. Which
chunks? If every whole word is a token, the list gets enormous and a new word like "unfriendable" has no ID at all. If
every letter is a token, sentences become very long and slow to read.

The middle way: start with letters, then keep gluing together the pairs that appear most often. "e" and "s" stick
together into "es", then "es" and "t" into "est", because "est" appears in "newest", "widest", "biggest"... After enough
gluing, common words are one token and rare words are a few familiar pieces. That gluing recipe is **byte-pair encoding**
(BPE).

**Example:** "lowest" might be split into "low" + "est", two pieces the model already knows well.

Now the full adult version.

## The history

| Year | Work | Idea |
|---|---|---|
| 1994 | Philip Gage, "A New Algorithm for Data Compression" (C Users Journal) | BPE as compression: repeatedly replace the most frequent byte pair with a new symbol |
| 2012 | Schuster and Nakajima (Google), WordPiece | Sub-word units for Japanese and Korean voice search; later used by BERT (2018) |
| 2015 to 2016 | Sennrich, Haddow and Birch, "Neural Machine Translation of Rare Words with Subword Units" (arXiv 2015, ACL 2016) | BPE for NMT: an open vocabulary with a fixed-size token list |
| 2018 | Kudo (unigram LM tokeniser); Kudo and Richardson (SentencePiece) | Language-independent, treats spaces as symbols; used by T5 and Llama 1 and 2 |
| 2019 | GPT-2 | **Byte-level** BPE: start from the 256 bytes, so any string (any language, emoji, code) is encodable with no unknown token |
| 2023 to 2026 | tiktoken encodings (cl100k_base, o200k_base), Llama 3's 128K vocabulary | Larger vocabularies to shorten sequences, especially for code and non-English text |

Tokenisation explains several famous LLM quirks: miscounting letters in a word (the model sees pieces, not letters),
weak arithmetic on long numbers split oddly, and higher cost per word for languages under-represented in the
tokeniser's training data. Byte-level and "tokeniser-free" models are an active research line.

## BPE, live

This is the classic toy example from Sennrich et al.: learn six merges from word counts.

```python run
from collections import Counter
# word frequencies, each word split into characters plus an end-of-word marker
corpus = {"low": 5, "lower": 2, "newest": 6, "widest": 3}
vocab = {tuple(w) + ("</w>",): f for w, f in corpus.items()}

def pair_counts(vocab):
    c = Counter()
    for word, f in vocab.items():
        for a, b in zip(word, word[1:]):
            c[(a, b)] += f
    return c

def merge(vocab, pair):
    out = {}
    for word, f in vocab.items():
        w, i = [], 0
        while i < len(word):
            if i < len(word) - 1 and (word[i], word[i + 1]) == pair:
                w.append(word[i] + word[i + 1]); i += 2
            else:
                w.append(word[i]); i += 1
        out[tuple(w)] = f
    return out

for step in range(6):
    counts = pair_counts(vocab)
    best = max(sorted(counts), key=lambda p: counts[p])     # most frequent pair, ties alphabetical
    vocab = merge(vocab, best)
    print(f"merge {step + 1}: {best[0]!r} + {best[1]!r} (seen {counts[best]} times)")
for word in vocab:
    print(" ".join(word))
```

Merges are learned in order of frequency: `e + s` first (9 times: 6 in "newest", 3 in "widest"), then `es + t`, then the
word ending. "low" becomes a single token because "low" and "lower" share it. Ties are broken alphabetically here; real
implementations use their own deterministic rule. In production you use a trained tokeniser:

```python
import tiktoken                                  # OpenAI's BPE library
enc = tiktoken.get_encoding("o200k_base")
ids = enc.encode("Tokenisation explains odd LLM errors.")
print(len(ids), enc.decode(ids))
```

## Exercise: the most frequent pair

For the word counts below, return the most frequent adjacent character pair and its count.

```python exercise id=top-pair
from collections import Counter
counts = {"hug": 10, "pug": 5, "pun": 12, "bun": 4, "hugs": 5}
pairs = Counter()
# TODO: add each adjacent pair of characters, weighted by the word count
best = max(sorted(pairs), key=lambda p: pairs[p]) if pairs else None
print(best, pairs[best] if best else 0)
```

```python solution id=top-pair
from collections import Counter
counts = {"hug": 10, "pug": 5, "pun": 12, "bun": 4, "hugs": 5}
pairs = Counter()
for w, f in counts.items():
    for a, b in zip(w, w[1:]):
        pairs[(a, b)] += f
best = max(sorted(pairs), key=lambda p: pairs[p]) if pairs else None
print(best, pairs[best] if best else 0)
```

```text expect id=top-pair
('u', 'g') 20
```

By hand: "ug" appears in hug (10), pug (5) and hugs (5) = 20; "pu" = 17; "un" = 16; "hu" = 15.

## Exercise: tokenise a new word

Apply the learned merges, in order, to the word "lowest" (as characters plus `</w>`) and print the resulting tokens.

```python exercise id=apply-merges
merges = [("e", "s"), ("es", "t"), ("est", "</w>"), ("l", "o"), ("lo", "w"), ("e", "w")]
word = list("lowest") + ["</w>"]
for a, b in merges:
    pass  # TODO: replace every adjacent (a, b) in word with a + b
print(word)
```

```python solution id=apply-merges
merges = [("e", "s"), ("es", "t"), ("est", "</w>"), ("l", "o"), ("lo", "w"), ("e", "w")]
word = list("lowest") + ["</w>"]
for a, b in merges:
    out, i = [], 0
    while i < len(word):
        if i < len(word) - 1 and word[i] == a and word[i + 1] == b:
            out.append(a + b); i += 2
        else:
            out.append(word[i]); i += 1
    word = out
print(word)
```

```text expect id=apply-merges
['low', 'est</w>']
```

"lowest" never appeared in training, yet it becomes two known tokens. That open-vocabulary property is why sub-words won.

## Interview check

**Q: Why sub-word tokens instead of words or characters?**
> Words give a huge vocabulary and unknown words; characters give very long sequences. Sub-words keep the vocabulary fixed (tens to hundreds of thousands), make common words one token, and split rare words into known pieces.

**Q: How does BPE training work?**
> Start from characters (or bytes), count adjacent pairs weighted by frequency, merge the most frequent pair into a new symbol, and repeat until the vocabulary reaches its target size. Encoding applies the merges in the learned order.

**Q: What did GPT-2's byte-level BPE add?**
> Starting from the 256 byte values, so every possible string is encodable and there is no unknown token, which matters for code, emoji and many scripts.

**Q: Why do LLMs struggle to count letters?**
> They see token IDs, not characters; a word may be one or two opaque tokens, so letter-level facts must be learned indirectly.

**Q: What is a cost and fairness issue with tokenisers?**
> Languages under-represented in the tokeniser's training data need more tokens per word, so they cost more and use more context for the same text. Larger, more multilingual vocabularies reduce the gap.
