---
title: Prompt chaining and routing
description: The two simplest workflow patterns - a fixed sequence of LLM steps with programmatic gates, and a classifier that sends each input to a specialised handler - implemented and compared.
minutes: 13
objectives:
  - Implement a prompt chain with a validation gate between steps
  - Implement a router with a fallback route
  - Say when each pattern beats an agent
---

## Explain it like I'm 10

Before building a free-roaming agent, try simple fixed patterns. Chaining means doing a job in a set order of model steps, with checks in between. Routing means first sorting each request, then sending it to the helper that handles that kind best.

Chaining is like a sandwich line: one person spreads butter, the next adds cheese, a checker makes sure there is cheese before it goes on. Routing is like a school office: "lost property, go to room 1; fees, go to room 2; anything else, the front desk".

Tiny example: a message says "my card was charged twice". A router labels it "billing" with 90 percent confidence and sends it to the billing helper. If it were only 40 percent sure, it would send it to a general fallback helper.

Words to know:
- Workflow pattern: a reusable fixed shape for combining model calls in code.
- Prompt chaining: running model steps one after another, each using the last result.
- Gate: a check in code between steps that can stop a bad result moving on.
- Routing: sorting an input and sending it to a specialised handler.
- Classifier: something that puts an input into a category.
- Fallback: the default path when nothing else fits or confidence is low.

## The five workflow patterns

Anthropic's "Building effective agents" names five composable workflows, in rising complexity. This
module implements all of them.

| Pattern | Shape | Use when |
|---|---|---|
| Prompt chaining | step 1 -> gate -> step 2 -> ... | task splits into fixed subtasks; trade latency for accuracy |
| Routing | classify -> one specialised handler | distinct categories handled better separately |
| Parallelization | sectioning (split) or voting (repeat) | independent subtasks, or confidence via agreement |
| Orchestrator-workers | LLM splits the task dynamically, workers run, LLM merges | subtasks not known in advance |
| Evaluator-optimizer | generate -> critique -> revise loop | clear evaluation criteria, iterative refinement helps |

## Prompt chaining with a gate

Each step is a focused LLM call; between steps, **code** checks the intermediate result (a gate) and
stops early if it is wrong. Example: write an outline, check it, then write the post.

```python run
outline_llm = ScriptedLLM([{"text": "1. Why agents\n2. The loop\n3. Pitfalls"}])
draft_llm = ScriptedLLM(policy=lambda m, t: {"text": "DRAFT based on: " + m[-1]["content"].replace("\n", " | ")})

def gate(outline):
    points = [l for l in outline.splitlines() if l[:1].isdigit()]
    return 3 <= len(points) <= 6, f"{len(points)} points"

def chain(topic):
    outline = outline_llm([{"role": "user", "content": f"Outline a post about {topic}"}])["text"]
    ok, why = gate(outline)
    print("gate:", ok, why)
    if not ok:
        return "stopped at gate"
    return draft_llm([{"role": "user", "content": outline}])["text"]

print(chain("agents"))
```

## Routing

A cheap classifier (an LLM call, a small model, or plain rules) picks a route; each route has its own
prompt, tools and maybe model. This keeps prompts focused and lets you send easy queries to a cheaper
model. Always define a **fallback** route for low-confidence or unknown categories.

```python run
def classify(text):
    # stand-in for an LLM call that returns {"route": ..., "confidence": ...}
    t = text.lower()
    if "refund" in t or "charge" in t:
        return {"route": "billing", "confidence": 0.92}
    if "password" in t or "login" in t:
        return {"route": "account", "confidence": 0.88}
    return {"route": "general", "confidence": 0.40}

HANDLERS = {
    "billing": lambda q: "[billing agent, has refund tools] " + q,
    "account": lambda q: "[account agent, has reset tools] " + q,
    "general": lambda q: "[small model, FAQ only] " + q,
}

for q in ["I was charged twice", "Cannot login", "Do you ship to Peru?"]:
    c = classify(q)
    print(c["route"], "->", HANDLERS[c["route"]](q))
```

## Exercise: a router with a confidence threshold

Write `route(text, classify, threshold)` that returns the classifier's route if its confidence is at
least `threshold` **and** the route is a known handler; otherwise returns `"human"`.

```python exercise id=router
def classify(text):
    t = text.lower()
    if "refund" in t: return {"route": "billing", "confidence": 0.9}
    if "login" in t: return {"route": "account", "confidence": 0.6}
    if "crypto" in t: return {"route": "trading", "confidence": 0.95}
    return {"route": "general", "confidence": 0.3}

KNOWN = {"billing", "account", "general"}

def route(text, classify, threshold=0.7):
    # TODO
    return "?"

for q in ["refund please", "login broken", "buy crypto", "hi"]:
    print(q, "->", route(q, classify))
print("hi ->", route("hi", classify, threshold=0.2))
```

```text expect id=router
refund please -> billing
login broken -> human
buy crypto -> human
hi -> human
hi -> general
```

```python solution id=router
def classify(text):
    t = text.lower()
    if "refund" in t: return {"route": "billing", "confidence": 0.9}
    if "login" in t: return {"route": "account", "confidence": 0.6}
    if "crypto" in t: return {"route": "trading", "confidence": 0.95}
    return {"route": "general", "confidence": 0.3}

KNOWN = {"billing", "account", "general"}

def route(text, classify, threshold=0.7):
    c = classify(text)
    if c["confidence"] >= threshold and c["route"] in KNOWN:
        return c["route"]
    return "human"

for q in ["refund please", "login broken", "buy crypto", "hi"]:
    print(q, "->", route(q, classify))
print("hi ->", route("hi", classify, threshold=0.2))
```

## Interview check

**Q: Prompt chaining vs one big prompt?**
> Chaining splits a task into focused calls with checks between them: each call is easier, failures are caught at gates, and steps can use different models. Cost: more calls and latency. One big prompt is cheaper but harder to debug and less reliable on multi-part tasks.

**Q: What is a gate in a chain?**
> A programmatic check on an intermediate output (schema, length, contains required fields, passes a test) that stops or retries the chain before errors propagate.

**Q: How do you implement the classifier in a router?**
> An LLM call with structured output (enum of routes plus confidence), a small fine-tuned classifier, embeddings plus nearest centroid, or rules for obvious cases. Evaluate its accuracy separately; routing errors cascade.

**Q: Why a fallback route?**
> Classifiers are wrong on unseen categories. A low-confidence or unknown result should go to a safe default (general handler, clarifying question or human) rather than a confident wrong specialist with write tools.

**Q: Routing as a cost optimisation?**
> Send easy, frequent queries to a small cheap model and hard ones to a large model. This is model routing, often the biggest single cost lever.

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
