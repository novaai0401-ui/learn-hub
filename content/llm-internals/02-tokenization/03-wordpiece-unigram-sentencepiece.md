---
title: WordPiece, Unigram and SentencePiece
description: WordPiece's likelihood-based merge score and greedy longest-match encoding, the Unigram LM tokenizer with Viterbi segmentation, and what SentencePiece adds.
minutes: 15
objectives:
  - Compute WordPiece's merge score and encode with longest-match-first
  - Segment a string with Viterbi under a Unigram vocabulary
  - Explain SentencePiece's whitespace handling and why T5 and Llama 2 used it
---

## Explain it like I'm 10

BPE is not the only way to choose word pieces. This lesson meets three cousins.

- **WordPiece** (used by BERT) also glues pairs, but prefers pairs whose parts rarely appear apart, not just common pairs. To chop a word it grabs the longest piece it knows from the left, then the next longest, and so on. If it gets stuck, the whole word becomes "unknown".
- **Unigram** works the other way round. Start with a huge list of pieces, give each a likelihood, and throw away the least useful until the list is the right size. To chop a word, it considers all the ways and keeps the most likely one.
- **SentencePiece** is a toolkit that runs BPE or Unigram straight on raw text, treating the space as an ordinary symbol. That helps languages that do not use spaces.

Analogy: cutting a cake. WordPiece always cuts the biggest slice it can from the left. Unigram looks at every way to cut and picks the best overall.

Tiny example: with pieces "play" and "##ing", WordPiece turns "playing" into "play" + "##ing".

Words to know:
- **`##` prefix**: marks a piece that continues a word rather than starting one.
- **Greedy longest-match**: always take the longest known piece first.
- **Viterbi**: a step-by-step method to find the single best way to split a word.
- **Byte fallback**: spelling an unknown character as raw bytes instead of "unknown".
- **`▁` symbol**: SentencePiece's visible stand-in for a space.

## WordPiece (BERT)

WordPiece also merges pairs, but chooses the pair that most increases the training-data likelihood. In the
Hugging Face formulation the score is:

```text
score(a, b) = count(ab) / (count(a) * count(b))
```

This prefers pairs whose parts rarely appear apart, not merely frequent pairs. Word-internal pieces carry a
`##` prefix (`"playing" -> ["play", "##ing"]`). Encoding is **greedy longest-match-first** from the left; if any
part of a word cannot be matched, the whole word becomes `[UNK]`. BERT's vocabulary is 30,522 WordPiece tokens.

## Unigram LM (Kudo 2018)

Unigram works top-down. Start with a large candidate vocabulary, give every piece a probability, and model a
segmentation's probability as the product of its pieces' probabilities. Training alternates EM (re-estimate
piece probabilities) with pruning the pieces whose removal hurts likelihood least, until the target size.
Encoding picks the **most probable segmentation** with Viterbi dynamic programming; it can also *sample*
segmentations (subword regularisation), a data augmentation trick.

```python run
import math
logp = {"h": -3.0, "u": -3.0, "g": -3.0, "s": -2.5, "hu": -2.5, "ug": -2.0, "hug": -1.5, "gs": -3.5}

def viterbi(word):
    best = [0.0] + [-math.inf] * len(word)     # best[i] = best log-prob of word[:i]
    back = [0] * (len(word) + 1)
    for end in range(1, len(word) + 1):
        for start in range(end):
            piece = word[start:end]
            if piece in logp and best[start] + logp[piece] > best[end]:
                best[end] = best[start] + logp[piece]; back[end] = start
    pieces, i = [], len(word)
    while i > 0:
        pieces.append(word[back[i]:i]); i = back[i]
    return pieces[::-1], round(best[-1], 2)

for w in ["hug", "hugs", "ugh"]:
    print(w, viterbi(w))
```

## SentencePiece

