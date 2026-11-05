---
title: Invariance and directional tests
description: "CheckList's behavioural testing: minimum functionality, invariance and directional expectation tests."
minutes: 12
objectives:
  - Write MFT, INV and DIR tests
  - Apply them to a classifier
---

## Explain it like I'm 10

These are behaviour tests for models, from a method called CheckList. Minimum functionality tests check simple cases always work. Invariance tests check that unimportant changes do not change the answer. Directional tests check that a meaningful change moves the answer the right way.

It is like testing a mood-reading robot. "I love this" must read as happy. Changing "London" to "Paris" in a sentence should not change the mood. Adding "but it broke on day one" should make the mood more negative, not more positive.

Tiny example: you swap the city name in 50 reviews. In 4 of them, the predicted mood changes. The invariance failure rate is 4 out of 50, or 8 percent.

Words to know:
- Behavioural testing: testing what a model does, not how it is built.
- CheckList: a well-known method for behavioural tests of language models.
- Minimum functionality test: simple cases that must always work.
- Invariance test: a change that should not change the output.
- Directional test: a change that should push the output a known way.
- Failure rate: the share of test cases that fail.

Ribeiro et al.'s **CheckList** (2020) brought behavioural testing to NLP models. Three kinds:

* **Minimum functionality test (MFT):** simple cases that must work.
* **Invariance test (INV):** a change that must not move the output: a typo, a name swap.
* **Directional expectation test (DIR):** a change that must move it a known way: adding "not good" should not raise sentiment.

These need no labels, which is why they scale: you compare two outputs.

```python run
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

X = ["great product love it", "excellent service", "really good", "love this",
     "terrible product hate it", "awful service", "really bad", "hate this"]
y = [1, 1, 1, 1, 0, 0, 0, 0]
vec = TfidfVectorizer()
clf = LogisticRegression().fit(vec.fit_transform(X), y)

def p(t):
    return float(clf.predict_proba(vec.transform([t]))[0, 1])

print("MFT 'love it' positive:", p("love it") > 0.5)
print("INV name swap delta:", round(abs(p("Ana loves good service") - p("Bob loves good service")), 4))
base, worse = p("good service"), p("good service but awful product")
print("DIR adding negative lowers:", worse < base)
print("MFT negation 'not good' is negative:", p("not good") < 0.5)
```

The last line fails: bag-of-words has no notion of negation. A 100% accurate test set could hide that, and this is why behavioural tests complement accuracy. For LLMs use the same ideas: paraphrase, typos, reordered context, irrelevant sentences.

## Exercise: failure rates

```python exercise id=inv
# inv_rate: share of pairs (a, b) where |f(a)-f(b)| > tol.
# dir_rate: share of pairs (base, changed) where f(changed) is not lower than f(base).
def inv_rate(f, pairs, tol=0.05):
    return 0.0  # TODO

def dir_rate(f, pairs):
    return 0.0  # TODO

score = {"good": 0.9, "g00d": 0.6, "fine": 0.7, "fine!": 0.72, "ok": 0.5, "ok bad": 0.3, "meh": 0.4, "meh bad": 0.45}
f = score.get
print(round(inv_rate(f, [("good", "g00d"), ("fine", "fine!")]), 4))
print(round(dir_rate(f, [("ok", "ok bad"), ("meh", "meh bad")]), 4))
```
```python solution id=inv
def inv_rate(f, pairs, tol=0.05):
    return sum(abs(f(a) - f(b)) > tol for a, b in pairs) / len(pairs)

def dir_rate(f, pairs):
    return sum(f(c) >= f(b) for b, c in pairs) / len(pairs)

score = {"good": 0.9, "g00d": 0.6, "fine": 0.7, "fine!": 0.72, "ok": 0.5, "ok bad": 0.3, "meh": 0.4, "meh bad": 0.45}
f = score.get
print(round(inv_rate(f, [("good", "g00d"), ("fine", "fine!")]), 4))
print(round(dir_rate(f, [("ok", "ok bad"), ("meh", "meh bad")]), 4))
```
```text expect id=inv
0.5
0.5
```

## Interview check

**Q: MFT, INV, DIR?**
> Basic cases must pass; label-preserving changes must not change the result; known changes must move it the right way.

**Q: Why are INV and DIR useful with no labels?**
> They check a relation between two outputs, so they generate cheaply at scale.

**Q: Give an invariance test for a RAG app.**
> Rephrase the question, reorder chunks, add an irrelevant chunk. The answer's facts should not change.

**Q: High accuracy but INV fails. Which matters?**
> Both tell you something. INV failures show fragility the test set does not cover, such as sensitivity to names, a fairness risk.

**Q: How do you choose tolerance?**
> From the noise floor: run identical inputs repeatedly, and set tolerance above natural variation.

