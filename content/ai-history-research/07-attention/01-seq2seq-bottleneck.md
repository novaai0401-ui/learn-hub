---
title: Seq2seq and the fixed-vector bottleneck (2014)
description: Sutskever, Vinyals and Le's encoder-decoder, why squeezing a sentence into one vector fails on long inputs, and an experiment that shows it.
minutes: 13
objectives:
  - Describe the encoder-decoder architecture
  - Show that a fixed-size summary loses information as inputs grow
  - Explain the tricks (reversing input, beam search) and the limit they hit
---

## Explain it like I'm 10

Imagine a friend reads a long story, then must tell it to you in another language, but they may only remember it by
writing **one short sticky note**. For a short story, fine. For a long one, the sticky note cannot hold everything and
the end of the retelling goes wrong. Early translation networks worked like that: an **encoder** read the sentence and
squeezed it into one list of numbers (the sticky note), and a **decoder** wrote the translation from that note alone.

**Example:** a sticky note with room for 8 numbers can store a 4-word sentence perfectly but not a 40-word one.

Words to know: **seq2seq** means "sequence to sequence", turning one sequence (an English sentence) into another (a French
one). The **bottleneck** is the single fixed-size note everything must pass through.

Now the full adult version.

## The architecture

Sutskever, Vinyals and Le (Google, 2014) and Cho et al. (2014) used one LSTM to **encode** the source sentence into its
final hidden state and another LSTM to **decode** the target, conditioned on that vector. Trained end to end on WMT
English-French, a deep LSTM ensemble reached 34.8 BLEU, competitive with phrase-based systems. Two tricks mattered:

- **Reversing the source** sentence put the first source words near the first target words, shortening dependencies.
- **Beam search** at decode time kept the k best partial translations instead of taking the greedy choice.

Seq2seq made one recipe work for translation, summarisation, speech and parsing. In 2016 Google Translate switched to a
neural system (GNMT).

## The bottleneck, measured

Encode a sequence into a fixed vector of size `d` and try to read every element back. Here the "encoder" is a random
linear projection (a stand-in for a trained LSTM state) and the "decoder" the best linear read-out (least squares).

```python run
import numpy as np
rng = np.random.default_rng(0)
d = 8
for n in [4, 8, 16, 32, 64]:
    X = rng.normal(0, 1, (500, n))          # 500 random "sentences" of length n
    P = rng.normal(0, 1, (n, d))            # encoder: n numbers -> d numbers
    Z = X @ P
    R, *_ = np.linalg.lstsq(Z, X, rcond=None)   # best linear decoder back to n numbers
    err = np.mean((Z @ R - X) ** 2)
    print(f"length {n:3}  state {d}  reconstruction error {err:.3f}")
```

Once the sequence is longer than the state, error climbs towards 1.0 (the variance of the data, meaning "remembers
nothing"). A trained LSTM is far smarter than this, but the information limit is the same, and BLEU of these models
dropped sharply on sentences over about 30 words (Cho et al., 2014).

## Exercise: the fraction remembered

For a linear encoder of rank `d` and random data with `n` independent dimensions, the best decoder recovers about
`min(d, n) / n` of the variance. Print that fraction for d = 8 and n = 4, 8, 16, 32, 64, rounded to 3.

```python exercise id=fraction
d = 8
for n in [4, 8, 16, 32, 64]:
    frac = 0.0  # TODO
    print(n, round(frac, 3))
```

```python solution id=fraction
d = 8
for n in [4, 8, 16, 32, 64]:
    frac = min(d, n) / n
    print(n, round(frac, 3))
```

```text expect id=fraction
4 1.0
8 1.0
16 0.5
32 0.25
64 0.125
```

Compare with the run cell: its errors (0.489, 0.738, 0.864) are close to 1 - fraction (0.5, 0.75, 0.875); the small gap comes from fitting the decoder on a finite sample.

## Interview check

**Q: What is a seq2seq model?**
> An encoder network that reads the input sequence into a representation and a decoder network that generates the output sequence from it, trained end to end. Originally two LSTMs.

**Q: What is the bottleneck problem?**
> The whole input must pass through one fixed-size vector, so capacity does not grow with input length and quality falls on long sentences.

**Q: Why reverse the source sentence?**
> It put the start of the source next to the start of the target, creating short-range dependencies that made optimisation easier. Attention made the trick unnecessary.

**Q: What is beam search?**
> Keeping the k highest-scoring partial outputs at each decoding step instead of only the best one, trading compute for a better approximation of the most likely sequence.

**Q: What fixed the bottleneck?**
> Attention (Bahdanau, Cho and Bengio, 2014): let the decoder look at all encoder states at every step, with learned weights, so the representation grows with the input.
