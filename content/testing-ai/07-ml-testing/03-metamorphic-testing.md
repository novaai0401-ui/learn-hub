---
title: Metamorphic testing
description: "When there is no oracle, test relations between runs. Definition, ML and LLM relations, and a runnable suite."
minutes: 13
objectives:
  - Define a metamorphic relation
  - Write relations for retrieval and for an LLM
  - Run a metamorphic suite and judge its strength
---

## Explain it like I'm 10

Sometimes you cannot know the right answer for a test, which is called the oracle problem. Metamorphic testing gets around this: instead of checking one answer, you check a relationship between two runs that must hold.

It is like testing a calculator when you do not know the answer to a big sum. You may not know what 3,847 plus 9,212 is, but you know it must equal 9,212 plus 3,847. If those two answers differ, something is broken.

Tiny example: a search tool returns 10 results for "red shoes". Searching "red shoes size 6" adds a filter, so it should return 10 or fewer, never more. For an AI summary, translating the text and back should not flip the main fact.

Words to know:
- Oracle: something that tells you the correct answer for a test.
- Oracle problem: having no easy way to know the right answer.
- Metamorphic relation: a rule about how outputs must relate when inputs change in a known way.
- Source and follow-up input: the original input and its changed version.
- Suite runner: code that runs many such checks and reports results.

## The oracle problem

If you cannot say what the right output is, you can often still say how outputs must **relate**. sin(x) is hard to check, yet sin(x) = sin(π - x) always. Chen, Cheung and Yiu introduced metamorphic testing in a 1998 technical report (HKUST-CS98-01) for this situation. A metamorphic relation (MR) maps a source input to a follow-up input and predicts the relation between the outputs.

| System | Transform | Relation |
|---|---|---|
| Search | Add a filter | Results are a subset |
| Summariser | Shuffle unrelated paragraphs | Facts retained |
| Classifier | Duplicate the training data | Decision barely moves |
| Translator | Round trip | Meaning preserved |
| Extraction | Add a date format variation | Same extracted fields |
| Agent | Rename an irrelevant file | Same plan |

```python run
import numpy as np

DOCS = {"d1": "refund policy thirty days", "d2": "shipping takes five days",
        "d3": "refund for damaged goods", "d4": "office opening hours"}

def search(q, k=2, docs=DOCS, filt=None):
    ws = set(q.split())
    pool = {i: t for i, t in docs.items() if filt is None or filt(i)}
    rank = sorted(pool, key=lambda i: (-len(ws & set(pool[i].split())), i))
    return rank[:k]

q = "refund days"
base = search(q)

# MR1: word order in the query must not matter
print("MR1", search("days refund") == base)
# MR2: adding a filter gives a subset of unfiltered results (with k = all)
allr = search(q, k=4)
print("MR2", set(search(q, k=4, filt=lambda i: i != "d1")) <= set(allr))
# MR3: adding an unrelated doc must not change the top results
more = dict(DOCS, d5="cat pictures gallery")
print("MR3", search(q, docs=more) == base)
# MR4: a doc repeating every query term must rank first
more2 = dict(DOCS, d6="refund days refund days")
print("MR4", search(q, docs=more2)[0] == "d6")
```

MR4 prints False: d6 ties d1 on word overlap, because this scorer ignores repeats, and the tie goes to the lower id. Is that a bug? Only if your spec wants term frequency to count, so the relation has to reflect your actual spec. MRs catch only what they state.

## For LLMs

Use a fake here; with a real model, run each MR many times and compare the failure rate, since the noise floor is not zero.

```python run
def fake_extract(text):
    import re
    m = re.search(r"\$(\d+)", text)
    return {"amount": int(m.group(1)) if m else None}

src = "Please refund $40 for order 7."
mrs = {
    "polite prefix": "Hello there. " + src,
    "irrelevant suffix": src + " The weather is nice.",
    "reformat": "Refund: $40.  Order: 7",
    "word form": "Please refund forty dollars for order 7.",
}
for n, t in mrs.items():
    print(n, fake_extract(t) == fake_extract(src))
```

The last relation fails, exposing a real gap in the regex with no labelled data at all. Relations also apply to judges: padding a correct answer must not change a pass.

## Exercise: metamorphic suite runner

```python exercise id=mr
# f is the system. relations: list of (name, transform, check), where check(src_out, follow_out)
# returns bool. Run over all inputs; return {name: failures}, in relation order.
def f(xs):
    return sorted(xs)[:2]                 # "two smallest", with no bug

def buggy(xs):
    return xs[:2]                         # forgot to sort

RELS = [
    ("permute", lambda x: list(reversed(x)), lambda a, b: a == b),
    ("add_large", lambda x: x + [10**6], lambda a, b: a == b),
    ("subset", lambda x: x, lambda a, b: set(b) <= set(a)),
]
INPUTS = [[3, 1, 2], [5, 4], [9, 8, 7, 6]]

def run_mrs(sys_fn, rels, inputs):
    return {}  # TODO

print(run_mrs(f, RELS, INPUTS))
print(run_mrs(buggy, RELS, INPUTS))
```
```python solution id=mr
def f(xs):
    return sorted(xs)[:2]                 # "two smallest", with no bug

def buggy(xs):
    return xs[:2]                         # forgot to sort

RELS = [
    ("permute", lambda x: list(reversed(x)), lambda a, b: a == b),
    ("add_large", lambda x: x + [10**6], lambda a, b: a == b),
    ("subset", lambda x: x, lambda a, b: set(b) <= set(a)),
]
INPUTS = [[3, 1, 2], [5, 4], [9, 8, 7, 6]]

def run_mrs(sys_fn, rels, inputs):
    out = {}
    for name, tr, chk in rels:
        out[name] = sum(not chk(sys_fn(x), sys_fn(tr(x))) for x in inputs)
    return out

print(run_mrs(f, RELS, INPUTS))
print(run_mrs(buggy, RELS, INPUTS))
```
```text expect id=mr
{'permute': 0, 'add_large': 0, 'subset': 0}
{'permute': 3, 'add_large': 0, 'subset': 0}
```

Only one of three relations catches the bug. Strength varies, and you can measure it with mutation (10/04).

## Interview check

**Q: What is metamorphic testing?**
> Testing a relation between outputs of related inputs, when you have no oracle for a single output.

**Q: Give metamorphic relations for a search engine.**
> Filtering yields a subset; adding an unrelated doc leaves top results alone; word order does not matter where the spec says so.

**Q: How does it differ from invariance tests?**
> Invariance is the special case where the relation is equality. MR covers subset, ordering, and numeric relations.

**Q: What makes a relation strong?**
> It is likely to break under real faults. Measure with mutation testing, and combine diverse relations.

**Q: How do you apply it to a stochastic LLM?**
> Run source and follow-up many times, compare distributions or fact sets, and flag when failures exceed the noise floor from identical pairs.

