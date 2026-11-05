---
title: Context engineering
description: Deciding what goes into the window on every turn - system prompt, tools, memories, retrieved documents, history - under a token budget, with just-in-time retrieval through handles instead of pre-loading everything.
minutes: 15
objectives:
  - List the components of an agent's context and their token costs
  - Pack context under a budget by priority
  - Use just-in-time context (handles, search tools) instead of pre-loading
---

## Explain it like I'm 10

Every turn, someone must decide what the model gets to read: instructions, tools, memories, documents and history. Context engineering is choosing the smallest set of useful information that fits, and fetching extra things only when needed.

It is like packing a school bag. You cannot carry every book you own, so you pack what today's lessons need. For a big book, you might carry a library ticket instead and fetch it if the lesson needs it. Agent Skills work like a list of book titles; the full book is only opened when that subject comes up.

Tiny example: your budget is 1,000 tokens. Instructions take 200, the last messages 500, and you add two short memories of 100 each. A 5,000-token file is shown as a handle, "file 7, use read_file to open", instead of being pasted in.

Words to know:
- Context engineering: deciding what goes into the model's window each turn.
- Token budget: the most tokens you allow for the context.
- Pre-loading: putting everything in up front.
- Just-in-time retrieval: fetching information only when it is needed.
- Handle: a short reference that stands for a big item kept elsewhere.
- Progressive disclosure: showing a summary first and details only on request.

## From prompt engineering to context engineering

Prompt engineering is writing good instructions. **Context engineering** is curating the *entire*
token set the model sees each turn so it holds the **smallest set of high-signal tokens** that makes the
desired behaviour likely (Anthropic, "Effective context engineering for AI agents", 2025). For an agent
the context is rebuilt every turn from:

| Component | Typical size | Lever |
|---|---|---|
| System prompt | 0.5-5K | right altitude, stable prefix for caching |
| Tool definitions | 100-500 per tool | fewer tools, dynamic selection |
| Long-term memories | 0.1-2K | retrieve top-k, scoped |
| Retrieved documents | 1-20K | rerank, chunk, cite, fetch on demand |
| History + tool results | grows unbounded | compaction, result clearing |
| Current input | small | |

## Pre-loading vs just-in-time

* **Pre-loading** (classic RAG): retrieve chunks up front and stuff them in. Fast for single questions,
  but you guess what is relevant before the agent knows.
* **Just-in-time**: give the agent lightweight **handles** (file paths, URLs, ids, a `grep` / `search`
  tool) and let it load content when needed. Claude Code works this way: it reads `CLAUDE.md` up front,
  then uses `glob`, `grep` and `read` to pull only what it needs. Progressive disclosure: the agent
  sees a file listing, then a file, then a function.
* **Hybrid** is the norm: pre-load a little (instructions, key facts), fetch the rest JIT.

Handles also keep large data **out of the context**: a tool can store a 50 MB query result and return
`{"handle": "res_42", "rows": 182344, "preview": [...]}`; follow-up tools take the handle.

## Packing context under a budget

```python run
def pack(items, budget):
    """items: (priority, name, text). Lower priority number = more important. Greedy by priority."""
    chosen, used = [], 0
    for pr, name, text in sorted(items, key=lambda x: (x[0], x[1])):
        cost = len(text.split())
        if used + cost <= budget:
            chosen.append(name); used += cost
    return chosen, used

items = [
    (0, "system", "You are a support agent. " * 5),
    (0, "task", "Customer asks why order A17 is late."),
    (1, "memory:tier", "Customer tier is pro."),
    (2, "doc:shipping-policy", "Orders ship within 2 days. Delays are refunded. " * 4),
    (3, "doc:returns-policy", "Returns accepted within 30 days. " * 6),
    (1, "history", "Earlier the agent looked up the order and saw status delayed."),
]
for budget in (40, 80, 120):
    print(budget, pack(items, budget))
```

Notice what falls out first at low budgets: the low-priority documents. Making priorities explicit
turns "the prompt got too long" into a design decision.

## Exercise: handles for big tool results

Write `wrap_result(rows, store, max_rows)` that returns the rows unchanged (as
`{"rows": rows}`) when `len(rows) <= max_rows`; otherwise saves the rows in `store` under the key
`f"res_{len(store) + 1}"` and returns `{"handle": key, "count": len(rows), "preview": rows[:max_rows]}`.
Then write `fetch(store, handle, start, n)` returning a slice.

```python exercise id=handles
def wrap_result(rows, store, max_rows=3):
    # TODO
    return {}

def fetch(store, handle, start, n):
    # TODO
    return []

store = {}
print(wrap_result([1, 2], store))
r = wrap_result(list(range(100, 110)), store)
print(r)
print(fetch(store, r["handle"], 5, 3))
print(sorted(store))
```

```text expect id=handles
{'rows': [1, 2]}
{'handle': 'res_1', 'count': 10, 'preview': [100, 101, 102]}
[105, 106, 107]
['res_1']
```

```python solution id=handles
def wrap_result(rows, store, max_rows=3):
    if len(rows) <= max_rows:
        return {"rows": rows}
    key = f"res_{len(store) + 1}"
    store[key] = rows
    return {"handle": key, "count": len(rows), "preview": rows[:max_rows]}

def fetch(store, handle, start, n):
    return store[handle][start:start + n]

store = {}
print(wrap_result([1, 2], store))
r = wrap_result(list(range(100, 110)), store)
print(r)
print(fetch(store, r["handle"], 5, 3))
print(sorted(store))
```

