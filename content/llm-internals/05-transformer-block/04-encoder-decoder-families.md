---
title: Encoder-only, decoder-only and encoder-decoder
description: BERT, GPT and T5 compared by attention mask, training objective and use case, with masked language modelling and span corruption implemented as data transforms.
minutes: 14
objectives:
  - Contrast bidirectional, causal and prefix/cross attention masks
  - Implement BERT's MLM masking and T5's span corruption on a token list
  - Explain why decoder-only won for general LLMs
---

## Explain it like I'm 10

Transformers come in three family shapes, sorted by what each token is allowed to see.

- **Encoder-only (like BERT)**: every word sees every other word, before and after. It is trained by hiding some words and guessing them, like a fill-in-the-blanks worksheet. Great for understanding and sorting text, poor at writing.
- **Decoder-only (like GPT)**: each word sees only the words before it, and it learns to guess the next one. This is the chatbot family.
- **Encoder-decoder (like T5)**: one part reads the whole input with full view, the other writes the output one word at a time while looking back at the reader's notes. Good for translation and summaries.

Analogy: a reader who can flip back and forth through a page, a storyteller who only knows what has been said so far, and a translator who reads a full sentence and then speaks.

Tiny example: T5 might turn "Thank you for inviting me" into "Thank you [blank 0] me" and learn to output "[blank 0] for inviting".

Words to know:
- **Bidirectional attention**: every token can see all others.
- **Causal attention**: tokens see only the past.
- **Masked language modelling (MLM)**: hide about 15 percent of tokens and predict them.
- **Span corruption**: replace whole runs of tokens with placeholder tokens and predict the missing runs.
- **Sentinel token**: a placeholder like `<extra_id_0>` marking a removed span.
- **Cross-attention**: the writer's queries looking at the reader's keys and values.

## Three families

| | Encoder-only (BERT, RoBERTa, DeBERTa) | Decoder-only (GPT, Llama, Claude) | Encoder-decoder (T5, BART, original Transformer) |
|---|---|---|---|
| Attention | bidirectional (every token sees all) | causal (sees the past) | encoder bidirectional, decoder causal + cross-attention |
| Objective | masked LM: predict masked tokens | next-token prediction | span corruption / denoising, seq2seq |
| Output | contextual embeddings | text continuation | text conditioned on an input |
| Typical use | classification, NER, retrieval embeddings, rerankers | general generation, chat, code | translation, summarisation, structured transforms |

```python run
import numpy as np
T = 5
bidirectional = np.ones((T, T), int)
causal = np.tril(np.ones((T, T), int))
prefix = causal.copy(); prefix[:, :2] = 1          # prefix LM: first 2 tokens are seen by everyone
print("bidirectional\n", bidirectional, "\ncausal\n", causal, "\nprefix-LM (prefix=2)\n", prefix)
```

## Masked language modelling (BERT)

Choose 15% of positions. Of those: 80% replaced by `[MASK]`, 10% by a random token, 10% left unchanged. Loss only
on the chosen positions. The 80/10/10 split avoids a train/test mismatch (no `[MASK]` at fine-tune time) and forces
the model to keep good representations of every token. Only 15% of tokens produce a learning signal, which is
one reason MLM is less sample-efficient than next-token prediction, where every token is a target.

## Span corruption (T5)

Replace random spans (average length 3, 15% of tokens) with sentinel tokens `<extra_id_0>`, `<extra_id_1>`... The
encoder reads the corrupted input; the decoder outputs the sentinels followed by the dropped spans.

```text
input : Thank you <extra_id_0> me to your party <extra_id_1> week .
target: <extra_id_0> for inviting <extra_id_1> last <extra_id_2>
```

## Why decoder-only won

* One objective uses every token, scales simply, and generation is the native task.
* Any task can be phrased as a prompt plus continuation (instruction tuning, in-context learning).
* KV caching makes autoregressive decoding efficient; there is one stack to optimise.
* Encoders remain the right tool for embeddings, classification and reranking at low latency
  (e.g. ModernBERT, 2024), and encoder-decoders for some translation and speech (Whisper) workloads.

