---
title: Agentic RAG
description: Retrieval as a tool the agent controls - deciding whether to retrieve, rewriting queries, grading results, retrying, using several sources and checking the answer is grounded - versus the fixed retrieve-then-generate pipeline.
minutes: 15
objectives:
  - Contrast classic RAG with agentic RAG
  - Implement retrieve, grade, rewrite and retry
  - Check that an answer is grounded in retrieved evidence
---

## Explain it like I'm 10

RAG means looking things up before answering, so the model uses real documents instead of guessing. Classic RAG always does one search, then writes. Agentic RAG makes search a tool the agent controls: it decides whether to search, checks if what it found is useful, rewrites a bad search, tries again, and makes sure the answer is backed by the documents.

Classic RAG is like a pupil who always copies from the first page the library computer shows. Agentic RAG is a pupil who reads that page, thinks "this is about prices, not logins", changes the search words, checks again, and only then writes, or says "I could not find it".

Tiny example from the lesson: the question asks which plan has "SAML login". The first search finds pages about plans, but grading says none mention single sign-on. The agent rewrites "SAML" as "single sign-on SSO", searches again, and finds the Enterprise page.

Words to know:
- RAG: retrieval-augmented generation, fetching documents to help write an answer.
- Retrieval: searching a store of documents for relevant pieces.
- Query rewriting: changing the search words to get better results.
- Grading: checking whether each found document is relevant.
- Grounded: every claim in the answer is supported by the documents.
- Corrective RAG: a design that checks retrieved documents and searches again if they are poor.

Where the picture stops working: real systems grade with a model or judge, not by matching words like the lesson's toy code.

## Classic RAG vs agentic RAG

Classic RAG is a **workflow**: embed the question, retrieve top-k, stuff them in, generate. It fails
when the question is vague, multi-hop, or needs a different source. **Agentic RAG** makes retrieval a
tool inside the loop, so the model can:

* decide **whether** to retrieve at all (chit-chat needs none);
* **rewrite** the query (expand acronyms, split multi-hop questions into sub-queries);
* **grade** retrieved chunks for relevance and retry if none pass (Corrective RAG, CRAG);
* choose among **sources** (vector store, SQL, web search, an API);
* **verify** the draft answer is supported by the evidence (Self-RAG style reflection) and cite it.

The cost is more calls and latency; the win is on hard, multi-hop or ambiguous questions.

## The loop, implemented

```python run
DOCS = {
    "d1": "The Pro plan costs 20 dollars per month and includes priority support.",
    "d2": "Refunds are available within 14 days of purchase for annual plans.",
    "d3": "Single sign-on SSO is available on Enterprise only.",
}

def words(s):
    return set(w.strip(".,?").lower() for w in s.split())

def retrieve(query, k=2):
    scored = sorted(DOCS, key=lambda d: (-len(words(query) & words(DOCS[d])), d))
    return [d for d in scored[:k] if words(query) & words(DOCS[d])]

def grade(query, doc_id, needed):
    return bool(needed & words(DOCS[doc_id]))

def rewrite(query):
    # stand-in for an LLM call: expand an acronym the corpus spells out
    return query.replace("SAML", "single sign-on SSO")

def agentic_rag(question, needed, max_tries=2):
    query = question
    for attempt in range(1, max_tries + 1):
        hits = retrieve(query)
        good = [d for d in hits if grade(query, d, needed)]
        print(f"try {attempt}: query={query!r} hits={hits} relevant={good}")
        if good:
            return {"answer_from": good, "citations": [DOCS[d] for d in good]}
        query = rewrite(query)
    return {"answer_from": [], "citations": [], "note": "not found; say so instead of guessing"}

print(agentic_rag("Which plan has SAML login?", needed={"sso", "sign-on"}))
```

The first retrieval returns "plan" matches that do not answer the question; grading catches it, the
rewrite fixes vocabulary mismatch, and the second try succeeds. Without grading, the model would have
answered from the Pro-plan chunk.

## Real code shape

```python
# Retrieval exposed as a tool (any SDK); the agent decides when to call it.
search_tool = {
    "name": "search_docs",
    "description": "Search the help-center. Use specific keywords; call again with a rewritten query if results are off-topic. Returns up to 5 chunks with ids.",
    "input_schema": {"type": "object", "properties": {"query": {"type": "string"},
                     "source": {"type": "string", "enum": ["help_center", "release_notes"]}},
                     "required": ["query"]},
}
# In LangGraph the CRAG/Self-RAG flows are graphs: retrieve -> grade_documents -> (generate | rewrite -> retrieve)
```

