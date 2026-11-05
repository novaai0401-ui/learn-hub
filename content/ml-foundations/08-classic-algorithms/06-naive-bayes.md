---
title: Naive Bayes
description: Bayes' rule plus the conditional-independence assumption, a multinomial text classifier with Laplace smoothing built from scratch, log-space arithmetic, and Gaussian naive Bayes.
minutes: 14
objectives:
  - Derive the naive Bayes decision rule
  - Implement multinomial naive Bayes with Laplace smoothing in log space
  - Explain generative vs discriminative models
---

## Explain it like I'm 10

Naive Bayes guesses a category by asking, for each clue, "how common is this clue in each category?", then combining the answers. It trains just by counting, so it is very fast and a good first try for sorting text such as spam.

Story: a letter says "win cheap money". In past spam, "cheap" and "money" appear a lot; in normal letters hardly ever. So spam is the likelier explanation. Naive Bayes multiplies each word's chance under each category, with how common each category is, and picks the winner.

It is "naive" because it pretends words are unrelated, as if "cheap" and "offer" never travel together. That is untrue, but the winner is usually right, even if its percentages are overconfident.

Two tricks: give every word a tiny starting count (**Laplace smoothing**) so one never-seen word cannot make a chance exactly zero; and add logs instead of multiplying tiny numbers, so nothing rounds down to zero.

Tiny example: spam counts are win 3, money 2, now 0. Adding 1 to each gives 4, 3, 1 out of 8: chances 0.5, 0.375, 0.125.

Words to know:

- **Prior**: how common each category is before the clues.
- **Likelihood**: how common a clue is within a category.
- **Conditional independence**: clues assumed not to affect each other, given the category.
- **Log space**: adding logs instead of multiplying probabilities.
- **Generative / discriminative**: modelling how each class produces data, versus modelling the answer directly.

## The model

Bayes: `P(c | x) ∝ P(c) · P(x | c)`. The **naive** assumption: features are conditionally independent
given the class, so `P(x | c) = Π P(xⱼ | c)`. Then predict `argmax_c [log P(c) + Σⱼ log P(xⱼ | c)]`.

The assumption is almost always false (words are correlated), yet naive Bayes ranks classes well,
trains in one counting pass, needs little data and is a strong text baseline. Its **probabilities**
are poorly calibrated (correlated evidence gets counted twice, pushing scores to 0 or 1).

* **Multinomial NB**: word counts. `P(w | c) = (count(w, c) + α) / (Σ count(·, c) + α|V|)`.
* **Laplace smoothing** (α = 1): without it, one unseen word makes the product zero.
* **Bernoulli NB**: word present or not. **Gaussian NB**: continuous features, a normal per class and feature.
* Work in **log space**: multiplying hundreds of small probabilities underflows to 0.

```python run
import numpy as np
from collections import Counter
train = [("win money now", "spam"), ("cheap money offer", "spam"), ("win a cheap prize", "spam"),
         ("meeting at noon", "ham"), ("project meeting notes", "ham"), ("lunch at noon", "ham")]
vocab = sorted({w for t, _ in train for w in t.split()})
classes = ["ham", "spam"]
counts = {c: Counter() for c in classes}; docs = Counter()
for text, c in train:
    docs[c] += 1; counts[c].update(text.split())

def log_probs(text, alpha=1.0):
    out = {}
    for c in classes:
        total = sum(counts[c].values())
        lp = np.log(docs[c] / len(train))
        for w in text.split():
            if w in vocab:                              # ignore words never seen in training
                lp += np.log((counts[c][w] + alpha) / (total + alpha * len(vocab)))
        out[c] = lp
    return out

for msg in ["cheap money", "noon meeting", "win lunch"]:
    lp = log_probs(msg)
    m = max(lp.values()); p_spam = np.exp(lp["spam"] - m) / sum(np.exp(v - m) for v in lp.values())
    print(f"{msg!r:<16} -> {max(lp, key=lp.get):<5} P(spam)={p_spam:.3f}")
```

Check "cheap money" by hand. The vocabulary has 13 words; spam has 10 word tokens and ham 9. Spam:
"cheap" and "money" each appear twice, so (2+1)/(10+13) each, giving (3/23)² = 0.01701. Ham contains
neither word, so (0+1)/(9+13) each, giving (1/22)² = 0.00207. With equal
priors, P(spam) = 0.01701 / (0.01701 + 0.00207) = 0.892, the printed value.

scikit-learn's `MultinomialNB` gives the same three labels (static; importing sklearn costs seconds in the
browser). Note that `CountVectorizer`'s default tokenizer drops one-letter tokens such as "a", so its
vocabulary is slightly different:

```python
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.naive_bayes import MultinomialNB
cv = CountVectorizer(); Xc = cv.fit_transform([t for t, _ in train])
nb = MultinomialNB(alpha=1.0).fit(Xc, [c for _, c in train])
nb.predict(cv.transform(["cheap money", "noon meeting", "win lunch"]))   # ['spam', 'ham', 'spam']
```

## Generative vs discriminative

Naive Bayes is **generative**: it models `P(x | c)` and `P(c)` and could generate data. Logistic
regression is **discriminative**: it models `P(c | x)` directly. Generative models need less data and
handle missing features; discriminative ones usually win with enough data (Ng and Jordan, 2001). In
fact Gaussian NB with shared variances yields a linear decision boundary, the same family as logistic
regression.

## Exercise: smoothed likelihood

In class "spam", word counts are `{"win": 3, "money": 2, "now": 0}` with vocabulary size 3. Print the
Laplace-smoothed P(word | spam) for each word in that order, rounded to 4.

```python exercise id=laplace
counts = {"win": 3, "money": 2, "now": 0}
alpha = 1.0
# TODO
print([0.0, 0.0, 0.0])
```

```text expect id=laplace
[0.5, 0.375, 0.125]
```
```python solution id=laplace
counts = {"win": 3, "money": 2, "now": 0}
alpha = 1.0
total = sum(counts.values()); V = len(counts)
print([round((counts[w] + alpha) / (total + alpha * V), 4) for w in counts])
```

By hand: denominator 5 + 3 = 8, so 4/8, 3/8, 1/8.

## Interview check

**Q: What is "naive" about naive Bayes, and why does it still work?**
> It assumes features are conditionally independent given the class. That is false for text, but classification only needs the argmax to be right, and the errors from correlated features often affect all classes similarly. It is a fast, data-efficient baseline, though its probabilities are overconfident.

**Q: Why do you need Laplace smoothing?**
> A word never seen with a class gives P(w|c) = 0, zeroing the whole product regardless of other evidence. Adding α to every count gives unseen words a small non-zero probability.

**Q: Why compute in log space?**
> Products of many probabilities below 1 underflow to 0 in floating point. Summing logs is stable, and argmax is unchanged. Convert back with the logsumexp trick if you need probabilities.

**Q: Generative vs discriminative models?**
> Generative models learn the joint P(x, y) (via P(x|y)P(y)); discriminative models learn P(y|x) or a decision boundary directly. Generative models converge with less data and can handle missing inputs; discriminative models typically have lower asymptotic error.

**Q: When would you choose naive Bayes today?**
> As a quick baseline for text classification, with very little labelled data, for streaming/online updates (just update counts), or when training must be extremely cheap. For accuracy, logistic regression on TF-IDF or a fine-tuned transformer usually wins.
