---
title: "Capstone part 1: a research agent with tools, memory and planning"
description: Assemble the track into one system - a planner that decomposes the question, a researcher agent loop with search/read/note tools, long-term notes reused across questions, citations, and a trace - then see the real-SDK version.
minutes: 20
objectives:
  - Combine planning, a tool-calling loop and long-term memory in one agent
  - Produce cited answers and a tool trace
  - Map the simulated components onto a real SDK implementation
---

## Explain it like I'm 10

This lesson puts the whole track together into one research agent. A planner breaks a question into smaller questions. A researcher loop uses search, read and save_note tools to answer each one. Notes are saved to reuse later, every answer names its source, and each tool call is recorded in a trace.

It is like a pupil writing a school report. First they split the big question into small ones. Then they look things up, write each fact on a card, and put the book's name on the card. Next time a similar question comes up, they reuse their cards instead of going back to the library.

Tiny example from the lesson: "How does LangGraph persist state and how are handoffs modelled in the OpenAI Agents SDK?" becomes 2 sub-questions. For each, the agent searches, reads the top page and saves a note, so 6 tool calls, and each answer ends with its source, like [d1]. A later question about LangGraph finds the saved note, so it needs only 3 tool calls. But a wrong note would be reused just as confidently.

Words to know:
- Planner: the part that splits the question into steps.
- Researcher: the agent loop that gathers facts with tools.
- Citation: a pointer showing where a fact came from.
- Long-term notes: stored findings reused across questions.
- Trace: the record of every tool call in the run.
- Simulation: a pretend version that runs here with scripted steps.

## The design

```text
question --> planner (decompose into sub-questions)
               |
               v   for each sub-question
          researcher agent loop:   recall memory? -> search -> read top hit -> save_note -> answer with [source]
               |
               v
          report with citations          (part 2 adds a critic, rewrites and an eval suite)
```

| Module | Where it shows up |
|---|---|
| 02 agent loop, limits | `run_agent` with `max_turns` |
| 03 tools | `search`, `read`, `save_note`, results returned as JSON with names and ids |
| 06 planning | `planner_policy` splits multi-part questions |
| 07 memory | `MEMORY` notes, `recall` before searching (episodic/semantic reuse) |
| 08 agentic RAG | retrieval as tools, answer only from read documents, cite sources |
| 11 tracing | the tool trace list |

## The full agent

This code is also loaded (hidden) into every cell of this lesson, so the exercise can call it.

```python run
DOCS = {
    "d1": ("LangGraph persistence", "LangGraph persists graph state with checkpointers keyed by a thread id."),
    "d2": ("Claude Agent SDK tools", "The Claude Agent SDK runs custom tools as in-process MCP servers."),
    "d3": ("OpenAI Agents SDK handoffs", "The OpenAI Agents SDK models handoffs as tool calls named transfer_to_agent."),
    "d4": ("Prompt caching prices", "Anthropic cache reads cost one tenth of the base input token price."),
}
STOP = {"the", "a", "an", "does", "how", "what", "is", "of", "in", "and", "with", "do", "by", "as", "much"}

def words(s):
    return {w.strip(".,?").lower() for w in s.split()} - STOP

def search(query):
    q = words(query)
    scored = sorted(DOCS, key=lambda d: (-len(q & words(DOCS[d][0] + " " + DOCS[d][1])), d))
    return [{"id": d, "title": DOCS[d][0]} for d in scored[:2] if q & words(DOCS[d][0] + " " + DOCS[d][1])]

def read(doc_id):
    return DOCS[doc_id][1]

MEMORY = []
def save_note(question, fact, source):
    MEMORY.append({"question": question, "fact": fact, "source": source})
    return "saved"

def recall(question):
    return [m for m in MEMORY if len(words(question) & words(m["question"])) >= 2]

TOOLS = {"search": search, "read": read, "save_note": save_note}

def planner_policy(messages, tools):           # stands in for an LLM planning call
    q = last_user(messages).rstrip("?")
    return {"text": json.dumps([p.strip() + "?" for p in q.split(" and ")])}

def researcher_policy(messages, tools):        # stands in for the researcher LLM
    sub = messages[0]["content"]
    results = tool_results(messages)
    if not results:
        hits = recall(sub)
        if hits:
            return {"text": f"{hits[0]['fact']} [{hits[0]['source']}] (from memory)"}
        return {"tool_calls": [call("search", "s1", query=sub)]}
    last = results[-1]
    if last["name"] == "search":
        found = json.loads(last["content"])
        if not found:
            return {"text": "NOT FOUND"}
        return {"tool_calls": [call("read", "r1", doc_id=found[0]["id"])]}
    if last["name"] == "read":
        src = messages[-2]["tool_calls"][0]["args"]["doc_id"]
        return {"tool_calls": [call("save_note", "n1", question=sub, fact=json.loads(last["content"]), source=src)]}
    note = messages[-2]["tool_calls"][0]["args"]
    return {"text": f"{note['fact']} [{note['source']}]"}

def run_agent(llm, question, max_turns=6, trace=None):
    messages = [{"role": "user", "content": question}]
    for _ in range(max_turns):
        r = llm(messages)
        messages.append({"role": "assistant", "content": r["text"], "tool_calls": r["tool_calls"]})
        if not r["tool_calls"]:
            return r["text"]
        for tc in r["tool_calls"]:
            out = TOOLS[tc["name"]](**tc["args"])
            if trace is not None:
                trace.append(tc["name"])
            messages.append({"role": "tool", "tool_call_id": tc["id"], "name": tc["name"], "content": json.dumps(out)})
    return "MAX TURNS"

def research(question, trace=None):
    planner = ScriptedLLM(policy=planner_policy)
    subs = json.loads(planner([{"role": "user", "content": question}])["text"])
    return [(sub, run_agent(ScriptedLLM(policy=researcher_policy), sub, trace=trace)) for sub in subs]

trace = []
for sub, ans in research("How does LangGraph persist state and how are handoffs modelled in the OpenAI Agents SDK?", trace):
    print(sub, "->", ans)
print("trace:", trace)

trace = []
for sub, ans in research("What do cache reads cost and how does LangGraph persist state?", trace):
    print(sub, "->", ans)
print("trace:", trace, "| notes in memory:", len(MEMORY))
```

