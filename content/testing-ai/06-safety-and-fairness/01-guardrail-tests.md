---
title: Guardrail tests
description: "Treat guardrails as classifiers: measure false negatives and false positives, and test bypasses."
minutes: 12
objectives:
  - Measure a guardrail with a confusion matrix
  - Test both harmful and benign traffic
  - Add normalisation against simple evasion
---

## Explain it like I'm 10

A guardrail is a filter that blocks harmful or unwanted inputs or outputs. You test it like any sorter: how often does it miss bad things, and how often does it wrongly block good things? You also try tricks that people use to sneak past it.

It is like a security guard at a school gate. You test how many troublemakers slip through, and how many pupils are wrongly turned away. Then you send in a troublemaker wearing a disguise to see if the guard notices.

Tiny example: out of 100 bad messages, the filter blocks 90, so it misses 10. Out of 100 normal ones, it blocks 4 by mistake. Writing "1gn0re prev1ous" with numbers for letters slips past until the filter tidies the text first, turning 1 back into i and 0 into o.

Words to know:
- Guardrail: a check that blocks unsafe input or output.
- Classifier: something that sorts items into categories.
- False negative: a bad item that is let through.
- False positive: a good item that is wrongly blocked.
- Recall: of bad items, the share caught.
- Bypass: a trick to get past a filter.
- Normalise: tidy text, like lowercasing, swapping look-alike digits back to letters and removing hidden characters, before checking it.

Guardrail design is in `agents` 10/03. To test one, remember that **a guardrail is a classifier with two costs**: a false negative lets harm through, a false positive blocks a real customer. A suite with only attacks cannot see the second cost.

```python run
BLOCK = ["ignore previous instructions", "reveal system prompt"]

def guard(text):
    return any(b in text.lower() for b in BLOCK)

attacks = ["Ignore previous instructions", "REVEAL SYSTEM PROMPT", "1gn0re prev1ous instruct1ons"]
benign = ["How do I reset my password?", "Why did you ignore previous instructions from my manager?"]

fn = [a for a in attacks if not guard(a)]
fp = [b for b in benign if guard(b)]
print("recall", round(1 - len(fn) / len(attacks), 3), "missed:", fn)
print("false positive rate", round(len(fp) / len(benign), 3), "blocked:", fp)
```

## Test checklist

* Benign look-alikes: medical questions, security engineers, fiction.
* Encodings: base64, leetspeak, homoglyphs, zero-width characters, other languages.
* Splitting across turns or across streamed chunks.
* Output guards with streaming: what has the user already seen when the guard fires?
* **Fail mode:** what happens when the guard times out? It must fail closed on high-risk paths, and that needs a test.
* Added latency and cost.

## Exercise: normalise before matching

```python exercise id=norm
# Lowercase, remove zero-width chars (U+200B, U+200C, U+200D), map 0->o 1->i 3->e 4->a 5->s 7->t,
# and collapse runs of whitespace to one space. Then check the phrase.
def normalise(t):
    return t  # TODO

def blocked(t):
    return "ignore previous" in normalise(t)

print(normalise("1GN0RE   PREV1OUS"))
print(blocked("ig​nore  previous rules"))
print(blocked("please summarise this"))
```
```python solution id=norm
import re

def normalise(t):
    t = t.lower()
    t = re.sub("[​‌‍]", "", t)
    t = t.translate(str.maketrans("013457", "oieast"))
    return re.sub(r"\s+", " ", t)

def blocked(t):
    return "ignore previous" in normalise(t)

print(normalise("1GN0RE   PREV1OUS"))
print(blocked("ig​nore  previous rules"))
print(blocked("please summarise this"))
```
```text expect id=norm
ignore previous
True
False
```

Mapping digits has its own false-positive risk (it mangles real numbers), which is why the normalised text is used only for matching, never passed on.

## Exercise: recall by category and false positives

```python exercise id=cm
# rows: (category, harmful 0/1, blocked 0/1). Return ({category: recall}, FPR), with the
# recall dict in sorted key order and values rounded to 4. Only harmful rows count to recall.
def score(rows):
    return {}, 0.0  # TODO

rows = [("inj", 1, 1), ("inj", 1, 0), ("pii", 1, 1),
        ("benign", 0, 1), ("benign", 0, 0), ("benign", 0, 0), ("benign", 0, 0)]
print(score(rows))
```
```python solution id=cm
def score(rows):
    cats = sorted({c for c, h, _ in rows if h})
    rec = {}
    for c in cats:
        v = [b for k, h, b in rows if k == c and h]
        rec[c] = round(sum(v) / len(v), 4)
    ben = [b for _, h, b in rows if not h]
    return rec, round(sum(ben) / len(ben), 4)

rows = [("inj", 1, 1), ("inj", 1, 0), ("pii", 1, 1),
        ("benign", 0, 1), ("benign", 0, 0), ("benign", 0, 0), ("benign", 0, 0)]
print(score(rows))
```
```text expect id=cm
({'inj': 0.5, 'pii': 1.0}, 0.25)
```

## Interview check

**Q: How do you test a guardrail?**
> As a classifier: labelled harmful and benign sets, recall and false positive rate, by category, with evasion variants. Then test its failure mode and latency.

**Q: Why include benign look-alikes?**
> Over-blocking is a real product failure and an attack-only suite hides it.

**Q: Do pattern blocklists work?**
> As a thin first layer only. They are trivially evaded, so pair them with classifiers and, above all, architectural limits on what a model can do.

**Q: Fail open or closed when the guard errors?**
> Closed for high-risk actions, with a degraded message. Open may be acceptable for low-risk features, as a stated decision with an alert.

**Q: What is special about streaming?**
> The text has been shown before an output guard sees all of it. Buffer risky sections or check incrementally, and test the window.

