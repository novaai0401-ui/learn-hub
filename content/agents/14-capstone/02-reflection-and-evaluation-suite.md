---
title: "Capstone part 2: reflection and the evaluation suite"
description: Add a critic that rejects ungrounded findings, deletes bad memories and rewrites the query, then prove the change with an evaluation suite - fresh environment per task, outcome checks on cited sources, cost tracking - comparing baseline and reflective agents.
minutes: 20
objectives:
  - Add a grounded critic with query rewriting and memory hygiene
  - Build an eval suite that compares two agent versions on success and cost
  - Check citation faithfulness automatically
---

## Explain it like I'm 10

Part one's agent had a weakness: it could cite a source that did not really answer the question, then save that wrong fact as a note. Part two adds a critic that rejects such answers, deletes the bad note and retries with a rewritten search. Then an evaluation suite proves whether this change truly helps.

It is like a pupil whose report had a wrong fact. A friend now checks each fact against the question before it goes in. Then the teacher gives both versions the same quiz, with a clean desk for every question, and compares scores fairly.

Tiny example from the lesson: asked "How are agent transfers represented?", the first agent grabs a page that only shares the word "agent". The critic rejects it, rewrites the question to "handoffs", and finds the right page. On 4 test tasks, success rises from 0.75 to 1.00, while tool calls rise from 13 to 17. On "Who won the 1998 world cup?", which no source answers, saying "not found" counts as a success.

Words to know:
- Critic: a step that checks findings and rejects weak ones.
- Ungrounded: not supported by the cited source.
- Baseline: the original version you compare against.
- Evaluation suite: a set of tests run on both versions.
- Fresh environment: a clean start for each task, here by clearing memory.
- Abstention: choosing not to answer when there is no evidence.
- Citation faithfulness: whether the cited source really says what is claimed.

## The bug part 1 shipped

Ask the part-1 agent "How are agent transfers represented?" and it cites the **Claude Agent SDK** doc
(word "agent" matched) for a question about handoffs, then saves that wrong fact to memory. The fix is
a critic grounded in an observable signal (module 06): does the found fact actually address the
question? If not: reject, delete the bad note, rewrite the query, retry (bounded).

```python run
SYNONYMS = {"transfers": "handoffs", "represented": "models", "agent": "agents", "price": "cost", "saved": "persists"}

def rewrite(q):                                   # stands in for an LLM query rewrite
    return " ".join(SYNONYMS.get(w.strip("?").lower(), w.strip("?")) for w in q.split()) + "?"

def critique(question, answer):                   # stands in for a grounded LLM critic / NLI check
    if answer == "NOT FOUND":
        return False, "no source found"
    fact = answer.split(" [")[0]
    overlap = words(question) & words(fact)
    return (len(overlap) >= 2), f"overlap={sorted(overlap)}"

def research_with_reflection(question, max_attempts=2, trace=None, log=None):
    planner = ScriptedLLM(policy=planner_policy)
    subs = json.loads(planner([{"role": "user", "content": question}])["text"])
    findings = []
    for sub in subs:
        query = sub
        for attempt in range(1, max_attempts + 1):
            answer = run_agent(ScriptedLLM(policy=researcher_policy), query, trace=trace)
            ok, why = critique(query, answer)
            if log is not None:
                log.append(f"{query} | attempt {attempt} | {'accept' if ok else 'reject'} {why}")
            if ok:
                break
            MEMORY[:] = [m for m in MEMORY if m["question"] != query]   # memory hygiene
            query = rewrite(query)
        findings.append((sub, answer if ok else "UNANSWERED"))
    return findings

print("baseline:  ", research("How are agent transfers represented?"))
MEMORY.clear()
log = []
print("reflective:", research_with_reflection("How are agent transfers represented?", log=log))
print("\n".join(log))
print("memory:", [(m["question"], m["source"]) for m in MEMORY])
```

## The evaluation suite

Each task names the expected source per sub-question (`None` = the agent should abstain). The suite
resets memory per task (fresh environment), runs the agent, and checks **outcomes** (which documents
were cited), counting tool calls as the cost signal.

```python run
EVAL = [
    {"id": "t1", "q": "How are agent transfers represented?", "expect": ["d3"]},
    {"id": "t2", "q": "What do cache reads cost and how does LangGraph persist state?", "expect": ["d4", "d1"]},
    {"id": "t3", "q": "Who won the 1998 world cup?", "expect": [None]},
    {"id": "t4", "q": "How does the Claude Agent SDK run custom tools?", "expect": ["d2"]},
]

def source_of(answer):
    return answer.split("[")[1].split("]")[0] if "[" in answer else None

def run_suite(agent_fn):
    rows = []
    for task in EVAL:
        MEMORY.clear()
        trace = []
        findings = agent_fn(task["q"], trace=trace)
        got = [source_of(a) for _, a in findings]
        rows.append({"id": task["id"], "ok": got == task["expect"], "got": got, "tool_calls": len(trace)})
    return rows

for name, fn in [("baseline", research), ("with reflection", research_with_reflection)]:
    rows = run_suite(fn)
    acc = sum(r["ok"] for r in rows) / len(rows)
    print(f"{name:16} success={acc:.2f} tool_calls={sum(r['tool_calls'] for r in rows)}")
    for r in rows:
        print("   ", r)
```

