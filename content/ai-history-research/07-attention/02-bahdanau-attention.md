---
title: Attention (Bahdanau 2014, Luong 2015)
description: Letting the decoder look back at every input word, the soft-alignment weights, and attention computed by hand for a translation step.
minutes: 14
objectives:
  - Compute attention weights and a context vector by hand
  - Contrast additive (Bahdanau) and dot-product (Luong) scoring
  - Explain why attention also gave interpretable alignments
---

## Explain it like I'm 10

Back to the friend retelling a story. Now they are allowed to **keep the whole book open** and, for each sentence they
say, glance back at the parts that matter most. Translating "the black cat", when they say "chat" they look mostly at
"cat"; when they say "noir" they look mostly at "black". Deciding where to look, and how much, is **attention**.

**Example:** attention weights for the word "chat" might be the 0.1, black 0.2, cat 0.7. They add up to 1, like sharing out
100 points of focus.

Words to know: a **score** says how relevant each input word is right now. **Softmax** turns scores into weights that are
positive and add up to 1. The **context vector** is the weighted mix of the input words using those weights.

Now the full adult version.

## The mechanism

Bahdanau, Cho and Bengio, *Neural Machine Translation by Jointly Learning to Align and Translate* (arXiv 2014, ICLR 2015).
At decoder step t with state `s`, for every encoder state `h_i`:

```text
score_i  = v . tanh(W s + U h_i)        # additive attention (Bahdanau)
alpha    = softmax(score)               # weights over input positions, sum to 1
context  = sum_i alpha_i h_i            # fed into the decoder with s
```

Luong, Pham and Manning (2015) simplified the score to a dot product `s . h_i` (or `s . W h_i`), which is cheaper and is
what the Transformer kept.

```python run
import numpy as np
words = ["the", "black", "cat"]
H = np.array([[1.0, 0.0, 0.0],      # encoder state for "the"
              [0.0, 1.0, 0.2],      # "black"
              [0.1, 0.2, 1.0]])     # "cat"
def attend(s):
    scores = H @ s                         # Luong dot-product scores
    w = np.exp(scores - scores.max()); w /= w.sum()
    return w, w @ H

for target, s in [("chat", np.array([0.0, 0.1, 2.0])), ("noir", np.array([0.0, 2.0, 0.1]))]:
    w, ctx = attend(s)
    print(target, dict(zip(words, np.round(w, 3).tolist())), "context", np.round(ctx, 3).tolist())
```

The model learns these weights without ever being told an alignment. Plotting `alpha` over a sentence pair gave the first
widely shown pictures of what a network "looks at", and it learned word reorderings such as French adjective-noun order.

## Why it was a turning point

- The context is rebuilt at every step from **all** inputs, so capacity grows with input length. Long-sentence BLEU stopped
  collapsing.
- Gradients reach every input word in one hop, not through many recurrent steps.
- It was general: image captioning ("Show, Attend and Tell", 2015), speech, and reading comprehension used it.

The next question, asked in 2017, was: if attention does the important work, do we need the recurrence at all?

## Exercise: additive attention

Compute Bahdanau's additive score `v . tanh(W s + U h_i)` for each encoder state with the given matrices, softmax it, and
print the weights rounded to 3.

```python exercise id=additive
import numpy as np
H = np.array([[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]])
s = np.array([0.5, -0.5])
W = np.array([[1.0, 0.0], [0.0, 1.0]])
U = np.array([[1.0, 0.0], [0.0, 1.0]])
v = np.array([1.0, -1.0])
scores = np.zeros(3)  # TODO: one score per row h of H
w = np.exp(scores - scores.max()); w /= w.sum()
print(np.round(w, 3).tolist())
```

```python solution id=additive
import numpy as np
H = np.array([[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]])
s = np.array([0.5, -0.5])
W = np.array([[1.0, 0.0], [0.0, 1.0]])
U = np.array([[1.0, 0.0], [0.0, 1.0]])
v = np.array([1.0, -1.0])
scores = np.array([v @ np.tanh(W @ s + U @ h) for h in H])
w = np.exp(scores - scores.max()); w /= w.sum()
print(np.round(w, 3).tolist())
```

```text expect id=additive
[0.605, 0.154, 0.24]
```

By hand for the first row: `W s + U h = [1.5, -0.5]`, tanh gives about `[0.905, -0.462]`, and `v .` that is 1.367. The
second row gives `tanh([0.5, 0.5])` and a score of 0. The first state wins.

## Interview check

**Q: What problem did attention solve in seq2seq?**
> The fixed-vector bottleneck: the decoder can draw a fresh weighted summary of all encoder states at each step, so long inputs no longer have to fit in one vector.

**Q: Additive vs dot-product attention?**
> Additive (Bahdanau) scores with a small feed-forward net, v . tanh(Ws + Uh); dot-product (Luong) uses s . h. Dot-product is faster on matrix hardware and, with scaling by 1/sqrt(d), works as well.

**Q: Are attention weights an explanation?**
> Only partly. They show where information was read from, but Jain and Wallace (2019) showed different weights can give the same output, so treat them as a hint, not a faithful explanation.

**Q: Why does attention help gradients?**
> Every input position is one step from every output position, so gradients do not decay through a long chain of recurrent steps.

**Q: What does softmax do in attention?**
> It turns arbitrary scores into positive weights summing to 1, making the context a convex combination of the values; subtracting the max first keeps it numerically stable.
