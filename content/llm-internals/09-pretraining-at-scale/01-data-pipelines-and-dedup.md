---
title: Data pipelines, filtering and deduplication
description: How web-scale pretraining data is built (crawl, extract, filter, dedup, mix), with exact and MinHash near-duplicate detection implemented.
minutes: 16
objectives:
  - Describe the stages of a pretraining data pipeline
  - Implement exact dedup by hashing and near-dup detection with MinHash
  - Explain why dedup and quality filtering improve models
---

## Explain it like I'm 10

Big models learn from a huge pile of text gathered from the web, books and code. Raw web pages are messy: menus, adverts, spam, copies of copies. So the text is cleaned before training: pull out the real words, sort by language, throw out junk, remove private details, remove copies, and decide how much of each kind (web, code, maths) to mix in.

Think of washing vegetables before cooking. You cut off bad bits, remove stones, and do not want the same carrot in the pot fifty times.

Copies matter because they waste effort, make the model parrot those passages word for word, and can sneak test questions into the training pile.

Finding exact copies is easy: give every document a fingerprint and keep only the first of each. Finding near-copies is harder. MinHash gives each document a short summary so similar documents get similar summaries, and only those pairs are compared closely.

Tiny example: "The cat sat." and "the  cat sat" become the same text after lowering the case and tidying spaces, so they share a fingerprint and one is dropped.

Words to know:
- **Deduplication**: removing repeated documents.
- **Hash**: a short fingerprint computed from a piece of text.
- **Shingles**: overlapping little runs of words taken from a document.
- **Jaccard similarity**: shared shingles divided by all shingles of both documents.
- **MinHash / LSH**: quick ways to spot likely near-copies without comparing every pair.
- **Decontamination**: removing text that overlaps with test questions.

## From crawl to tokens

A modern pretraining corpus (FineWeb 15T tokens, RedPajama, Dolma, the Llama 3 15T-token set) is built in stages:

1. **Crawl**: Common Crawl snapshots (WARC files), plus code (GitHub, The Stack), books, papers, Wikipedia,
   math, multilingual sources.
2. **Extract** text from HTML (trafilatura, resiliparse); drop boilerplate, menus, cookie banners.
3. **Language ID** (fastText classifiers) and per-language routing.
4. **Heuristic filters**: length, symbol-to-word ratio, repeated lines, "lorem ipsum", bad-word lists
   (Gopher and C4 rules).
5. **Model-based quality filters**: a classifier trained to tell "reference-like" text (Wikipedia-cited pages,
   or text an LLM rated educational, as in FineWeb-Edu) from random web text.
6. **Deduplication**: exact (URL, document hash, repeated lines/paragraphs) and fuzzy (MinHash LSH).
7. **PII scrubbing and safety filtering**: emails, phone numbers, IPs; toxicity and CSAM filters.
8. **Decontamination**: remove documents that overlap benchmark test sets (n-gram matching).
9. **Mixing**: choose proportions per source (web, code, math, books), often tuned with small proxy models,
   and "annealing" on high-quality data at the end of training.
10. **Tokenize and shard** into binary files for streaming.

## Why dedup matters

Duplicates waste compute, skew the distribution toward boilerplate, increase verbatim memorisation (privacy and
copyright risk), and leak test data into training. Lee et al. (2022) found dedup lets models reach the same
perplexity in fewer steps and cuts memorised output roughly tenfold.

## MinHash for near-duplicates

Represent each document by its set of word shingles (n-grams). Jaccard similarity `|A & B| / |A | B|` measures
overlap, but comparing all pairs is O(N^2). **MinHash**: for each of k random hash functions, keep the minimum hash
over the document's shingles. The probability two documents share a min-hash equals their Jaccard similarity, so
the fraction of matching signature entries estimates it. **LSH banding** then groups signatures into b bands of r
rows; documents colliding in any band become candidate pairs, avoiding all-pairs comparison.

