---
title: Quality over quantity, and deduplication
description: Why a thousand clean examples beat a hundred thousand noisy ones, heuristic quality filters, exact deduplication with hashing and near-duplicate detection with MinHash.
minutes: 16
objectives:
  - Apply heuristic quality filters to SFT data
  - Remove exact duplicates with normalised hashes
  - Implement MinHash to estimate Jaccard similarity and find near-duplicates
---

## Explain it like I'm 10

A model copies whatever its examples do, mistakes included. So a small pile of clean, varied, correct examples usually beats a mountain of messy ones. Part of cleaning is removing duplicates, both exact copies and near-copies that say almost the same thing.

Think of a cooking class. If half the recipe cards have typos and ten cards are the same pancake recipe, students learn the typos and make a lot of pancakes. Better to have a hundred good, different cards.

Tiny example: "Reset password for user 123" and "Reset password for user 456" are not identical, so a simple copy check keeps both. A near-duplicate check compares their overlapping word groups, sees they share most of them, and keeps only one.

Words to know:
- **Quality filter**: a rule that drops bad examples (too short, broken, boilerplate).
- **Deduplication**: removing repeated examples.
- **Normalise**: tidy text (lowercase, single spaces) before comparing.
- **Shingle / n-gram**: a run of n words in a row, used as a building block for comparing texts.
- **Jaccard similarity**: shared pieces divided by all distinct pieces of two texts; 1 means identical.
- **MinHash**: a short fingerprint of a text that lets you estimate Jaccard similarity cheaply.
- **LSH**: a bucketing trick so only likely look-alikes get compared.

## Quality over quantity

The model imitates the data. Every typo, wrong answer, refusal on a harmless request or inconsistent format in
the SFT set becomes behaviour. LIMA (1,000 curated examples) and the "AlpaGasus" filtering result (an Alpaca
subset of about 9k examples chosen by a strong model beat the full 52k) both point the same way: clean,
diverse, correct examples matter more than volume. What "quality" means in practice:

* **Correct**: answers are right; code runs; JSON parses.
* **Consistent**: same format and style for the same kind of request.
* **Diverse**: covers the task's real input distribution (lengths, topics, edge cases, adversarial inputs).
* **Representative**: drawn from (or shaped like) production traffic, not just what was easy to write.

Heuristic filters catch the cheap problems: too short, too long, mostly non-text, repeated lines, boilerplate
("As an AI language model"), mismatched language. Model-based filters (a reward model or LLM judge scoring each
example) catch the rest.

```python run
import re

def quality_flags(response):
    flags = []
    words = response.split()
    if len(words) < 3:
        flags.append("too_short")
    if len(words) > 400:
        flags.append("too_long")
    if re.search(r"as an ai (language )?model", response, re.I):
        flags.append("boilerplate")
    lines = [l for l in response.splitlines() if l.strip()]
    if lines and len(set(lines)) / len(lines) < 0.5:
        flags.append("repetitive")
    alpha = sum(c.isalpha() for c in response) / max(1, len(response))
    if alpha < 0.5:
        flags.append("low_alpha")
    return flags

samples = ["Paris is the capital of France.",
           "Yes.",
           "As an AI language model, I cannot have opinions, but here is a summary.",
           "ok\nok\nok\nok",
           "$$$ 1234 5678 9999 #### ////"]
for s in samples:
    print(quality_flags(s) or ["ok"], "|", s[:40].replace("\n", " "))
```

## Exact deduplication

Normalise (lowercase, collapse whitespace, strip punctuation) and hash; keep the first row per hash.

```python run
import hashlib, re

def norm(s):
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", "", s.lower())).strip()

rows = ["How do I reset my password?", "how do i reset my  password", "How do I reset my password!!",
        "How can I change my email?", "how can i change my email"]
seen, kept = set(), []
for r in rows:
    h = hashlib.sha256(norm(r).encode()).hexdigest()
    if h not in seen:
        seen.add(h); kept.append(r)
print(kept)
```

## Near-duplicates with MinHash

