---
title: Byte-level BPE, tiktoken and token costs
description: UTF-8 bytes as the base alphabet, the GPT pre-tokenization regex, special tokens, tiktoken encodings, and estimating cost and context from token counts.
minutes: 15
objectives:
  - Explain byte-level BPE and why it never needs an unknown token
  - Describe the pre-tokenization regex and special tokens
  - Estimate API cost and context usage from token counts
---

## Explain it like I'm 10

Every character on a computer is stored as one to four small numbers called bytes, and there are only 256 possible bytes. Byte-level BPE starts from those 256 and glues common runs together. Because any text is made of bytes, nothing is ever "unknown": an odd emoji just becomes a few byte pieces.

Before gluing, text is split into chunks: words with their leading space, numbers, punctuation. This stops silly pieces like "dog." that mix a word with a full stop. Some tokenizers also split long numbers into groups of up to three digits.

There are also special tokens, like "end of text", that act as invisible signposts. A user typing those letters must not be able to create the real signpost.

Analogy: a taxi meter. AI services charge per token, and answer tokens usually cost more than question tokens, because each answer token is produced one at a time.

Tiny example: 1,000 questions of 100 tokens each at 1 dollar per million tokens cost 10 cents.

Words to know:
- **Byte**: a small number from 0 to 255; text is stored as a row of them.
- **UTF-8**: the common rule for turning characters into bytes.
- **Pre-tokenization**: the first split of text into chunks before BPE runs.
- **Special token**: a reserved token used as a signpost, like the end of a document or the start of a chat turn.
- **tiktoken**: OpenAI's fast tokenizer library.
- **Context window**: the most tokens a model can handle at once, question and answer together.

## Bytes as the alphabet

GPT-2 introduced **byte-level BPE**: run BPE over the UTF-8 bytes of text, so the base vocabulary is exactly 256
symbols and *every* string is representable. An emoji is 4 bytes; if no merge covers it, it is 4 tokens, never
`<unk>`. GPT-2 maps the 256 bytes to printable unicode characters for display, which is why you see `Ġ` for a
leading space in its vocab files.

```python run
for s in ["hello", "café", "日本", "\U0001f642"]:   # hello, cafe with an accent, Japanese "Nihon", an emoji
    b = s.encode("utf-8")
    print(f"{ascii(s)}: {len(s)} chars, {len(b)} bytes, {list(b)}")
```

## Pre-tokenization

Before BPE, text is split with a regex so merges never cross categories (no token mixes letters with
punctuation, or words with the following space). GPT-2's pattern, roughly:

```text
's|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+
```

The space is attached to the *front* of a word. The cl100k_base (GPT-4) pattern adds case-insensitive
contractions and splits numbers into groups of **at most 3 digits**, which helps arithmetic.

```python run
import re
# simplified GPT-2-style split (Python's re lacks \p{L}; [^\W\d_] approximates letters)
pat = re.compile(r"'s|'t|'re|'ve|'m|'ll|'d| ?[^\W\d_]+| ?\d+| ?[^\s\w]+|\s+(?!\S)|\s+")
print(pat.findall("Hello world, it's 2026!!  OK"))
digits = re.compile(r"\d{1,3}")
print(digits.findall("1234567"))     # cl100k-style digit grouping
```

## Special tokens

Tokens like `<|endoftext|>`, `<|im_start|>`, `<|begin_of_text|>`, `[CLS]`, `[SEP]`, `<pad>` are added outside
BPE and never produced by merging. They delimit documents and chat turns. Security point: tokenizers must not
turn user-typed text "`<|endoftext|>`" into the special token (tiktoken raises unless you pass
`allowed_special`), otherwise users can inject control tokens.

## tiktoken (static)

```python
import tiktoken
enc = tiktoken.get_encoding("o200k_base")          # GPT-4o / newer OpenAI models, ~200k vocab
print(len(enc.encode("Tokenization is not free.")))
enc2 = tiktoken.get_encoding("cl100k_base")         # GPT-4 / GPT-3.5-turbo, ~100k vocab
enc3 = tiktoken.encoding_for_model("gpt-4o")        # model name -> encoding
enc.encode("<|endoftext|>", allowed_special={"<|endoftext|>"})
```

Other providers count differently: Anthropic exposes a token-counting endpoint, Hugging Face models ship
`tokenizer.json`. Always count with the model's own tokenizer.

## Token counting and cost

Rules of thumb for English with modern tokenizers: about 4 characters or 0.75 words per token. Cost:

```text
cost = input_tokens / 1e6 * price_in + output_tokens / 1e6 * price_out
```

Output tokens are usually priced 3 to 5x input tokens because each is one sequential decode step (module 08).
The context window holds input + output together; a 128k window with a 100k-token prompt leaves at most 28k for
the answer. Code, JSON, non-English text and numbers tokenize less efficiently than prose.

## Exercise: estimate a monthly bill

A service makes 20,000 calls per day. Each call sends a 1,500-token prompt and gets a 400-token answer. Prices
are $2.50 per million input tokens and $10.00 per million output tokens. Print the daily and 30-day cost in
dollars to 2 dp, then the fraction of cost that is output (3 dp).

```python exercise id=cost
calls, tin, tout = 20000, 1500, 400
p_in, p_out = 2.50, 10.00
# TODO
daily = 0.0
out_frac = 0.0
print(f"{daily:.2f} {daily * 30:.2f} {out_frac:.3f}")
```

```text expect id=cost
155.00 4650.00 0.516
```

```python solution id=cost
calls, tin, tout = 20000, 1500, 400
p_in, p_out = 2.50, 10.00
cin = calls * tin / 1e6 * p_in
cout = calls * tout / 1e6 * p_out
daily = cin + cout
out_frac = cout / daily
print(f"{daily:.2f} {daily * 30:.2f} {out_frac:.3f}")
```

By hand: input 30M tokens = $75, output 8M = $80, total $155/day, $4,650/month; output is 21% of tokens but 52%
of cost.

## Interview check

**Q: Why does byte-level BPE never produce an unknown token?**
> Its base vocabulary is all 256 byte values, and any string is a sequence of UTF-8 bytes. Merges only make common byte sequences shorter; rare characters fall back to individual bytes.

**Q: What is the pre-tokenization regex for?**
> It splits text into chunks (words with their leading space, numbers, punctuation runs, whitespace) so BPE merges never cross those boundaries. Without it you would get tokens like "dog." or "dog!" for every punctuation variant.

**Q: Why do newer tokenizers split numbers into groups of up to three digits?**
> So numbers get consistent, compositional tokenizations rather than arbitrary BPE chunks, which measurably helps arithmetic. Some models (Llama 1/2) split every digit individually for the same reason.

**Q: How do you estimate cost and latency for an LLM feature?**
> Count tokens with the model's tokenizer for representative inputs and outputs, multiply by per-million prices (output is pricier), multiply by volume. Latency is roughly time-to-first-token (prefill, grows with input) plus output tokens times per-token decode time.

**Q: What security issue do special tokens raise?**
> If user text containing "<|im_start|>system" were encoded as the real special token, users could forge chat roles. Tokenizers should encode special-token strings from untrusted input as ordinary text; tiktoken raises by default unless allowed_special is set.