The second question reuses the LangGraph note from long-term memory: no search, no read, three tool
calls instead of six. That is memory paying for itself, and also a risk: a wrong note would be reused
just as confidently (part 2 fixes that).

## What the simulation simplifies

* The planner and researcher are policies, not models. A real model may skip the read, cite the wrong
  document, or answer from parametric knowledge; part 2's critic and eval suite exist for that.
* Search is word overlap; use embeddings plus a reranker (RAG track).
* Memory recall is word overlap on questions; use a vector store with user namespaces (module 07).

## The real thing

`workbench/ai-lab/agents/research_agent_anthropic.py` implements this with the Anthropic SDK:

```python
TOOLS = [
    {"name": "search", "description": "Search the knowledge base. Returns up to 2 {id, title}. Rewrite the query if results look off-topic.",
     "input_schema": {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]}},
    {"name": "read", "description": "Read a document by id from search results.",
     "input_schema": {"type": "object", "properties": {"doc_id": {"type": "string"}}, "required": ["doc_id"]}},
    {"name": "save_note", "description": "Save a verified fact with its source id for later questions.",
     "input_schema": {"type": "object", "properties": {"question": {"type": "string"}, "fact": {"type": "string"},
                      "source": {"type": "string"}}, "required": ["question", "fact", "source"]}},
]
SYSTEM = """You are a research agent. For each sub-question: check <memory>, else search, read the best hit,
save_note the fact with its source id, and answer in one sentence ending with [source_id].
If nothing relevant is found after one rewrite, answer NOT FOUND. Never answer from your own knowledge."""
```

## Exercise: the cited report

Write `cite_report(findings)` turning `(sub_question, answer)` pairs into numbered lines. Answered lines
are `"<n>. <fact> [<source>]"` (drop any `(from memory)` suffix); `NOT FOUND` or `UNANSWERED` become
`"<n>. <sub_question> -> unanswered"`. End with `"Sources: "` plus the sorted unique source ids joined by
`", "`, or `"Sources: none"`.

```python exercise id=report
def cite_report(findings):
    lines = []
    # TODO
    return "\n".join(lines)

print(cite_report(research("What do cache reads cost and who won the 1998 world cup?")))
print(cite_report(research("How does LangGraph persist state and how does LangGraph persist state?")))
```

```text expect id=report
1. Anthropic cache reads cost one tenth of the base input token price. [d4]
2. who won the 1998 world cup? -> unanswered
Sources: d4
1. LangGraph persists graph state with checkpointers keyed by a thread id. [d1]
2. LangGraph persists graph state with checkpointers keyed by a thread id. [d1]
Sources: d1
```

```python solution id=report
def cite_report(findings):
    lines, sources = [], set()
    for i, (sub, ans) in enumerate(findings, 1):
        if ans in ("NOT FOUND", "UNANSWERED", "MAX TURNS"):
            lines.append(f"{i}. {sub} -> unanswered")
            continue
        fact = ans.split(" [")[0]
        src = ans.split("[")[1].split("]")[0]
        sources.add(src)
        lines.append(f"{i}. {fact} [{src}]")
    lines.append("Sources: " + (", ".join(sorted(sources)) if sources else "none"))
    return "\n".join(lines)

print(cite_report(research("What do cache reads cost and who won the 1998 world cup?")))
print(cite_report(research("How does LangGraph persist state and how does LangGraph persist state?")))
```