Paraphrases and templated rows ("Reset password for user 123", "... user 456") survive exact dedup. The
standard measure is **Jaccard similarity** of the sets of shingles (word n-grams): `|A ∩ B| / |A ∪ B|`.
Comparing all pairs is O(n²) set operations, too slow for millions of rows, so we compress each set into a
**MinHash signature**: for k different hash functions, store the minimum hash value over the set's shingles.
The key fact: for a random hash function, `P(min h(A) == min h(B)) = Jaccard(A, B)`, so the fraction of matching
signature slots estimates the Jaccard similarity. **LSH banding** then buckets signatures so only likely pairs
are compared (that is what tools such as `datasketch` and the dedup stages of pretraining pipelines do).

```python run
import zlib

def shingles(text, n=3):
    w = text.lower().split()
    return {" ".join(w[i:i + n]) for i in range(len(w) - n + 1)}

def jaccard(a, b):
    return len(a & b) / len(a | b)

def minhash(sh, k=128):
    # k hash functions: crc32 of the shingle salted with the function index (deterministic)
    return [min(zlib.crc32(f"{i}:{s}".encode()) for s in sh) for i in range(k)]

def est(sig_a, sig_b):
    return sum(x == y for x, y in zip(sig_a, sig_b)) / len(sig_a)

a = "to reset your password open settings then security then click reset password and follow the email link"
b = "to reset your password open settings then security then press reset password and follow the link in the email"
c = "our office is closed on public holidays and reopens the next business day at nine"
A, B, C = shingles(a), shingles(b), shingles(c)
print("true  J(a,b)", round(jaccard(A, B), 3), " J(a,c)", round(jaccard(A, C), 3))
print("minhash J(a,b)", round(est(minhash(A), minhash(B)), 3), " J(a,c)", round(est(minhash(A), minhash(C)), 3))
```

## Exercise: near-duplicate filter

Keep a row only if its true 3-gram Jaccard similarity with every previously kept row is below `0.5`.
Print the indices kept.

```python exercise id=neardup
def shingles(text, n=3):
    w = text.lower().split()
    return {" ".join(w[i:i + n]) for i in range(len(w) - n + 1)}

rows = ["please reset the password for user alice in the admin console",
        "please reset the password for user bob in the admin console",
        "what is the refund policy for annual plans",
        "what is the refund policy for annual plans in europe",
        "how do i export my data to csv"]
kept = []
# TODO: append indices of rows to keep
print(kept)
```

```text expect id=neardup
[0, 2, 4]
```

```python solution id=neardup
def shingles(text, n=3):
    w = text.lower().split()
    return {" ".join(w[i:i + n]) for i in range(len(w) - n + 1)}

rows = ["please reset the password for user alice in the admin console",
        "please reset the password for user bob in the admin console",
        "what is the refund policy for annual plans",
        "what is the refund policy for annual plans in europe",
        "how do i export my data to csv"]
kept = []
for i, r in enumerate(rows):
    s = shingles(r)
    if all(len(s & shingles(rows[j])) / len(s | shingles(rows[j])) < 0.5 for j in kept):
        kept.append(i)
print(kept)
```

## Interview check

**Q: You have 200k noisy scraped Q&A pairs and budget to review 5k. What do you do?**
> Dedup (exact then near-dup), apply heuristic filters, score the rest with a reward model or LLM judge, stratify by topic and difficulty, then human-review a sample to calibrate the scorer. Train on the top few thousand to tens of thousands, and compare against a run on the full noisy set with the same eval.

**Q: Why does duplicate data hurt fine-tuning?**
> Duplicates are effectively up-weighted examples, so the model over-fits and memorises them, wastes compute, and if they straddle train/test they inflate eval scores.

**Q: Explain MinHash in one minute.**
> Represent each document as a set of shingles. For k random hash functions, keep the minimum hash over the set. The probability that two sets share the same minimum equals their Jaccard similarity, so the fraction of equal slots in two k-length signatures estimates Jaccard. LSH banding groups signatures so only candidate pairs are compared, making near-dup detection roughly linear.

**Q: What does diversity mean for an SFT set and how do you measure it?**
> Coverage of the real input space: intents, topics, lengths, languages, difficulty, edge cases. Measure with intent/topic labels, embedding clustering and per-cluster counts, and compare to production traffic distribution.

**Q: Is more data always better?**
> No. Beyond a point, low-quality or redundant data degrades the model, and narrow data increases forgetting. A curated subset frequently beats the full set; quantify with an ablation.