SentencePiece (Google) is a library that implements BPE and Unigram **directly on raw text** with no
language-specific pre-tokenization. It treats the input as a character stream and replaces spaces with the
visible meta-symbol `▁` (U+2581), so decoding is lossless: just concatenate pieces and turn `▁` back into
spaces. That matters for languages without spaces (Japanese, Chinese, Thai). `byte_fallback=True` turns unknown
characters into byte tokens `<0xE6>` instead of `<unk>`.

Users: T5 and mT5 (Unigram), Llama 1 and 2 (BPE with byte fallback, 32k vocab), Gemma. Llama 3 moved to a
tiktoken-based byte-level BPE with a 128k vocabulary.

```python
import sentencepiece as spm
spm.SentencePieceTrainer.train(input="corpus.txt", model_prefix="m", vocab_size=8000,
                               model_type="unigram", byte_fallback=True)
sp = spm.SentencePieceProcessor(model_file="m.model")
print(sp.encode("Hello world", out_type=str))      # ['▁Hello', '▁world']
print(sp.encode("Hello world", out_type=str, enable_sampling=True, alpha=0.1, nbest_size=-1))
```

## Exercise: WordPiece encoding

Implement greedy longest-match-first WordPiece encoding. Continuation pieces carry `##`. If a word cannot be fully
matched, return `["[UNK]"]`. Print the encoding of each word.

```python exercise id=wordpiece
vocab = {"un", "##aff", "##able", "play", "##ing", "##ed", "aff", "able", "p", "##l", "##a", "##y"}
def wordpiece(word):
    # TODO: longest match from the left; prefix '##' for non-initial pieces
    return [word]
for w in ["unaffable", "playing", "played", "plays"]:
    print(w, wordpiece(w))
```

```text expect id=wordpiece
unaffable ['un', '##aff', '##able']
playing ['play', '##ing']
played ['play', '##ed']
plays ['[UNK]']
```

```python solution id=wordpiece
vocab = {"un", "##aff", "##able", "play", "##ing", "##ed", "aff", "able", "p", "##l", "##a", "##y"}
def wordpiece(word):
    out, start = [], 0
    while start < len(word):
        end, cur = len(word), None
        while start < end:
            piece = word[start:end] if start == 0 else "##" + word[start:end]
            if piece in vocab:
                cur = piece; break
            end -= 1
        if cur is None:
            return ["[UNK]"]
        out.append(cur); start = end
    return out
for w in ["unaffable", "playing", "played", "plays"]:
    print(w, wordpiece(w))
```

"plays" becomes `[UNK]` because `##s` is not in the vocabulary: WordPiece's all-or-nothing failure mode, which
byte-level BPE avoids.

## Interview check

**Q: How does WordPiece differ from BPE?**
> Both merge pairs bottom-up, but BPE picks the most frequent pair while WordPiece picks the pair maximising count(ab)/(count(a)count(b)), a likelihood gain. Encoding differs too: WordPiece uses greedy longest-match-first and outputs [UNK] for unmatchable words; BPE replays merges.

**Q: How does a Unigram tokenizer encode text?**
> Each piece has a probability; the segmentation probability is the product of piece probabilities; Viterbi finds the best segmentation in O(n x max_piece_len). It can also sample segmentations for subword regularisation.

**Q: What is SentencePiece and what is the ▁ symbol?**
> A library that trains BPE or Unigram on raw text without pre-tokenization, treating spaces as a normal symbol written ▁. This makes tokenization language-agnostic and reversible.

**Q: What is byte fallback?**
> Representing characters not in the vocabulary as their UTF-8 bytes (256 byte tokens), so there is never an [UNK]. Llama 2's SentencePiece model uses it.

**Q: Which tokenizer does BERT, T5, GPT-2 and Llama 3 use?**
> BERT: WordPiece (30,522). T5: SentencePiece Unigram (32k). GPT-2: byte-level BPE (50,257). Llama 3: byte-level BPE via tiktoken (128,256 including specials).