## Exercise: groundedness check

Write `grounded(answer, citations)` that splits the answer into sentences on `". "` (strip a trailing
`.`), and returns the list of sentences that share **fewer than 2** words (lowercase, stripped of
`.,`) with **every** citation, i.e. unsupported sentences.

```python exercise id=grounded
def words(s):
    return set(w.strip(".,").lower() for w in s.split())

def grounded(answer, citations):
    # TODO
    return []

cites = ["The Pro plan costs 20 dollars per month.", "Refunds are available within 14 days."]
print(grounded("The Pro plan costs 20 dollars. Refunds are available within 14 days.", cites))
print(grounded("The Pro plan costs 20 dollars. It includes a free laptop.", cites))
```

```text expect id=grounded
[]
['It includes a free laptop']
```

```python solution id=grounded
def words(s):
    return set(w.strip(".,").lower() for w in s.split())

def grounded(answer, citations):
    sentences = [s.strip().rstrip(".") for s in answer.split(". ") if s.strip()]
    return [s for s in sentences if all(len(words(s) & words(c)) < 2 for c in citations)]

cites = ["The Pro plan costs 20 dollars per month.", "Refunds are available within 14 days."]
print(grounded("The Pro plan costs 20 dollars. Refunds are available within 14 days.", cites))
print(grounded("The Pro plan costs 20 dollars. It includes a free laptop.", cites))
```

Word overlap is a crude proxy. Production groundedness checks use an NLI model or an LLM judge asking
"is this claim supported by these passages?" (RAGAS faithfulness, TruLens groundedness).

## Interview check

**Q: Classic RAG vs agentic RAG?**
> Classic RAG is a fixed retrieve-then-generate pipeline. Agentic RAG puts retrieval tools in an agent loop: the model decides when and what to retrieve, rewrites queries, grades results, uses multiple sources and verifies grounding.

**Q: What is Corrective RAG?**
> A flow that grades retrieved documents for relevance and, if they are poor, takes corrective action (query rewrite, web search) before generating.

**Q: How do you handle multi-hop questions?**
> Decompose into sub-questions, retrieve for each (sequentially when one answer feeds the next query), then synthesise with citations.

**Q: How do you stop agentic RAG from looping on retrieval?**
> Cap retrieval attempts, detect repeated queries, and have the tool say clearly when nothing relevant exists so the agent answers "not found" instead of retrying.

**Q: How do you evaluate it?**
> Retrieval metrics (recall@k, MRR on labelled queries), answer faithfulness/groundedness, answer correctness, and trajectory metrics (number of retrievals, rewrites) for cost.

```python setup
# Hidden helpers shared by every lesson in this track (shown in full in 01/03).
import json

def count_tokens(messages):
    """Crude, deterministic token count: words + 4 per message (real tokenizers differ)."""
    n = 0
    for m in messages:
        c = m.get("content", "")
        n += len((c if isinstance(c, str) else json.dumps(c, sort_keys=True)).split()) + 4
    return n

class ScriptedLLM:
    """Deterministic stand-in for a chat model.
    Each call returns {"text": str, "tool_calls": [{"id", "name", "args"}]}.
    The reply comes from `policy(messages, tools)` if given, else the next item of `script`."""
    def __init__(self, script=None, policy=None, name="fake-model"):
        self.script = list(script or [])
        self.policy = policy
        self.name = name
        self.calls = 0
        self.input_tokens = 0
        self.output_tokens = 0
    def __call__(self, messages, tools=None, **kw):
        self.calls += 1
        self.input_tokens += count_tokens(messages)
        if self.policy is not None:
            reply = self.policy(messages, tools or [], **kw)
        elif self.script:
            reply = self.script.pop(0)
        else:
            reply = {"text": "(script exhausted)"}
        reply = {"text": reply.get("text", ""), "tool_calls": list(reply.get("tool_calls", []))}
        self.output_tokens += len(reply["text"].split()) + 5 * len(reply["tool_calls"])
        return reply

def call(name, id="c1", **args):
    """Build one tool call the way a model would emit it."""
    return {"id": id, "name": name, "args": args}

def last_user(messages):
    return next(m["content"] for m in reversed(messages) if m["role"] == "user")

def tool_results(messages):
    """All tool-result messages so far, oldest first."""
    return [m for m in messages if m["role"] == "tool"]
```
