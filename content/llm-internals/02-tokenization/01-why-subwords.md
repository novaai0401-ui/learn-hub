---
title: Characters, words and subwords
description: The trade-off between vocabulary size and sequence length, out-of-vocabulary words, and why every modern LLM uses subword tokens.
minutes: 11
objectives:
  - Compare character, word and subword tokenization on vocabulary size and sequence length
  - Explain the OOV problem and how subwords solve it
  - Relate token count to compute cost (attention is quadratic in length)
---

## Explain it like I'm 10

Computers cannot read letters directly, so text is chopped into numbered pieces. How big should pieces be? Single letters make very long lists. Whole words need a giant dictionary and still miss new words. The winner is a middle size: common words stay whole, rare words split into reusable chunks.

Think of LEGO. Only tiny 1x1 bricks (letters) takes forever. One special brick per finished model (words) needs millions and still lacks the one you want. Medium bricks that snap together cover almost anything quickly.

Tiny example: "tokenization" might become "token" + "ization". "the" stays one piece. A made-up word like "zorbify" still works because it can fall back to smaller pieces.

Side effects: models can be bad at spelling, since they see "strawberry" as two or three chunks, not letters. And text in languages the chopper saw less often uses more pieces, so it costs more.

Words to know:
- **Tokenizer**: the tool that chops text into pieces and gives each a number.
- **Vocabulary**: the fixed list of all pieces the tokenizer knows.
- **Subword**: a piece smaller than a word but usually bigger than a letter.
- **OOV (out of vocabulary)**: a word the dictionary does not have, often shown as `<unk>`.
- **Sequence length**: how many tokens a text turns into; longer means more work.
- **Glitch token**: a piece in the vocabulary the model barely saw during training, so it behaves strangely.

## The trade-off

A tokenizer maps text to a sequence of integer ids from a fixed vocabulary. The choice trades two costs:

| Scheme | Vocab size | Tokens per English word | Unknown words |
|---|---|---|---|
| Characters / bytes | ~100 / 256 | ~5 | never |
| Words | 100k to millions | 1 | common (`<unk>`) |
| Subwords (BPE, WordPiece, Unigram) | 32k to 256k | ~1.3 | never (falls back to pieces or bytes) |

* **Long sequences are expensive.** Attention costs O(T^2) and every token is one forward step at generation
  time, so a character model needs ~5x more steps than a subword model for the same text.
* **Big vocabularies are expensive too.** The embedding and output matrices are V x d; at V = 256k and
  d = 8192 that is 2 billion parameters each, and the softmax over V runs at every position.
* **Words fail on the open vocabulary**: names, typos, code identifiers, other languages, "ChatGPT-ify".

Subwords give frequent words a single token ("the") and split rare ones into reusable pieces
("token" + "ization").

```python run
import re
text = "Tokenization isn't trivial: tokenizers tokenize untokenizable tokens."
chars = list(text)
words = re.findall(r"\w+|[^\w\s]", text)
print("chars:", len(chars), "| words:", len(words))
vocab = {"token", "iz", "ation", "er", "s", "e", "un", "able", "isn", "'", "t", "trivial", ":", ".", "T", " "}
def greedy_split(word):                    # longest-match-first against a toy subword vocab
    out, i = [], 0
    while i < len(word):
        for j in range(len(word), i, -1):
            if word[i:j].lower() in vocab or word[i:j] in vocab:
                out.append(word[i:j]); i = j; break
        else:
            out.append(word[i]); i += 1  # fall back to one character
    return out
print([greedy_split(w) for w in ["Tokenization", "tokenizers", "untokenizable"]])
```

## Consequences you will be asked about

* **Arithmetic and spelling are hard** for LLMs because "12345" may be tokens `123` + `45`, and "strawberry" is
  two or three tokens: the model never sees individual letters unless it learned them.
* **Non-English text costs more tokens** for the same content when the tokenizer was trained mostly on English
  (sometimes 2 to 4x), which means higher API cost and shorter effective context.
* **Leading spaces matter**: in GPT tokenizers `" hello"` and `"hello"` are different tokens.
* **Glitch tokens**: tokens present in the vocabulary but almost absent from training data (the famous
  `SolidGoldMagikarp`) have untrained embeddings and produce bizarre behaviour.

## Exercise: sequence-length arithmetic

Attention FLOPs scale with T^2. For a document of 1,000 English words, compute the relative attention cost of a
character-level model (5.0 tokens per word) versus a subword model (1.3 tokens per word). Print the ratio to 2 dp.

```python exercise id=ratio
words = 1000
# TODO
ratio = 0.0
print(round(ratio, 2))
```

```text expect id=ratio
14.79
```

```python solution id=ratio
words = 1000
t_char, t_sub = words * 5.0, words * 1.3
ratio = (t_char ** 2) / (t_sub ** 2)
print(round(ratio, 2))
```

(5/1.3)^2 = 14.79: the per-word factor squared.

## Interview check

**Q: Why not use words as tokens?**
> Huge vocabularies (big embedding and softmax matrices), and still an open-vocabulary problem: any unseen word becomes `<unk>`, losing information. Subwords bound the vocabulary while representing any string.

**Q: Why not characters or raw bytes?**
> Sequences become ~4 to 5x longer, so attention (O(T^2)) and generation (one step per token) cost much more, and the model spends capacity learning to spell. Byte-level models exist (ByT5, MegaByte) but need architectural tricks.

**Q: Why do LLMs struggle to count letters in "strawberry"?**
> They see subword tokens, not letters. Letter information is only implicitly encoded in token embeddings, so tasks that need character-level access are surprisingly hard.

**Q: How does tokenization affect cost in other languages?**
> A tokenizer trained mostly on English splits other scripts into more, smaller tokens, so the same content costs more tokens: higher API bills, more latency, less effective context. Larger multilingual vocabularies (Llama 3's 128k, o200k_base) reduce this.

**Q: What is a glitch token?**
> A vocabulary entry that was frequent in the tokenizer's training data but rare in the model's training data, so its embedding is essentially untrained and prompts containing it misbehave.