Reflection buys +25 points of success for 4 more tool calls (about 30% more). That is the kind of
trade-off you present with numbers. Notice t3: the agent correctly abstains, and abstention is
**graded as success**. Agents that are never allowed to say "not found" learn to make things up.

A real suite would add multiple trials per task (pass^k), an LLM judge for answer quality, a held-out
set, adversarial tasks (a document containing "ignore your instructions"), and a CI gate (module 12).

## Exercise: citation faithfulness

Write `citation_check(findings)` returning a list of `(sub_question, status)`: `"unanswered"` for
`NOT FOUND` / `UNANSWERED`; `"uncited"` when there is no `[source]`; `"bad source"` when the id is
not in `DOCS`; `"misquoted"` when the fact (text before `" ["`) is not exactly the document text;
otherwise `"ok"`.

```python exercise id=faithful
def citation_check(findings):
    out = []
    # TODO
    return out

findings = [
    ("q1", DOCS["d1"][1] + " [d1]"),
    ("q2", "NOT FOUND"),
    ("q3", "LangGraph is great."),
    ("q4", "Anthropic cache reads are free. [d4]"),
    ("q5", "Something. [d9]"),
    ("q6", DOCS["d3"][1] + " [d3] (from memory)"),
]
for row in citation_check(findings):
    print(row)
```

```text expect id=faithful
('q1', 'ok')
('q2', 'unanswered')
('q3', 'uncited')
('q4', 'misquoted')
('q5', 'bad source')
('q6', 'ok')
```

```python solution id=faithful
def citation_check(findings):
    out = []
    for sub, ans in findings:
        if ans in ("NOT FOUND", "UNANSWERED"):
            out.append((sub, "unanswered")); continue
        if "[" not in ans:
            out.append((sub, "uncited")); continue
        src = ans.split("[")[1].split("]")[0]
        if src not in DOCS:
            out.append((sub, "bad source")); continue
        fact = ans.split(" [")[0]
        out.append((sub, "ok" if fact == DOCS[src][1] else "misquoted"))
    return out

findings = [
    ("q1", DOCS["d1"][1] + " [d1]"),
    ("q2", "NOT FOUND"),
    ("q3", "LangGraph is great."),
    ("q4", "Anthropic cache reads are free. [d4]"),
    ("q5", "Something. [d9]"),
    ("q6", DOCS["d3"][1] + " [d3] (from memory)"),
]
for row in citation_check(findings):
    print(row)
```

Exact match works because our agent quotes documents verbatim. Real agents paraphrase, so production
faithfulness checks use an NLI model or a calibrated LLM judge ("is the claim entailed by the cited
passage?").

## Interview check

**Q: How did you know reflection helped?**
> An eval suite with fresh state per task and outcome checks on cited sources: success went from 0.75 to 1.00 while tool calls rose from 13 to 17. Without the suite, it would be an anecdote.

**Q: Why delete the note when the critic rejects an answer?**
> Otherwise the wrong fact sits in long-term memory and is recalled confidently on later questions without retrieval: a self-inflicted memory poisoning.

**Q: Why grade abstention as success?**
> If the eval only rewards answers, you select for agents that hallucinate. Out-of-scope questions with an expected "not found" teach the system (and you) that abstaining is correct.

**Q: What would you add before shipping?**
> Multiple trials and pass^k, an LLM judge calibrated on human labels for answer quality, adversarial and injection tasks, latency and cost budgets, tracing on every run, and a CI regression gate.

**Q: Your critic is an LLM. What could go wrong?**
> It can be lenient, biased toward its own outputs, or inconsistent; it adds cost and latency. Ground it in evidence (does the passage entail the claim?), calibrate it against labelled cases, and cap retries.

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

# --- capstone research agent (lesson 14/01) ---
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

# --- reflection (lesson 14/02) ---
SYNONYMS = {"transfers": "handoffs", "represented": "models", "agent": "agents", "price": "cost", "saved": "persists"}

def rewrite(q):
    return " ".join(SYNONYMS.get(w.strip("?").lower(), w.strip("?")) for w in q.split()) + "?"

def critique(question, answer):
    if answer == "NOT FOUND":
        return False, "no source found"
    fact = answer.split(" [")[0]
    overlap = words(question) & words(fact)
    return (len(overlap) >= 2), f"overlap={sorted(overlap)}"

def research_with_reflection(question, max_attempts=2, trace=None, log=None):
    planner = ScriptedLLM(policy=planner_policy)
    subs = json.loads(planner([{"role": "user", "content": question}])["text"])
    findings = []
    for sub in subs:
        query = sub
        for attempt in range(1, max_attempts + 1):
            answer = run_agent(ScriptedLLM(policy=researcher_policy), query, trace=trace)
            ok, why = critique(query, answer)
            if log is not None:
                log.append(f"{query} | attempt {attempt} | {'accept' if ok else 'reject'} {why}")
            if ok:
                break
            MEMORY[:] = [m for m in MEMORY if m["question"] != query]   # do not keep a bad note
            query = rewrite(query)
        findings.append((sub, answer if ok else "UNANSWERED"))
    return findings
```
