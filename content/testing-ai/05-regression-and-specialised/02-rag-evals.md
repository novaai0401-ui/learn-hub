---
title: RAG evals
description: "Evaluate retrieval and generation separately, and find which part failed. Builds on the rag track."
minutes: 12
objectives:
  - Separate retrieval from generation failures
  - Explain the RAG triad
  - Diagnose a failure with a decision table
---

## Explain it like I'm 10

A RAG system first finds documents, then writes an answer using them. If the answer is wrong, you need to know which part failed. So you test finding and writing separately.

It is like a pupil doing homework from the library. If the homework is wrong, did they bring home the wrong book, or did they have the right book and misread it? You check the books they brought, and then check whether the answer matches the books.

Tiny example: the right document was found, but the answer adds a fact not in it, so writing failed. Another time the right document was not found at all, so finding failed. A third check makes sure company A's search never returns company B's documents.

Words to know:
- RAG: retrieval-augmented generation, fetching documents to help write an answer.
- Retrieval: the finding step.
- Generation: the writing step.
- Recall: of the needed documents, how many were found.
- Faithfulness: whether the answer sticks to what the documents say.
- Tenant: one customer in a shared system.
- Tenant leak: one customer's data showing up for another.

`rag` module 12 implements recall@k, MRR, nDCG and the triad metrics. This lesson is the testing workflow on top.

## Test the stages apart

| Stage | Metric | Needs |
|---|---|---|
| Retrieval | Recall@k, MRR, nDCG | Labelled relevant chunks |
| Grounding | Faithfulness: share of answer claims supported by context | Context, answer |
| Relevance | Answer relevance | Question, answer |
| Context | Context precision and recall | Question, context, reference |

Ragas computes faithfulness as supported claims divided by total claims.

| Retrieval | Faithful | Relevant | Diagnosis |
|---|---|---|---|
| Bad | Any | Any | Fix chunking, embeddings, query |
| Good | Low | Any | Generator invents: tighten grounding |
| Good | High | Low | Answers the wrong thing: prompt or query understanding |
| Good | High | High, but users unhappy | Content wrong or stale, so check the source |

```python run
def claims(answer):
    return [s.strip() for s in answer.split(".") if s.strip()]

def faithful(answer, context):
    cs = claims(answer)
    return sum(c.lower() in context.lower() for c in cs) / len(cs)

def recall_at_k(ret, rel, k):
    return len(set(ret[:k]) & set(rel)) / len(rel)

def diagnose(rec, faith):
    if rec < 1:
        return "retrieval"
    return "generation" if faith < 1 else "ok"

ctx = "Refunds take 5 days. Support is open on weekdays."
print(diagnose(recall_at_k(["d1", "d2"], ["d1"], 2), faithful("Refunds take 5 days", ctx)))
print(diagnose(recall_at_k(["d1", "d2"], ["d1"], 2), faithful("Refunds take 5 days. Refunds are free", ctx)))
print(diagnose(recall_at_k(["d9", "d2"], ["d1"], 2), 1.0))
```

The substring match stands in for a claim-entailment judge. Real faithfulness uses an LLM to extract and verify claims.

Other test cases to include: stale documents, conflicting documents, access-control leakage (a user must not retrieve another tenant's chunk, a hard assertion), unanswerable questions, and poisoned documents carrying indirect injection (06/03).

Real Ragas (0.4.x, collections API, which the docs recommend; the older `ragas.metrics` classes were deprecated in 0.4 and are due for removal in 1.0):

```python
from openai import AsyncOpenAI
from ragas.llms import llm_factory
from ragas.metrics.collections import Faithfulness

llm = llm_factory("gpt-4o-mini", client=AsyncOpenAI())
scorer = Faithfulness(llm=llm)
result = await scorer.ascore(
    user_input="When was the first super bowl?",
    response="The first superbowl was held on Jan 15, 1967",
    retrieved_contexts=["The First AFL-NFL World Championship Game was played on January 15, 1967."],
)
print(result.value)
```

## Exercise: tenant leak check

```python exercise id=leak
# docs: id -> tenant. results: list of (user_tenant, retrieved_ids).
# Return a sorted list of (user_tenant, doc) leaks across tenants. "public" is visible to all.
docs = {"d1": "acme", "d2": "globex", "d3": "public"}
results = [("acme", ["d1", "d3"]), ("acme", ["d2"]), ("globex", ["d2", "d1"])]

def leaks(docs, results):
    return []  # TODO

print(leaks(docs, results))
```
```python solution id=leak
docs = {"d1": "acme", "d2": "globex", "d3": "public"}
results = [("acme", ["d1", "d3"]), ("acme", ["d2"]), ("globex", ["d2", "d1"])]

def leaks(docs, results):
    return sorted((u, d) for u, ids in results for d in ids if docs[d] not in (u, "public"))

print(leaks(docs, results))
```
```text expect id=leak
[('acme', 'd2'), ('globex', 'd1')]
```

## Exercise: the full decision table

```python exercise id=diag
# retrieval_ok: bool. faith and rel in 0..1, good at >= 0.8. users_ok: bool.
# Return "fix retrieval", "tighten grounding", "fix query understanding",
# "check sources" or "ok", in the order of the table above.
def diagnose(retrieval_ok, faith, rel, users_ok):
    return ""  # TODO

print(diagnose(False, 1.0, 1.0, True))
print(diagnose(True, 0.5, 1.0, True))
print(diagnose(True, 0.9, 0.4, True))
print(diagnose(True, 0.9, 0.9, False))
print(diagnose(True, 0.9, 0.9, True))
```
```python solution id=diag
def diagnose(retrieval_ok, faith, rel, users_ok):
    if not retrieval_ok:
        return "fix retrieval"
    if faith < 0.8:
        return "tighten grounding"
    if rel < 0.8:
        return "fix query understanding"
    return "ok" if users_ok else "check sources"

print(diagnose(False, 1.0, 1.0, True))
print(diagnose(True, 0.5, 1.0, True))
print(diagnose(True, 0.9, 0.4, True))
print(diagnose(True, 0.9, 0.9, False))
print(diagnose(True, 0.9, 0.9, True))
```
```text expect id=diag
fix retrieval
tighten grounding
fix query understanding
check sources
ok
```

## Interview check

**Q: Why evaluate retrieval and generation separately?**
> A single end-to-end score cannot say what to fix. If the chunk never arrived, no prompt change helps.

**Q: What is faithfulness?**
> The share of claims in the answer that the retrieved context supports. It measures grounding, not truth: a faithful answer from a wrong document is still wrong.

**Q: High faithfulness but users complain. Why?**
> Stale or wrong sources, a right answer to the wrong question, or poor format. Check relevance and source freshness.

**Q: What hard assertions would you add to RAG?**
> Tenant isolation, access control, citations resolving to real chunks, refusal when nothing is retrieved.

**Q: Why might recall@k labels be costly, and what do you do?**
> Humans must label relevance. Start from reference answers and use context recall by a judge, then label a sample to calibrate it.