## Progressive disclosure: Agent Skills

**Agent Skills** (Anthropic, used by Claude Code, the Claude Agent SDK and the API) apply just-in-time
context to *instructions*. A skill is a folder with a `SKILL.md` whose YAML front matter has a `name` and
a `description`, plus optional scripts and reference files:

```text
pdf-forms/
  SKILL.md          front matter (name, description) + full instructions
  reference.md      loaded only if SKILL.md tells the agent to read it
  fill_form.py      run, not read, so its code never enters the context

# pdf-forms/SKILL.md
---
name: pdf-forms
description: Fill and validate PDF forms. Use when the user mentions a PDF form.
---
To fill a form, run fill_form.py. For field rules, read reference.md.
```

Three levels: (1) only every skill's name and description sit in the system prompt (tens of tokens
each); (2) when a task matches, the agent reads the `SKILL.md` body; (3) deeper files load only when the
body points to them. Hundreds of skills cost almost nothing until used, the same idea as tool search for
tool definitions. The catch: the description is the trigger, so a vague description means the skill
never loads, and a skill folder is code and instructions you are trusting (vet third-party skills like
dependencies).

## Exercise: a skill loader

Write `catalogue(skills)` returning the level-1 text: one line `"- <name>: <description>"` per skill,
sorted by name, and `load(skills, task, loaded)` that, for every skill whose description's trigger words
(the words after `"Use when"`, lowercased, stripped of `.,`) overlap the task's words, appends the skill
name to `loaded` (once) and returns the list of bodies newly loaded, in name order.

```python exercise id=skills
SKILLS = {
    "pdf-forms": {"description": "Fill PDF forms. Use when the user mentions pdf or form.", "body": "BODY:pdf"},
    "sql-report": {"description": "Write SQL reports. Use when the user wants sql, reports or metrics.", "body": "BODY:sql"},
    "brand-voice": {"description": "House writing style. Use when drafting customer emails.", "body": "BODY:brand"},
}

def catalogue(skills):
    # TODO
    return ""

def load(skills, task, loaded):
    # TODO
    return []

print(catalogue(SKILLS))
loaded = []
print(load(SKILLS, "Fill this PDF form for me", loaded))
print(load(SKILLS, "Now a weekly metrics report, and the form again", loaded))
print(load(SKILLS, "hello", loaded), loaded)
```

```text expect id=skills
- brand-voice: House writing style. Use when drafting customer emails.
- pdf-forms: Fill PDF forms. Use when the user mentions pdf or form.
- sql-report: Write SQL reports. Use when the user wants sql, reports or metrics.
['BODY:pdf']
['BODY:sql']
[] ['pdf-forms', 'sql-report']
```

```python solution id=skills
SKILLS = {
    "pdf-forms": {"description": "Fill PDF forms. Use when the user mentions pdf or form.", "body": "BODY:pdf"},
    "sql-report": {"description": "Write SQL reports. Use when the user wants sql, reports or metrics.", "body": "BODY:sql"},
    "brand-voice": {"description": "House writing style. Use when drafting customer emails.", "body": "BODY:brand"},
}

def words(s):
    return {w.strip(".,").lower() for w in s.split()}

def catalogue(skills):
    return "\n".join(f"- {n}: {skills[n]['description']}" for n in sorted(skills))

def load(skills, task, loaded):
    new = []
    for n in sorted(skills):
        trigger = words(skills[n]["description"].split("Use when", 1)[1])
        if n not in loaded and trigger & words(task):
            loaded.append(n)
            new.append(skills[n]["body"])
    return new

print(catalogue(SKILLS))
loaded = []
print(load(SKILLS, "Fill this PDF form for me", loaded))
print(load(SKILLS, "Now a weekly metrics report, and the form again", loaded))
print(load(SKILLS, "hello", loaded), loaded)
```

The second call matches both `sql-report` and `pdf-forms`, but the PDF body is already in context, so
only the SQL body loads: never pay for the same instructions twice. Real hosts let the model decide by
reading the catalogue; word overlap stands in for that judgement.

## Interview check

**Q: Define context engineering.**
> Designing what enters the model's context on every turn (instructions, tools, memories, retrieved data, history) so it is the smallest high-signal set that produces the right behaviour, within token, cost and latency budgets.

**Q: Pre-loaded RAG vs just-in-time retrieval for agents?**
> Pre-loading is simple and fast but guesses relevance up front. JIT gives the agent handles and search tools so it fetches what it needs as it learns more; it costs extra turns but keeps context lean. Most agents mix both.

**Q: A tool returns a huge dataset. How do you keep it usable?**
> Store it outside the context and return a handle with counts and a preview; give the agent tools to page, filter or aggregate by handle (or run code over it in a sandbox).

**Q: How do you decide what to drop when over budget?**
> By explicit priority: goal, constraints and current inputs first; then recent history and key memories; then supporting documents; old tool output last. Measure with evals, because what matters is task-specific.

**Q: How does context engineering interact with prompt caching?**
> Caching rewards a stable prefix (tools, system prompt, early history). Put volatile content (retrieved docs, timestamps) after the cached prefix, and avoid reordering or editing earlier messages unnecessarily.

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
