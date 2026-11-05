---
title: Statistical NLP and n-gram models (1980s to 2000s)
description: The quip about firing linguists, IBM statistical translation, and a bigram language model with smoothing built and scored by perplexity.
minutes: 14
objectives:
  - Explain the shift from grammar rules to counted statistics
  - Build a bigram model with add-one smoothing
  - Compute perplexity and explain what it measures
---

## Explain it like I'm 10

Play a game: I say a word, you guess the next one. After "peanut butter and" you say "jelly", because you have heard it a
thousand times. You did not learn a grammar rule, you just remember **what usually comes next**. A computer can do the
same by counting: in lots of text, how often does each word follow each other word? That is an **n-gram model**. A
**bigram** looks at one previous word, a **trigram** at two.

**Example:** in "the cat sat. the cat ran. the dog sat." the word after "the" is "cat" 2 times out of 3, so the guess is
"cat" with probability 2/3.

**Perplexity** is how surprised the model is on new text. Low perplexity means it guessed well. If the model gives every
word an even chance among 10 words, its perplexity is 10, like rolling a 10-sided die.

Now the full adult version.

## Rules to counts

Through the 1970s, language processing meant hand-written grammars. In the late 1980s IBM's speech group under Frederick
Jelinek showed that **statistical** models trained on data worked better. The quote attributed to him, "every time I fire a
linguist, the performance of the speech recogniser goes up", captures the mood (he said later it was a joke and
slightly misquoted). IBM's Candide project and the "IBM models" (Brown et al., 1993) did statistical machine translation
by aligning words in parallel text, which led to Google Translate's phrase-based system (2006 to 2016).

The deep idea is Claude Shannon's (1948 and 1951): language can be modelled as a probability distribution over the next
symbol, and its information content measured in bits. Every LLM is still that, just with a far better model.

## A bigram model

```python run
from collections import Counter, defaultdict
import math

train = "the cat sat on the mat . the dog sat on the log . the cat ran .".split()
test = "the dog ran on the mat .".split()
vocab = sorted(set(train) | set(test))
V = len(vocab)

bigrams = defaultdict(Counter)
for a, b in zip(train, train[1:]):
    bigrams[a][b] += 1

def p(b, a, k=1.0):                       # add-k smoothing
    return (bigrams[a][b] + k) / (sum(bigrams[a].values()) + k * V)

print("P(cat | the) =", round(p("cat", "the"), 4))
print("P(ran | dog) =", round(p("ran", "dog"), 4), "(never seen, but not zero)")

def perplexity(words):
    logp = sum(math.log(p(b, a)) for a, b in zip(words, words[1:]))
    return math.exp(-logp / (len(words) - 1))

print("test perplexity:", round(perplexity(test), 3), "vocab size:", V)
```

Without smoothing, one unseen pair ("dog ran") gives probability 0 and infinite perplexity. Add-one (Laplace) is the
simplest fix; real systems used Kneser-Ney smoothing and backoff to shorter contexts.

## The curse of n

A larger `n` captures more context but most n-grams are never seen. With a 50,000-word vocabulary there are 50,000^3 =
1.25 x 10^14 possible trigrams. Counts cannot generalise: seeing "the cat sat" tells you nothing about "the dog sat".
Bengio et al.'s *Neural Probabilistic Language Model* (2003) fixed that with word embeddings, the subject of module 06.
Deeper treatment: [n-grams and perplexity](/learn/llm-internals/01-language-modelling/04-ngrams-and-perplexity).

## Exercise: perplexity of a uniform model

A model that gives every word probability 1/V has perplexity exactly V. Show it: compute perplexity of `test` under
`p = 1/V` for V = 10 and V = 50000, rounded to 4.

```python exercise id=uniform-ppl
import math
test = "the dog ran on the mat .".split()
for V in [10, 50000]:
    logp = 0.0  # TODO: sum of log(1/V) over the len(test)-1 predictions
    print(V, round(math.exp(-logp / (len(test) - 1)), 4))
```

```python solution id=uniform-ppl
import math
test = "the dog ran on the mat .".split()
for V in [10, 50000]:
    logp = sum(math.log(1 / V) for _ in range(len(test) - 1))
    print(V, round(math.exp(-logp / (len(test) - 1)), 4))
```

```text expect id=uniform-ppl
10 10.0
50000 50000.0
```

## Interview check

**Q: What is perplexity?**
> The exponential of the average negative log-likelihood per token on held-out text. It is the effective number of equally likely choices the model is choosing between; lower is better, and a uniform model over V words scores V.

**Q: Why smoothing?**
> Unseen n-grams would get probability zero and make the whole sentence probability zero. Smoothing (add-k, Kneser-Ney, backoff) moves some mass to unseen events.

**Q: What was the statistical revolution in NLP?**
> From the late 1980s, IBM and others replaced hand-written rules with probabilistic models learned from large corpora, first in speech recognition and then translation, and they won on accuracy.

**Q: What is the limit of n-gram models?**
> Data sparsity: the number of possible contexts grows exponentially with n, and counts do not share information between similar words, so they cannot generalise.

**Q: How does an LLM relate to an n-gram model?**
> Same objective, predicting the next token, but with a neural network over a long context that shares statistical strength through embeddings instead of a lookup table of counts.
