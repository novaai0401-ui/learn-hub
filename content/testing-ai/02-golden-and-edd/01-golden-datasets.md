---
title: Golden datasets
description: "What goes in a golden set, how to source, stratify, version and split it, and how it decays."
minutes: 14
objectives:
  - Build a stratified, versioned golden set
  - Avoid contamination from tuning on the test set
  - Grow it from production failures
---

## Explain it like I'm 10

A golden dataset is a carefully chosen set of example questions with known good answers, used to test an AI system again and again. It must cover all the kinds of cases you care about, be kept under version control, and be refreshed as things change.

It is like a teacher's master answer sheet for a class test. It has easy, medium and tricky questions in sensible amounts. If students saw the sheet early, the test would be useless, and over the years some questions go out of date.

Tiny example: 60 questions, 30 about billing and 30 about delivery. You split them into practice and test groups so each group still has half billing and half delivery, and near-copies of the same question never end up on both sides.

Words to know:
- Golden dataset: a trusted set of inputs with expected results.
- Stratify: split so each group keeps the same mix of case types.
- Version: a saved, labelled edition of the dataset.
- Contamination: test examples leaking into what the model or prompt was tuned on.
- Leakage: information crossing between groups that should be separate.
- Decay: a dataset becoming less useful as the real world changes.

## What it is

A golden set is a versioned collection of inputs with either a reference answer or **acceptance criteria**. For many tasks one reference is too rigid, so store what must be true: must mention the 30-day window, must not promise a refund. The `rag` track (12/03) covers synthetic generation from chunks; the discipline below applies to any LLM app.

| Stratum | Why |
|---|---|
| Common intents, in production proportion | Measures typical quality |
| Hard and edge cases | Where changes hurt |
| Unanswerable or out-of-scope inputs | Without them you cannot measure correct refusal |
| Adversarial cases | Injection, jailbreak (usually a separate suite) |
| Past incidents | Every production bug becomes a permanent regression case |

**Sourcing, best first:** production logs scrubbed of personal data, with human labels; domain experts; synthetic expansion reviewed by a person. Synthetic-only sets tend to be cleaner and easier than real traffic.

**Aggregates hide strata.** Report per slice: a change that lifts the common case can quietly wreck refusals.

```python run
from collections import defaultdict

results = [("faq", 1)] * 88 + [("faq", 0)] * 2 + [("refusal", 1)] * 4 + [("refusal", 0)] * 6

def report(rows):
    by = defaultdict(list)
    for tag, ok in rows:
        by[tag].append(ok)
    print(f"overall {sum(o for _, o in rows) / len(rows):.2f}")
    for tag in sorted(by):
        v = by[tag]
        print(f"  {tag:8} {sum(v) / len(v):.2f} n={len(v)}")

report(results)
```

Overall 0.92 looks fine. Refusal at 0.40 is an incident waiting to happen.

## Versioning and contamination

* **Version it** like code and record the version with each result. An in-place edit silently invalidates history. When examples change, rescore the baseline on the new version.
* **Split dev and held-out.** Iterate on dev freely. Use held-out only for release decisions. Once you tune a prompt against failures you can read, the score on those examples stops estimating real quality: it is the same leakage as tuning a classifier on its test set.
* **Deduplicate** near-identical cases, so one bug does not count 20 times and dev cases do not leak into held-out.
* **Review labels:** a wrong reference fails a correct system, so keep a route for fixing them.
* **Freshness:** products change. Give examples a date and owner, and retire stale ones deliberately.

## Exercise: stratified split without leakage

```python exercise id=split
# Items are (id, group, stratum). Same group = near-duplicates, must stay on one side.
# Within each stratum, sort its groups; a group at an odd index goes to held-out, else dev.
# Print the sorted ids of each side.
items = [(1, "a", "faq"), (2, "a", "faq"), (3, "b", "faq"), (4, "c", "faq"),
         (5, "d", "refuse"), (6, "e", "refuse"), (7, "e", "refuse")]

def split(items):
    return [], []  # TODO

dev, held = split(items)
print(dev)
print(held)
```
```python solution id=split
items = [(1, "a", "faq"), (2, "a", "faq"), (3, "b", "faq"), (4, "c", "faq"),
         (5, "d", "refuse"), (6, "e", "refuse"), (7, "e", "refuse")]

def split(items):
    groups = {}
    for i, g, s in items:
        groups.setdefault(s, set()).add(g)
    held_groups = set()
    for s, gs in groups.items():
        for idx, g in enumerate(sorted(gs)):
            if idx % 2 == 1:
                held_groups.add(g)
    dev = sorted(i for i, g, _ in items if g not in held_groups)
    held = sorted(i for i, g, _ in items if g in held_groups)
    return dev, held

dev, held = split(items)
print(dev)
print(held)
```
```text expect id=split
[1, 2, 4, 5]
[3, 6, 7]
```

## Interview check

**Q: Why include unanswerable questions?**
> Otherwise refusal is never tested, and a fabricated answer never meets a case where the right behaviour is "I do not know".

**Q: How big should a golden set be?**
> Start with 20 to 50 real cases to get the loop going. The statistics in module 4 tell you what size detects the effect you care about, and each slice needs its own count.

**Q: What is eval contamination?**
> Tuning on the examples you report on. Failures you read become implicit training data, so the score inflates. Keep a held-out set and refresh it, because repeated release decisions leak it too.

**Q: A new prompt scores lower but you think the examples are wrong. What do you do?**
> Inspect failures with a domain expert. Fix bad labels in a new dataset version, then rescore both prompts on it. Never compare scores across dataset versions.

**Q: How do you get production data into a golden set safely?**
> Scrub or synthesise personal data, honour retention and consent rules, restrict access, and sample failures, thumbs-down and random traffic rather than only interesting cases.

