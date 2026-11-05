---
title: How this track runs agents (the scripted LLM)
description: Real model APIs cannot run in your browser, so every runnable cell uses a deterministic fake model with the same reply shape as a real one. Here is its full source, how scripts and policies work, and the real SDK call it stands in for.
minutes: 10
objectives:
  - Read and use ScriptedLLM with a script or a policy
  - Map its reply shape to real Anthropic and OpenAI responses
  - Know exactly where the simulation simplifies reality
---

## Explain it like I'm 10

Real AI models live on big servers and cost money, so they cannot run inside this lesson page. Instead the lessons use a pretend model that gives answers from a script, shaped exactly like a real model's answers. That way every example runs the same way every time.

It is like practising a school play with a friend who reads the other character's lines from the script. The lines are fixed, but you still practise your own part for real. Where the picture stops working: a scripted friend never surprises you, so it cannot test how your code copes with a real model's odd or wrong answers.

Tiny example: the script says "first reply: call the add tool with 2 and 3; second reply: say the answer is 5". Your loop code runs the tool and passes the 5 back, just as it would with a real model.

Words to know:
- Fake model: a stand-in that returns prepared replies instead of thinking.
- Script: the fixed list of replies the fake model gives in order.
- Policy: a small function that picks the fake reply by looking at the conversation so far.
- Harness: your code around the model that runs tools and keeps the conversation.
- SDK: a ready-made library for calling a real model service.

## Why a fake model

Cells run in Pyodide (Python in the browser) with no network. A real LLM is also nondeterministic,
which would make exercise checks impossible. So every agent in this track talks to `ScriptedLLM`, a
stand-in that returns **scripted** replies or replies computed by a **policy function** from the
messages. The agent code around it (loop, tools, memory, guards, evals) is real and is exactly what you
would write against a real API.

> Simplification: a real model *generalises*. Our fake only does what the script or policy says. We use
> it to test the **harness** (the code around the model), which is where most agent bugs live.

## The full source (loaded into every lesson)

```python run
import json

def count_tokens(messages):
    n = 0
    for m in messages:
        c = m.get("content", "")
        n += len((c if isinstance(c, str) else json.dumps(c, sort_keys=True)).split()) + 4
    return n

class ScriptedLLM:
    def __init__(self, script=None, policy=None, name="fake-model"):
        self.script, self.policy, self.name = list(script or []), policy, name
        self.calls = self.input_tokens = self.output_tokens = 0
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
    return {"id": id, "name": name, "args": args}

llm = ScriptedLLM([{"tool_calls": [call("search", q="agents")]}, {"text": "done"}])
msgs = [{"role": "user", "content": "find agents"}]
print(llm(msgs))
print(llm(msgs))
print(llm(msgs))
print("calls", llm.calls, "input tokens", llm.input_tokens)
```

`count_tokens` is word count plus 4 per message. Real tokenizers (BPE) give different numbers, roughly
0.75 words per token in English, but the *shape* (grows with history) is the same.

## Policies: a model that reacts to context

A script ignores what happened. A **policy** reads the messages, so you can simulate a model that
reacts to tool results, errors or injected text:

```python run
def policy(messages, tools):
    results = tool_results(messages)
    if not results:
        return {"tool_calls": [call("lookup", sku="A1")]}
    return {"text": f"Stock for A1 is {results[-1]['content']}."}

llm = ScriptedLLM(policy=policy)
msgs = [{"role": "user", "content": "stock of A1?"}]
r1 = llm(msgs); print(r1)
msgs += [{"role": "assistant", "content": "", "tool_calls": r1["tool_calls"]},
         {"role": "tool", "tool_call_id": "c1", "content": "7"}]
print(llm(msgs))
```

## The real thing it stands in for

```python
import anthropic

client = anthropic.Anthropic()           # reads ANTHROPIC_API_KEY
resp = client.messages.create(
    model="claude-opus-5-5",             # current default Claude model id (Oct 2026); ids change, check the models overview
    max_tokens=1024,
    tools=[{"name": "lookup", "description": "Stock level for a SKU",
            "input_schema": {"type": "object", "properties": {"sku": {"type": "string"}},
                             "required": ["sku"]}}],
    messages=[{"role": "user", "content": "stock of A1?"}],
)
# resp.stop_reason == "tool_use"; resp.content is a list of blocks:
#   {"type": "text", ...} and {"type": "tool_use", "id": "toolu_...", "name": "lookup", "input": {"sku": "A1"}}
```

| ScriptedLLM | Anthropic Messages API | OpenAI Chat Completions |
|---|---|---|
| `reply["text"]` | `text` blocks in `content` | `message.content` |
| `reply["tool_calls"][i]` `{id, name, args}` | `tool_use` block `{id, name, input}` | `message.tool_calls[i]` `{id, function: {name, arguments: "<json string>"}}` |
| no tool calls means done | `stop_reason == "end_turn"` | `finish_reason == "stop"` |
| `{"role": "tool", "tool_call_id"}` | `tool_result` block inside a **user** message | `{"role": "tool", "tool_call_id"}` |

Note OpenAI sends `arguments` as a **JSON string** you must `json.loads` (and it can be invalid). The
next module builds the loop and the exact message formats.

## Exercise: write a policy

Write `policy` so the model calls `add` with `a=2, b=3` when there is no tool result yet, and otherwise
answers `"The sum is <result>."`.

```python exercise id=policy
def policy(messages, tools):
    # TODO
    return {"text": "?"}

llm = ScriptedLLM(policy=policy)
msgs = [{"role": "user", "content": "2+3?"}]
r = llm(msgs)
print(r["tool_calls"])
msgs += [{"role": "assistant", "content": "", "tool_calls": r["tool_calls"]},
         {"role": "tool", "tool_call_id": "c1", "content": "5"}]
print(llm(msgs)["text"])
```

```text expect id=policy
[{'id': 'c1', 'name': 'add', 'args': {'a': 2, 'b': 3}}]
The sum is 5.
```

```python solution id=policy
def policy(messages, tools):
    results = tool_results(messages)
    if not results:
        return {"tool_calls": [call("add", a=2, b=3)]}
    return {"text": f"The sum is {results[-1]['content']}."}

llm = ScriptedLLM(policy=policy)
msgs = [{"role": "user", "content": "2+3?"}]
r = llm(msgs)
print(r["tool_calls"])
msgs += [{"role": "assistant", "content": "", "tool_calls": r["tool_calls"]},
         {"role": "tool", "tool_call_id": "c1", "content": "5"}]
print(llm(msgs)["text"])
```

## Interview check

**Q: How do you unit-test agent code when the model is nondeterministic?**
> Replace the model with a scripted fake that returns fixed tool calls, and test the harness: the loop, tool dispatch, error handling, limits, memory. Separately, evaluate the real model statistically with an eval set.

**Q: What does the model actually return when it wants a tool?**
> A structured block, not free text: Anthropic returns `tool_use` content blocks with `id`, `name`, `input` and `stop_reason: "tool_use"`; OpenAI returns `tool_calls` with a function name and JSON-string arguments.

**Q: Who executes the tool?**
> Your code (for client tools). The model only requests the call. Server tools (such as provider-hosted web search or code execution) are the exception: the provider runs them.

**Q: What does a fake model fail to test?**
> Whether the real model picks the right tool, writes good arguments, or follows the prompt. That needs evals against the real model, ideally with many samples.

**Q: Why might a real OpenAI tool call crash your loop that a fake never would?**
> `arguments` is a JSON string the model generates; it can be malformed or violate the schema. Parse and validate, and return the error to the model instead of raising (or use strict structured outputs).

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