```python run
import numpy as np, zlib
def shingles(text, n=3):
    w = text.lower().split(); return {" ".join(w[i:i + n]) for i in range(len(w) - n + 1)}
def jaccard(a, b): return len(a & b) / len(a | b)
P = (1 << 61) - 1
rng = np.random.default_rng(0)
A = rng.integers(1, P, 128, dtype=np.int64); B = rng.integers(0, P, 128, dtype=np.int64)
def minhash(sh):
    hs = np.array([zlib.crc32(s.encode()) for s in sh], dtype=np.int64)       # deterministic base hash
    # (a*x + b) mod P computed with Python ints to avoid int64 overflow
    return np.array([min((int(a) * int(h) + int(b)) % P for h in hs) for a, b in zip(A, B)])
docs = {
    "a": "the quick brown fox jumps over the lazy dog near the river bank today",
    "b": "the quick brown fox jumps over the lazy dog near the river bank tonight",
    "c": "large language models are trained on trillions of tokens of web text",
}
S = {k: shingles(v) for k, v in docs.items()}; M = {k: minhash(v) for k, v in S.items()}
for x, y in [("a", "b"), ("a", "c")]:
    print(x, y, "jaccard", round(jaccard(S[x], S[y]), 3), "| minhash estimate", round(float((M[x] == M[y]).mean()), 3))
```

## Exercise: exact dedup by normalised hash

Normalise each document (lowercase, collapse whitespace, strip punctuation `.,!?`), hash it with
`hashlib.sha1`, and keep the first occurrence. Print the kept indices and the dedup ratio (2 dp).

```python exercise id=exact
import hashlib, re
docs = ["Hello world!", "hello   world", "Another doc.", "ANOTHER doc", "unique text", "Hello, world"]
# TODO
kept = []
print(kept, round(1 - len(kept) / len(docs), 2))
```

```text expect id=exact
[0, 2, 4] 0.5
```

```python solution id=exact
import hashlib, re
docs = ["Hello world!", "hello   world", "Another doc.", "ANOTHER doc", "unique text", "Hello, world"]
seen, kept = set(), []
for i, d in enumerate(docs):
    norm = re.sub(r"\s+", " ", re.sub(r"[.,!?]", "", d.lower())).strip()
    h = hashlib.sha1(norm.encode()).hexdigest()
    if h not in seen:
        seen.add(h); kept.append(i)
print(kept, round(1 - len(kept) / len(docs), 2))
```

## Exercise: LSH candidate probability

With b bands of r rows, two documents with Jaccard s become candidates with probability `1 - (1 - s^r)^b`. For
b = 20, r = 5 print the probability (3 dp) for s = 0.3, 0.5, 0.8, 0.9.

```python exercise id=lsh
b, r = 20, 5
for s in (0.3, 0.5, 0.8, 0.9):
    prob = 0.0  # TODO
    print(s, round(prob, 3))
```

```text expect id=lsh
0.3 0.047
0.5 0.47
0.8 1.0
0.9 1.0
```

```python solution id=lsh
b, r = 20, 5
for s in (0.3, 0.5, 0.8, 0.9):
    prob = 1 - (1 - s ** r) ** b
    print(s, round(prob, 3))
```

The S-curve: pairs below ~0.5 similarity are rarely compared, pairs above 0.8 almost always are. Choose b and r to
put the threshold where you want it (b x r = signature length).

## Interview check

**Q: Walk through a pretraining data pipeline.**
> Crawl (Common Crawl and curated sources), extract text from HTML, language ID, heuristic and model-based quality filtering, exact and fuzzy dedup, PII and safety filtering, benchmark decontamination, mixture weighting across domains, tokenize and shard.

**Q: How does MinHash estimate Jaccard similarity?**
> For a random hash function, the probability that two sets have the same minimum hash equals their Jaccard similarity. With k hash functions, the fraction of equal minimums is an unbiased estimate; LSH banding finds candidate pairs without comparing all pairs.

**Q: Why deduplicate pretraining data?**
> Duplicates waste compute, overweight boilerplate, increase verbatim memorisation (privacy, copyright), and contaminate evaluation; deduplicated data trains better models per token.

**Q: What is benchmark contamination and how do you prevent it?**
> Test examples appearing in training data, inflating scores. Remove training documents with long n-gram overlaps (e.g. 13-grams) with benchmark sets, report contamination analyses, and prefer held-out or freshly written evals.

**Q: How do you choose the data mixture?**
> Start from heuristics (upweight code, math, high-quality text), then run small proxy models on candidate mixtures and pick by downstream evals (DoReMi, RegMix-style methods), and anneal on the highest-quality data at the end of training.
