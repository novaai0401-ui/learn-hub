---
title: Pretraining, BERT and GPT (2018 to 2020)
description: ELMo, ULMFiT, GPT-1, BERT, GPT-2 and GPT-3; masked vs causal objectives built as training pairs; and the discovery of in-context learning.
minutes: 15
objectives:
  - Contrast masked (BERT) and causal (GPT) language modelling
  - Build training examples for each objective
  - Explain few-shot in-context learning and why GPT-3 surprised people
---

## Explain it like I'm 10

Before 2018, every new language task (spotting spam, answering questions) needed a model trained from zero on examples of
that exact task. Then people had an idea: first let a model read a huge library just to learn how language works
(**pretraining**), then teach it the specific task quickly (**fine-tuning**). Like learning to read before learning to do
homework.

There were two ways to practise reading:
- **BERT** played *fill in the blank*: "The cat [blank] on the mat" -> "sat". It sees words on both sides.
- **GPT** played *guess the next word*: "The cat sat on the" -> "mat". It only sees words before.

Guess-the-next-word turned out to be great for **writing**, and when GPT-3 got very big it could do new tasks just from a
few examples in the prompt, with no extra training. That is **in-context learning**.

Now the full adult version.

## Timeline

| Date | Model | Idea |
|---|---|---|
| Jan 2018 | ULMFiT (Howard and Ruder) | Pretrain an LM, then fine-tune: transfer learning for NLP |
| Feb 2018 | ELMo (AllenNLP; NAACL, June 2018) | Contextual embeddings from a bidirectional LSTM LM |
| Jun 2018 | GPT-1 (OpenAI) | Decoder-only Transformer, 117M parameters, generative pretraining then fine-tuning |
| Oct 2018 | BERT (Google) | Encoder-only, masked LM plus next-sentence prediction; 340M (large); top of GLUE and SQuAD |
| Feb 2019 | GPT-2 | 1.5B parameters, zero-shot tasks; staged release over misuse concerns |
| Oct 2019 | T5 (Google) | Encoder-decoder, every task as text-to-text |
| May 2020 | GPT-3 | 175B parameters, 300B tokens; few-shot in-context learning |

BERT-style encoders dominated classification and search in 2019 to 2021 and still power many embedding and reranking
models. Decoder-only GPT-style models won generation and, with scale, almost everything else.

## The two objectives as data

```python run
import random
random.seed(0)
tokens = "the cat sat on the mat".split()

print("causal LM (GPT): predict each next token from the prefix")
for t in range(1, len(tokens)):
    print("  ", " ".join(tokens[:t]), "->", tokens[t])

print("masked LM (BERT): hide ~15% of tokens, predict them from both sides")
masked = list(tokens)
positions = sorted(random.sample(range(len(tokens)), 2))
for p in positions:
    masked[p] = "[MASK]"
print("  ", " ".join(masked), "-> targets", {p: tokens[p] for p in positions})
```

The causal objective gets a training signal at **every** position from one forward pass. BERT gets one only at masked
positions (15%), but each prediction sees both sides. BERT also cannot generate text left to right naturally.

## In-context learning

GPT-3's paper (Brown et al., *Language Models are Few-Shot Learners*, 2020) showed that putting a few input-output
examples in the prompt made the model do the task, with no gradient updates, and that the ability improved sharply with
model size. That is when "prompting" became an engineering discipline.

```text
Translate English to French:
sea otter => loutre de mer
cheese => fromage
peppermint =>            # GPT-3 continues: menthe poivrée
```

## Exercise: count the training signal

For a sequence of `n` tokens, a causal LM gets `n - 1` predictions; BERT with 15% masking gets `round(0.15 * n)`. Print
both and the ratio for n = 128, 512 and 2048.

```python exercise id=signal
for n in [128, 512, 2048]:
    causal = 0   # TODO
    masked = 0   # TODO
    print(n, causal, masked, round(causal / masked, 2))
```

```python solution id=signal
for n in [128, 512, 2048]:
    causal = n - 1
    masked = round(0.15 * n)
    print(n, causal, masked, round(causal / masked, 2))
```

```text expect id=signal
128 127 19 6.68
512 511 77 6.64
2048 2047 307 6.67
```

About 6.6 times more supervised positions per sequence: one reason causal LMs make efficient use of data at scale.
Encoder families are covered in depth in [encoder-decoder families](/learn/llm-internals/05-transformer-block/04-encoder-decoder-families).

## Interview check

**Q: BERT vs GPT in one sentence each?**
> BERT is an encoder trained to fill in masked tokens using both sides of context, good for understanding tasks and embeddings. GPT is a decoder trained to predict the next token from the left, good for generation and, at scale, general tasks.

**Q: What is in-context learning?**
> The model performs a new task from instructions or a few examples in the prompt, with no weight updates. It was the headline finding of GPT-3 and grows with scale.

**Q: Why did decoder-only models win?**
> One simple objective with signal at every position, natural generation, emergent few-shot ability with scale, and easy use as a general interface through prompting and later instruction tuning.

**Q: What was the pretrain-then-fine-tune shift?**
> Instead of training each task model from scratch, pretrain one model on unlabelled text and fine-tune on small labelled sets. ULMFiT, GPT-1 and BERT established it in 2018.

**Q: Why was GPT-2 released in stages?**
> OpenAI cited concerns about misuse such as generated disinformation and released the 1.5B model only after smaller ones, in 2019. It started the debate about staged and open release that continues today.