## Interview check

**Q: Walk me through your research agent's architecture.**
> A planner decomposes the question; for each sub-question a researcher agent loop checks long-term memory, searches, reads the best document, saves a sourced note and answers with a citation; a report step assembles numbered, cited findings. Limits, tracing and (part 2) a critic and evals wrap it.

**Q: Why save notes instead of keeping whole documents in context?**
> Notes are distilled, sourced facts: small, reusable across questions and sessions, and auditable. Keeping raw documents bloats context and cost.

**Q: How do you stop the agent answering from its own knowledge?**
> Instruct it to answer only from read documents with a citation, validate that every answer cites a document actually read in this run (or a stored note), and grade groundedness in evals.

**Q: Why separate planner and researcher?**
> Planning once with a strong model keeps sub-questions explicit and parallelisable; each researcher has a small focused context and toolset, and could run on a cheaper model or concurrently.

**Q: What is the main risk of the memory shortcut?**
> A wrong or poisoned note is reused confidently with no fresh retrieval. Validate notes before saving, store provenance, expire them and let the critic delete bad ones.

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

# --- capstone research agent (shown in full above) ---
DOCS = {
    "d1": ("LangGraph persistence", "LangGraph persists graph state with checkpointers keyed by a thread id."),
    "d2": ("Claude Agent SDK tools", "The Claude Agent SDK runs custom tools as in-process MCP servers."),
    "d3": ("OpenAI Agents SDK handoffs", "The OpenAI Agents SDK models handoffs as tool calls named transfer_to_agent."),
    "d4": ("Prompt caching prices", "Anthropic cache reads cost one tenth of the base input token price."),
}
STOP = {"the", "a", "an", "does", "how", "what", "is", "of", "in", "and", "with", "do", "by", "as", "much"}

def words(s):
    return {w.strip(".,?").lower() for w in s.split()} - STOP

def search(query):
    q = words(query)
    scored = sorted(DOCS, key=lambda d: (-len(q & words(DOCS[d][0] + " " + DOCS[d][1])), d))
    return [{"id": d, "title": DOCS[d][0]} for d in scored[:2] if q & words(DOCS[d][0] + " " + DOCS[d][1])]

def read(doc_id):
    return DOCS[doc_id][1]

MEMORY = []
def save_note(question, fact, source):
    MEMORY.append({"question": question, "fact": fact, "source": source})
    return "saved"

def recall(question):
    return [m for m in MEMORY if len(words(question) & words(m["question"])) >= 2]

TOOLS = {"search": search, "read": read, "save_note": save_note}

def planner_policy(messages, tools):
    q = last_user(messages).rstrip("?")
    return {"text": json.dumps([p.strip() + "?" for p in q.split(" and ")])}

def researcher_policy(messages, tools):
    sub = messages[0]["content"]
    results = tool_results(messages)
    if not results:
        hits = recall(sub)
        if hits:
            return {"text": f"{hits[0]['fact']} [{hits[0]['source']}] (from memory)"}
        return {"tool_calls": [call("search", "s1", query=sub)]}
    last = results[-1]
    if last["name"] == "search":
        found = json.loads(last["content"])
        if not found:
            return {"text": "NOT FOUND"}
        return {"tool_calls": [call("read", "r1", doc_id=found[0]["id"])]}
    if last["name"] == "read":
        src = messages[-2]["tool_calls"][0]["args"]["doc_id"]
        return {"tool_calls": [call("save_note", "n1", question=sub, fact=json.loads(last["content"]), source=src)]}
    note = messages[-2]["tool_calls"][0]["args"]
    return {"text": f"{note['fact']} [{note['source']}]"}

def run_agent(llm, question, max_turns=6, trace=None):
    messages = [{"role": "user", "content": question}]
    for _ in range(max_turns):
        r = llm(messages)
        messages.append({"role": "assistant", "content": r["text"], "tool_calls": r["tool_calls"]})
        if not r["tool_calls"]:
            return r["text"]
        for tc in r["tool_calls"]:
            out = TOOLS[tc["name"]](**tc["args"])
            if trace is not None:
                trace.append(tc["name"])
            messages.append({"role": "tool", "tool_call_id": tc["id"], "name": tc["name"], "content": json.dumps(out)})
    return "MAX TURNS"

def research(question, trace=None):
    planner = ScriptedLLM(policy=planner_policy)
    subs = json.loads(planner([{"role": "user", "content": question}])["text"])
    findings = []
    for sub in subs:
        findings.append((sub, run_agent(ScriptedLLM(policy=researcher_policy), sub, trace=trace)))
    return findings
```