## Exercise: span corruption

Given tokens and spans (start, end) to drop (end exclusive, non-overlapping, sorted), build the T5 input and
target lists. Number sentinels from 0 and end the target with the next sentinel. Print both joined by spaces.

```python exercise id=t5
tokens = "Thank you for inviting me to your party last week .".split()
spans = [(2, 4), (8, 9)]
# TODO
inp, tgt = [], []
print(" ".join(inp)); print(" ".join(tgt))
```

```text expect id=t5
Thank you <extra_id_0> me to your party <extra_id_1> week .
<extra_id_0> for inviting <extra_id_1> last <extra_id_2>
```

```python solution id=t5
tokens = "Thank you for inviting me to your party last week .".split()
spans = [(2, 4), (8, 9)]
inp, tgt, prev = [], [], 0
for n, (s, e) in enumerate(spans):
    sent = f"<extra_id_{n}>"
    inp += tokens[prev:s] + [sent]
    tgt += [sent] + tokens[s:e]
    prev = e
inp += tokens[prev:]
tgt.append(f"<extra_id_{len(spans)}>")
print(" ".join(inp)); print(" ".join(tgt))
```

## Exercise: BERT masking

With `rng = np.random.default_rng(0)`, pick masked positions by `rng.random(len(tokens)) < 0.15`; for each picked
position draw `r = rng.random()`: `< 0.8` -> `[MASK]`, `< 0.9` -> `rng.choice(vocab)`, else unchanged. Print the
corrupted tokens and the list of target positions. (The sentence is repeated 5 times so several positions are
chosen.)

```python exercise id=mlm
import numpy as np
tokens = ("the cat sat on the mat " * 5).split()
vocab = sorted(set(tokens))
rng = np.random.default_rng(0)
# TODO
out, targets = list(tokens), []
print(" ".join(out)); print(targets)
```

```text expect id=mlm
the cat [MASK] [MASK] the mat the cat sat on the [MASK] the [MASK] sat on the mat the cat [MASK] [MASK] the mat the cat sat on the mat
[2, 3, 11, 13, 20, 21]
```

```python solution id=mlm
import numpy as np
tokens = ("the cat sat on the mat " * 5).split()
vocab = sorted(set(tokens))
rng = np.random.default_rng(0)
pick = rng.random(len(tokens)) < 0.15
out, targets = list(tokens), []
for i in np.nonzero(pick)[0]:
    targets.append(int(i))
    r = rng.random()
    if r < 0.8:
        out[i] = "[MASK]"
    elif r < 0.9:
        out[i] = str(rng.choice(vocab))
print(" ".join(out)); print(targets)
```

## Interview check

**Q: BERT vs GPT in one sentence each?**
> BERT is an encoder trained with masked language modelling and bidirectional attention, used for understanding and embeddings. GPT is a decoder trained with causal next-token prediction, used for generation.

**Q: Why can't you generate text fluently with BERT?**
> It was trained to fill masked positions using context on both sides, not to predict the next token from the past only, and has no causal structure or KV cache; iterative mask-filling is possible but slow and weak.

**Q: Why the 80/10/10 rule in MLM?**
> If every selected token were [MASK], the model would only learn representations for [MASK] positions and would face a mismatch at fine-tuning, where [MASK] never appears. Random and unchanged tokens force useful representations for all tokens.

**Q: What does cross-attention do in an encoder-decoder?**
> Decoder queries attend to the encoder's output keys and values, so each generated token can look at the whole input sequence; it sits between the decoder's causal self-attention and its MLP.

**Q: When would you still pick an encoder model today?**
> For embeddings in retrieval, classification, NER, and rerankers where you need a single forward pass, low latency and bidirectional context, and where a small fine-tuned encoder beats prompting a big decoder on cost.
