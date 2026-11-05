---
title: A count-based bigram model
description: Build the simplest real language model from counts, sample from it, measure its loss, and see why smoothing is needed.
minutes: 14
objectives:
  - Build a bigram count matrix and normalise it into probabilities
  - Sample text and compute the average negative log-likelihood
  - Apply add-k smoothing and explain why zero probabilities break the loss
---

## Explain it like I'm 10

The simplest language model just counts. Read a lot of text and, for every letter, tally which letter came right after it. To guess what follows a letter, look at its tally and favour the common ones.

Imagine a notebook with one page per letter. On the "t" page you make a tick every time you see what comes after a "t". Turn the ticks into fractions and you have a model.

Tiny example: if "t" was followed by "h" 6 times and by a space 4 times, then after "t" the model says "h" 60 percent and space 40 percent.

The catch: if a pair never appeared, its chance is zero, and a zero makes the penalty infinitely big. So we pretend every pair was seen a little (say once) to keep every chance above zero. That is called smoothing.

Words to know:
- **Bigram**: a pair of neighbours, here one character and the character after it.
- **Count matrix**: a table with one row per letter, holding the tallies of what came next.
- **Normalise**: divide each row by its total so the numbers become fractions that add up to 1.
- **NLL (negative log-likelihood)**: the average penalty on real text; smaller means a better fit.
- **Add-k smoothing**: add a small number k to every count so nothing has zero chance.
- **Held-out data**: text kept aside to test the model, not used for counting.

## Counts are a model

A **bigram** model approximates `P(x_t | x_<t)` by `P(x_t | x_(t-1))`. The maximum-likelihood estimate is a
ratio of counts: `P(b | a) = count(a b) / count(a)`. Store it as a V x V matrix where row `a` is the
next-character distribution after `a`. This is the baseline every neural model in this track must beat.

```python run
import numpy as np
text = "the cat sat on the mat. the dog sat on the log."
chars = sorted(set(text)); V = len(chars); stoi = {c: i for i, c in enumerate(chars)}
N = np.zeros((V, V))
for a, b in zip(text, text[1:]):
    N[stoi[a], stoi[b]] += 1
P = N / N.sum(1, keepdims=True)
print("vocab:", repr("".join(chars)), "V =", V)
row = P[stoi["t"]]
print("after 't':", {chars[j]: round(float(row[j]), 3) for j in np.nonzero(row)[0]})
rng = np.random.default_rng(0); i = stoi["t"]; out = "t"
for _ in range(30):                      # sample 30 characters
    i = rng.choice(V, p=P[i]); out += chars[i]
print(repr(out))
nll = -np.mean([np.log(P[stoi[a], stoi[b]]) for a, b in zip(text, text[1:])])
print("train NLL:", round(float(nll), 4), "uniform:", round(float(np.log(V)), 4))
```

The samples look locally plausible and globally nonsense: one character of context is not enough. The training
NLL is well below the uniform baseline `ln V`, so the counts captured real structure.

## The zero-probability problem

If test text contains a bigram never seen in training, `P = 0` and `-log 0 = infinity`: a single unseen pair
makes the average loss infinite. **Add-k smoothing** (Laplace when k = 1) pretends every pair was seen k extra
times: `P(b|a) = (count(a b) + k) / (count(a) + k V)`. Smaller k trusts the data more. Better schemes
(interpolation, backoff, Kneser-Ney) are in the n-gram lesson.

## Exercise: smoothed held-out loss

Train counts on `train`, then compute the mean NLL on `test` with add-k smoothing for k = 1 and k = 0.1. Print
each as `k loss` with 4 dp. The vocabulary is the characters of `train + test`.

```python exercise id=smooth
import numpy as np
train = "the cat sat on the mat"
test = "the bat sat"
chars = sorted(set(train + test)); V = len(chars); stoi = {c: i for i, c in enumerate(chars)}
N = np.zeros((V, V))
for a, b in zip(train, train[1:]):
    N[stoi[a], stoi[b]] += 1
for k in (1, 0.1):
    # TODO: smoothed P, then mean NLL over the test bigrams
    loss = 0.0
    print(k, round(loss, 4))
```

```text expect id=smooth
1 1.7699
0.1 1.1981
```

```python solution id=smooth
import numpy as np
train = "the cat sat on the mat"
test = "the bat sat"
chars = sorted(set(train + test)); V = len(chars); stoi = {c: i for i, c in enumerate(chars)}
N = np.zeros((V, V))
for a, b in zip(train, train[1:]):
    N[stoi[a], stoi[b]] += 1
for k in (1, 0.1):
    P = (N + k) / (N + k).sum(1, keepdims=True)
    loss = -np.mean([np.log(P[stoi[a], stoi[b]]) for a, b in zip(test, test[1:])])
    print(k, round(float(loss), 4))
```

Smaller k gives a lower loss here because most test bigrams were seen, but it pays more for the unseen
`" b"` and `"ba"`. On a larger test set the optimum k is found on held-out data.

## Interview check

**Q: What is the MLE estimate of a bigram probability?**
> count(a, b) / count(a): the fraction of times b followed a in training. It is exactly what minimising cross-entropy over a free table of probabilities converges to.

**Q: Why does an unsmoothed n-gram model fail on held-out text?**
> Unseen n-grams get probability 0, so their log-probability is minus infinity and the average loss is infinite. Smoothing reserves probability mass for unseen events.

**Q: How many parameters does a bigram model have?**
> V x V cells (V x (V-1) free, since rows sum to 1). For a 50k word vocabulary that is 2.5 billion, mostly zero, which is why n-grams beyond small n are sparse and memory hungry.

**Q: What does k control in add-k smoothing?**
> How much probability mass moves from seen to unseen events. Large k flattens every row toward uniform (underfits); tiny k approaches MLE (overconfident, huge loss on rare unseen pairs). Tune it on held-out data.

**Q: Why are the samples locally plausible but globally nonsense?**
> The model conditions on one previous character only, so it captures letter-pair statistics but nothing about words, syntax or meaning. Longer, learned context is the story of the rest of this track.
