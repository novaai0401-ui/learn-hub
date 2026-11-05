---
title: Byte-pair encoding from scratch
description: Implement BPE training (count pairs, merge the most frequent, repeat) and encoding by replaying merges in rank order.
minutes: 16
objectives:
  - Implement BPE training and record the merge list
  - Encode new text by applying merges in priority order
  - Explain the tie-breaking and determinism concerns
---

## Explain it like I'm 10

Byte-pair encoding, or BPE, is a recipe for building a tokenizer's list of pieces. Start with single letters. Find the two neighbours that sit together most often, glue them into one new piece, and write that glue step down. Repeat until you have as many pieces as you want.

It is like a class making nicknames. Two kids always seen together, Sam and Max, get a team name, "SamMax". Next round, maybe "SamMax" is always with Lee, so they become "SamMaxLee". The ordered list of team-ups is the whole tokenizer.

Tiny example: in "newest, widest, newest", "e" and "s" sit together a lot, so they become "es". Then "es" and "t" become "est". Now a new word like "lowest" can be read as "low" + "est", even though "lowest" was never seen.

To chop new text, replay the glue steps in the order they were learned, earliest first.

Words to know:
- **BPE (byte-pair encoding)**: build pieces by repeatedly gluing the most common neighbouring pair.
- **Merge**: one glue step, turning two pieces into one.
- **Merge rank**: a merge's position in the list; lower rank means learned earlier and applied first.
- **End-of-word marker (`</w>`)**: a tag showing a piece sits at the end of a word.
- **Tie-breaking**: a fixed rule for choosing between equally common pairs, so results are always the same.
- **Encoding**: turning new text into pieces using the learned merges.

## The algorithm

BPE (Sennrich et al. 2016, borrowed from a 1994 compression algorithm) builds a vocabulary bottom-up:

1. Start with every word split into its base symbols (characters, or bytes in byte-level BPE).
2. Count every adjacent pair of symbols across the corpus, weighted by word frequency.
3. Merge the most frequent pair into a new symbol everywhere; record the merge.
4. Repeat until the vocabulary reaches the target size.

**Encoding** new text replays the learned merges: repeatedly find the adjacent pair with the lowest merge rank
(earliest learned) and merge it, until no pair in the word is in the merge table. Training and encoding are
separate: the merge list *is* the tokenizer.

```python run
from collections import Counter

def train_bpe(words, num_merges):
    corpus = Counter(tuple(w) + ("</w>",) for w in words)   # </w> marks end of word
    merges = []
    for _ in range(num_merges):
        pairs = Counter()
        for sym, freq in corpus.items():
            for a, b in zip(sym, sym[1:]):
                pairs[(a, b)] += freq
        if not pairs:
            break
        best = max(pairs, key=lambda p: (pairs[p], p))       # ties broken by the pair itself: deterministic
        merges.append(best)
        new = Counter()
        for sym, freq in corpus.items():
            out, i = [], 0
            while i < len(sym):
                if i < len(sym) - 1 and (sym[i], sym[i + 1]) == best:
                    out.append(sym[i] + sym[i + 1]); i += 2
                else:
                    out.append(sym[i]); i += 1
            new[tuple(out)] += freq
        corpus = new
    return merges, corpus

words = "low low low low low lower lower newest newest newest newest newest newest widest widest widest".split()
merges, corpus = train_bpe(words, 10)
for r, m in enumerate(merges):
    print(r, m)
print(sorted(corpus.items(), key=lambda kv: -kv[1]))
```

This is the classic example from the Sennrich paper: `e s` then `es t` then `est </w>` appear first because
"newest" and "widest" share the suffix.

## Encoding with ranks

```python run
def encode(word, merges):
    rank = {m: r for r, m in enumerate(merges)}
    sym = list(word) + ["</w>"]
    while True:
        pairs = [(rank.get((a, b), 1e9), i) for i, (a, b) in enumerate(zip(sym, sym[1:]))]
        r, i = min(pairs) if pairs else (1e9, -1)
        if r == 1e9:
            return sym
        sym = sym[:i] + [sym[i] + sym[i + 1]] + sym[i + 2:]

merges = [("e", "s"), ("es", "t"), ("est", "</w>"), ("l", "o"), ("lo", "w"), ("n", "e"), ("ne", "w"),
          ("new", "est</w>"), ("low", "</w>"), ("w", "i")]
for w in ["lowest", "newer", "widest", "slow"]:
    print(w, encode(w, merges))
```

"lowest" was never in training but encodes as `low` + `est</w>`: subword generalisation.

## Production tokenizers (static)

```python
# Hugging Face tokenizers: train a byte-level BPE on your own files (Rust, fast)
from tokenizers import Tokenizer, models, trainers, pre_tokenizers, decoders
tok = Tokenizer(models.BPE())
tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
tok.decoder = decoders.ByteLevel()
trainer = trainers.BpeTrainer(vocab_size=32000, special_tokens=["<|endoftext|>"])
tok.train(["corpus.txt"], trainer)
print(tok.encode("lowest newest").tokens)

# minbpe (Karpathy) is a readable reference: BasicTokenizer / RegexTokenizer / GPT4Tokenizer
```

## Exercise: count the first merge

Without calling `train_bpe`, compute the most frequent adjacent character pair (with `</w>` end markers, weighted
by frequency) for the corpus below and print it with its count. Break ties the same way: by the larger pair
tuple.

```python exercise id=firstmerge
from collections import Counter
words = "hug hug hug hug pug pug pun pun pun bun hugs".split()
pairs = Counter()
# TODO
best = None
print(best, pairs[best] if best else 0)
```

```text expect id=firstmerge
('u', 'g') 7
```

```python solution id=firstmerge
from collections import Counter
words = "hug hug hug hug pug pug pun pun pun bun hugs".split()
pairs = Counter()
for w in words:
    sym = list(w) + ["</w>"]
    for a, b in zip(sym, sym[1:]):
        pairs[(a, b)] += 1
best = max(pairs, key=lambda p: (pairs[p], p))
print(best, pairs[best])
```

Check: "u g" appears in hug x4, pug x2, hugs x1 = 7, and "h u" only 5, "u n" 4. So `('u', 'g') 7`. (This is the
Hugging Face course example.)

## Interview check

**Q: Walk me through BPE training.**
> Start from characters or bytes, count adjacent pairs weighted by word frequency, merge the most frequent pair into a new symbol, record the merge, recount, repeat until the target vocabulary size. The output is a base alphabet plus an ordered merge list.

**Q: How do you encode new text with a trained BPE?**
> Split into base symbols, then repeatedly merge the adjacent pair with the lowest merge rank (learned earliest) until no mergeable pair remains. Order matters: replaying merges in a different order can give different tokens.

**Q: Is BPE encoding unique for a string?**
> Given the merge list and the rank rule, yes, it is deterministic. But it is not the shortest possible segmentation, and different tokenizers (or a different pre-tokenizer regex) give different splits for the same text.

**Q: What does the end-of-word marker or leading-space convention do?**
> It distinguishes word-final pieces from word-internal ones ("est</w>" vs "est"), so the model knows where words end. GPT-style tokenizers instead attach the space to the start of the next token ("Ġworld").

**Q: What is the time complexity of naive BPE training and how do real tokenizers speed it up?**
> Naive is O(merges x corpus size) because every merge rescans the corpus. Fast implementations keep pair counts in a priority queue and update only the pairs adjacent to each merge site, and work on unique pre-tokenized words with counts rather than raw text.
