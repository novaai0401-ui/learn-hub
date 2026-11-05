---
title: Long-term memory - episodic, semantic, procedural and vector memory
description: Memory that outlives one context window. The three kinds (from cognitive science, as used by LangGraph and agent-memory papers), write and read paths, a numpy vector memory with cosine search, and memory hygiene.
minutes: 16
objectives:
  - Classify memories as episodic, semantic or procedural
  - Implement a vector memory with cosine similarity in numpy
  - Design write policies, scoping and forgetting
---

## Explain it like I'm 10

Short-term memory disappears when a conversation ends. Long-term memory is stored outside the model, so an agent can remember facts, past events and ways of doing things next time.

Think of three notebooks. One holds facts ("Riya is allergic to nuts"). One is a diary of what happened ("last Tuesday the delivery was late"). One holds recipes for how to do jobs. When a new question comes in, you look up the most relevant pages and read only those.

Tiny example: the agent saved 3 notes. A user asks about "nut-free snacks". The search compares meanings and returns the allergy note first, because it is closest in meaning.

Words to know:
- Semantic memory: stored facts.
- Episodic memory: stored past events or experiences.
- Procedural memory: stored know-how, like rules or instructions.
- Embedding: a list of numbers that captures what a piece of text means.
- Vector memory: a store of embeddings searched by closeness of meaning.
- Cosine similarity: a score of how alike two embeddings are.
- Namespace: a label that keeps one user's memories apart from another's.
- Write path and read path: how memories are saved, and how they are looked up.

## Three kinds of long-term memory

| Kind | Stores | Example | Typical store |
|---|---|---|---|
| **Semantic** | facts about the user/world | "user prefers metric units", "account tier = pro" | key-value profile, DB rows, vector store |
| **Episodic** | past experiences / trajectories | "last week's refund for order A17 needed manager approval" | logs of past runs, few-shot examples retrieved by similarity |
| **Procedural** | how to do things | the system prompt, learned rules ("always check stock before promising dates") | prompt text the agent can update, skills files |

Short-term memory is the context window (previous lesson); long-term memory lives outside it and is
**retrieved into it** when relevant. LangGraph calls the long-term store a `Store` (namespaced
key-value with optional vector search) distinct from per-thread checkpoints; LangMem, Mem0, Letta
(MemGPT) and Zep are dedicated memory layers. The Claude API's memory tool lets the model read and write
files in a memory directory you host.

## Write path and read path

* **Write**: when? "Hot path" (the agent calls a `save_memory` tool during the conversation) or
  "background" (a separate job extracts memories from finished transcripts). What? Distilled facts, not
  raw chat. **Scope** by user/tenant (namespace) so memories never leak across customers.
* **Read**: retrieve by similarity to the current query, by key (profile), or by recency; inject a
  bounded number into the prompt.
* **Update / forget**: new facts contradict old ones ("moved to Berlin"); keep timestamps, prefer newer,
  delete on request (GDPR), expire stale items.

## A vector memory in numpy

Real systems embed text with an embedding model (dimension 384 to 3072). Here a tiny deterministic
"embedding" (normalised word counts over a fixed vocabulary) keeps output stable; the retrieval math is
identical.

```python run
import numpy as np

VOCAB = ["refund", "order", "shipping", "metric", "units", "berlin", "approval", "manager", "prefers", "address"]

def embed(text):
    words = [w.strip(".,").lower() for w in text.split()]
    v = np.array([words.count(t) for t in VOCAB], dtype=float)
    n = np.linalg.norm(v)
    return v / n if n else v

class VectorMemory:
    def __init__(self):
        self.texts, self.vecs, self.meta = [], [], []
    def add(self, text, **meta):
        self.texts.append(text); self.vecs.append(embed(text)); self.meta.append(meta)
    def search(self, query, k=2, **filters):
        q = embed(query)
        sims = np.array(self.vecs) @ q                 # cosine, because vectors are unit length
        order = sorted(range(len(self.texts)), key=lambda i: (-sims[i], i))
        hits = [i for i in order if all(self.meta[i].get(f) == v for f, v in filters.items())]
        return [(self.texts[i], round(float(sims[i]), 4)) for i in hits[:k]]

mem = VectorMemory()
mem.add("User prefers metric units.", user="u1", kind="semantic")
mem.add("Refund for order A17 needed manager approval.", user="u1", kind="episodic")
mem.add("Shipping address is in Berlin.", user="u1", kind="semantic")
mem.add("Refund order B2 approved instantly.", user="u2", kind="episodic")

print(mem.search("can I get a refund for my order?", user="u1"))
print(mem.search("can I get a refund for my order?"))            # no filter: leaks u2's memory
```

The second search shows why **namespacing/filters** are a security requirement, not a nicety.

## Exercise: recency-weighted retrieval

Write `score(sim, age_days, half_life)` = `sim * 0.5 ** (age_days / half_life)` and `top(memories, k)`
returning the texts of the `k` highest-scoring memories (ties by original order). Each memory is
`(text, sim, age_days)`. Use `half_life=30`.

```python exercise id=recency
def score(sim, age_days, half_life=30):
    return 0.0  # TODO

def top(memories, k):
    # TODO
    return []

memories = [("lives in Paris", 0.90, 120), ("moved to Berlin", 0.85, 2), ("likes tea", 0.20, 1)]
for t, s, a in memories:
    print(t, round(score(s, a), 4))
print(top(memories, 2))
```

```text expect id=recency
lives in Paris 0.0563
moved to Berlin 0.8116
likes tea 0.1954
['moved to Berlin', 'likes tea']
```

```python solution id=recency
def score(sim, age_days, half_life=30):
    return sim * 0.5 ** (age_days / half_life)

def top(memories, k):
    ranked = sorted(range(len(memories)), key=lambda i: (-score(memories[i][1], memories[i][2]), i))
    return [memories[i][0] for i in ranked[:k]]

memories = [("lives in Paris", 0.90, 120), ("moved to Berlin", 0.85, 2), ("likes tea", 0.20, 1)]
for t, s, a in memories:
    print(t, round(score(s, a), 4))
print(top(memories, 2))
```

By hand: `0.9 * 0.5**4 = 0.05625`; `0.85 * 0.5**(2/30) = 0.85 * 0.9548 = 0.8116`; `0.2 * 0.5**(1/30) = 0.2 * 0.9772 = 0.1954`.
Recency decay turns a stale but similar fact ("lives in Paris") into a weak one, so the newer contradicting fact wins.

## Interview check

**Q: Episodic vs semantic vs procedural memory in an agent?**
> Semantic: facts (user preferences, entities). Episodic: records of past interactions or trajectories, often retrieved as examples. Procedural: how-to knowledge, usually prompt instructions or learned rules the agent can update.

**Q: How do you decide what to write to long-term memory?**
> Store distilled, durable, user-scoped facts and outcomes, not raw transcripts. Use an extraction step (hot-path tool or background job), dedupe and reconcile with existing memories, and record source and timestamp.

**Q: How do memories go wrong?**
> Cross-user leakage, stale or contradicting facts, memory poisoning (an injected instruction saved as a "fact" and replayed forever), and bloated retrieval that crowds the context. Namespace, timestamp, validate writes and cap reads.

**Q: Why not keep the entire history and retrieve from it?**
> Raw history is noisy, expensive to embed and search, and retrieves irrelevant chatter. Distilled memories with metadata retrieve better and are auditable.

**Q: LangGraph checkpointer vs store?**
> The checkpointer persists one thread's graph state (short-term, resumable). The store is cross-thread long-term memory, namespaced (for example by user id) with optional semantic search.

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
