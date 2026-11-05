---
title: N-grams, backoff and perplexity
description: Longer contexts with count tables, the sparsity wall, interpolation and Kneser-Ney ideas, an MLP language model, and perplexity as the shared metric.
minutes: 14
objectives:
  - Build a trigram model and see sparsity grow with n
  - Implement linear interpolation between n-gram orders
  - Explain how Bengio's neural LM escaped the curse of dimensionality
---

## Explain it like I'm 10

To guess better, look further back: two, three or four letters, not one. That is an n-gram model. But longer memory means more combinations, and most never appear in your text, so they have no tallies.

Picture a library with a shelf per possible two-letter start, then per three-letter start. The shelves multiply so fast most stay empty. A smart trick is to ask several helpers: the "look back two" helper, the "look back one" helper and the "how common is this letter" helper, and blend their answers.

Tiny example: blend 60 percent of the long-memory guess, 30 percent of the short-memory guess and 10 percent of the plain-frequency guess. If the long helper has never seen this case, the other two still answer sensibly.

Neural models escape empty shelves by giving similar words similar number codes, so what they learn about "cat" also helps with "dog".

Words to know:
- **N-gram**: a model that looks at the previous n minus 1 tokens.
- **Sparsity**: most possible combinations never appear, so their counts are zero.
- **Interpolation**: mixing several models' guesses with fixed weights that add to 1.
- **Backoff**: use the long-memory model when it has data, otherwise fall back to a shorter one.
- **Kneser-Ney**: classic smoothing that also counts how many different words a word follows.
- **Perplexity**: the average "number of choices" the model feels it has; only fair to compare with the same tokenizer.
- **Embedding**: a list of numbers standing for a word, so similar words get similar lists.

## Longer context, more zeros

An n-gram model conditions on the previous n-1 tokens. More context means sharper predictions on training data
and far more unseen contexts at test time: the number of possible contexts is V^(n-1). With V = 27 characters, a
5-gram has 531,441 contexts; with a 50k word vocabulary a trigram has 2.5 billion.

```python run
import numpy as np
from collections import Counter
text = ("the cat sat on the mat. the dog sat on the log. the cat saw the dog. "
        "a cat and a dog sat on a mat and a log. ")
V = len(set(text))
for n in (1, 2, 3, 4, 5):
    ctx = Counter(text[i:i + n - 1] for i in range(len(text) - n + 1))
    print(f"n={n}: possible contexts {V ** (n - 1):>8}, seen {len(ctx):>4}")
```

## Interpolation and backoff

Mix orders so that a sharp-but-sparse trigram is backed up by a dense bigram and unigram:

```text
P(c | a b) = l3 * P3(c | a b) + l2 * P2(c | b) + l1 * P1(c),   l1 + l2 + l3 = 1
```

Lambdas are tuned on held-out data. **Backoff** (Katz) uses the higher order only when its count is non-zero.
**Kneser-Ney**, the best classic method, subtracts a fixed discount from every seen count and redistributes it
using a *continuation* probability: how many different contexts a word appears after, not how often. ("Francisco"
is frequent but only follows "San", so it should get little backoff mass.) KenLM implements modified Kneser-Ney
and was the standard LM in speech and MT before neural models.

## Perplexity, properly

```text
PPL = exp( -(1/N) * sum_t log P(x_t | context) )
```

It is only comparable between models **with the same tokenizer** on the same text: a character model and a
word model have different N. Lesson 12/02 implements it on our trained GPT and discusses bits-per-byte, the
tokenizer-independent version.

## The neural escape (Bengio et al. 2003)

A neural probabilistic LM embeds each of the previous n-1 words into a dense vector, concatenates them and runs
an MLP to logits. Similar words get similar embeddings, so evidence about "the cat sat" transfers to "the dog
sat" even if the latter was never seen. Parameters grow linearly in context length, not exponentially. The
transformer keeps the embedding idea and replaces "concatenate a fixed window" with attention over the whole
context.

## Exercise: interpolated trigram

Train unigram, bigram and trigram counts on `train`. Score `test` (predict characters 2..end) with
`l3, l2, l1 = 0.6, 0.3, 0.1`, using 0 for an order whose context is unseen. Print the perplexity to 4 dp.

```python exercise id=interp
import numpy as np
from collections import Counter
train = "the cat sat on the mat. the dog sat on the log."
test = "the dog sat on the mat."
uni = Counter(train); bi = Counter(zip(train, train[1:])); tri = Counter(zip(train, train[1:], train[2:]))
total = len(train)
def p(a, b, c, l3=0.6, l2=0.3, l1=0.1):
    # TODO: interpolate P3(c|a b), P2(c|b), P1(c)
    return 1.0
logs = [np.log(p(test[i - 2], test[i - 1], test[i])) for i in range(2, len(test))]
print(round(float(np.exp(-np.mean(logs))), 4))
```

```text expect id=interp
1.5832
```

```python solution id=interp
import numpy as np
from collections import Counter
train = "the cat sat on the mat. the dog sat on the log."
test = "the dog sat on the mat."
uni = Counter(train); bi = Counter(zip(train, train[1:])); tri = Counter(zip(train, train[1:], train[2:]))
total = len(train)
def p(a, b, c, l3=0.6, l2=0.3, l1=0.1):
    ctx3 = sum(v for (x, y, _), v in tri.items() if (x, y) == (a, b))
    ctx2 = sum(v for (x, _), v in bi.items() if x == b)
    p3 = tri[(a, b, c)] / ctx3 if ctx3 else 0.0
    p2 = bi[(b, c)] / ctx2 if ctx2 else 0.0
    p1 = uni[c] / total
    return l3 * p3 + l2 * p2 + l1 * p1
logs = [np.log(p(test[i - 2], test[i - 1], test[i])) for i in range(2, len(test))]
print(round(float(np.exp(-np.mean(logs))), 4))
```

## Interview check

**Q: Why can't we just use a 10-gram model?**
> The number of contexts is V^9; almost all are unseen in any corpus, so estimates are zero or based on one count. Storage and sparsity explode while generalisation does not improve.

**Q: What is the difference between interpolation and backoff?**
> Interpolation always mixes all orders with weights. Backoff uses the highest order whose context was seen and falls back to lower orders only when it was not (with discounting so probabilities still sum to 1).

**Q: What is the key idea of Kneser-Ney?**
> Absolute discounting of seen counts plus a continuation probability for the lower order: a word's backoff probability is proportional to the number of distinct contexts it follows, not its raw frequency.

**Q: Can you compare perplexities of GPT-2 and Llama 3 directly?**
> Not directly: they use different tokenizers, so the per-token average is over different units. Normalise to bits per byte or per character of the same text first.

**Q: What did Bengio's 2003 neural LM contribute?**
> Distributed word representations (embeddings) learned jointly with an MLP language model, so similar words share statistical strength and parameters grow linearly with context, not exponentially.
