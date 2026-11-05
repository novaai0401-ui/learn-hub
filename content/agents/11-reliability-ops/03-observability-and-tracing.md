---
title: Observability and tracing for agents
description: Trace every run as a tree of spans - agent, model calls, tool calls - with OpenTelemetry GenAI semantic conventions, then read traces in LangSmith, Langfuse or any OTel backend to debug loops, wrong tools and cost.
minutes: 15
objectives:
  - Model an agent run as nested spans with GenAI attributes
  - Emit OTel-style spans from a from-scratch agent loop
  - Use traces to answer debugging and cost questions
---

## Explain it like I'm 10

When an agent does something strange, you need to see every step it took, how long each took, and how many tokens it used. Tracing records a run as a tree: the whole agent run at the top, with each model call and tool call as branches underneath. A shared naming standard means any tracing tool can read the tree.

It is like a family tree for one task. The grandparent card is "run the support agent". Its children are "chat with the model", "execute tool get_order", "chat with the model again". Each card says when it started and ended and how many tokens it used. Looking at the tree, you can spot an agent calling the same tool over and over.

Tiny example from the lesson's exercise: a run lasts 3000 ms. Two model calls take 900 ms and 800 ms, but the search tool takes 1200 ms and ended in an error. Adding up the model cards gives 1120 input tokens, and the slowest step is the tool, not the model.

Words to know:
- Observability: being able to understand what a system is doing from its records.
- Trace: the full record of one run.
- Span: one timed step inside a trace.
- OpenTelemetry: an open standard for recording traces.
- Semantic conventions: agreed names for trace fields, like gen_ai.usage.input_tokens.
- Backend: the service that stores and shows your traces, like LangSmith or Langfuse.

## Why logs are not enough

An agent run is a tree: one `invoke_agent` span containing several `chat` (model) spans and
`execute_tool` spans, maybe sub-agent subtrees. You need to see, per run: the exact prompts and
completions, which tool was called with which arguments, latency per step, tokens and cost, errors, and
the final outcome, linked by one trace id to the user request.

## OpenTelemetry GenAI semantic conventions

OpenTelemetry defines `gen_ai.*` conventions (still marked *development* status, so names can change;
the GenAI conventions now live in their own repository, `open-telemetry/semantic-conventions-genai`).
Key pieces (an in-process agent's `invoke_agent` span is INTERNAL and needs only `gen_ai.operation.name`;
a call to a remote agent service is a CLIENT span that also requires `gen_ai.provider.name`):

| Span (operation) | Name pattern | Attributes |
|---|---|---|
| model call | `chat {model}` | `gen_ai.operation.name="chat"`, `gen_ai.provider.name` (older: `gen_ai.system`), `gen_ai.request.model`, `gen_ai.response.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.response.finish_reasons` |
| agent | `invoke_agent {agent}` | `gen_ai.operation.name="invoke_agent"`, `gen_ai.agent.name`, `gen_ai.agent.id` |
| tool | `execute_tool {tool}` | `gen_ai.operation.name="execute_tool"`, `gen_ai.tool.name`, `gen_ai.tool.call.id` |

Prompt and completion content is opt-in (it can contain PII), recorded as events/attributes when
enabled. Instrumentation libraries (OpenLLMetry, OpenInference, the SDKs' own tracing) emit these;
backends include LangSmith, Langfuse, Arize Phoenix, Honeycomb, Datadog and Grafana. The OpenAI Agents
SDK traces by default to OpenAI's dashboard and supports custom processors; LangGraph/LangChain trace
to LangSmith with `LANGSMITH_TRACING=true`; Langfuse offers decorators (`@observe`) and OTel ingestion.

## A from-scratch tracer

```python run
import itertools

class Tracer:
    def __init__(self):
        self.spans, self._ids, self.stack, self.clock = [], itertools.count(1), [], 0
    def start(self, name, **attrs):
        span = {"id": next(self._ids), "parent": self.stack[-1]["id"] if self.stack else None,
                "name": name, "attrs": attrs, "start": self.clock, "status": "ok"}
        self.stack.append(span); self.spans.append(span)
        return span
    def end(self, duration, **attrs):
        span = self.stack.pop()
        self.clock += duration
        span["attrs"].update(attrs); span["end"] = self.clock
        return span

tr = Tracer()
llm = ScriptedLLM([{"tool_calls": [call("get_order", "c1", order_id="A17")]}, {"text": "Shipped."}], name="claude-opus-5-5")
tools = {"get_order": lambda order_id: {"status": "shipped"}}

tr.start("invoke_agent support", **{"gen_ai.operation.name": "invoke_agent", "gen_ai.agent.name": "support"})
messages = [{"role": "user", "content": "Where is A17?"}]
while True:
    before_in, before_out = llm.input_tokens, llm.output_tokens
    tr.start(f"chat {llm.name}", **{"gen_ai.operation.name": "chat", "gen_ai.request.model": llm.name})
    r = llm(messages)
    tr.end(800, **{"gen_ai.usage.input_tokens": llm.input_tokens - before_in,
                   "gen_ai.usage.output_tokens": llm.output_tokens - before_out})
    messages.append({"role": "assistant", "content": r["text"], "tool_calls": r["tool_calls"]})
    if not r["tool_calls"]:
        break
    for tc in r["tool_calls"]:
        tr.start(f"execute_tool {tc['name']}", **{"gen_ai.operation.name": "execute_tool",
                 "gen_ai.tool.name": tc["name"], "gen_ai.tool.call.id": tc["id"]})
        out = tools[tc["name"]](**tc["args"])
        tr.end(120)
        messages.append({"role": "tool", "tool_call_id": tc["id"], "content": json.dumps(out)})
tr.end(5)

for s in tr.spans:
    depth = 0 if s["parent"] is None else 1
    print("  " * depth + f"{s['name']} [{s['start']}-{s['end']}ms]", {k: v for k, v in s["attrs"].items() if "usage" in k})
```

## Real instrumentation

```python
from opentelemetry import trace
tracer = trace.get_tracer("support-agent")

with tracer.start_as_current_span("invoke_agent support") as agent_span:
    agent_span.set_attribute("gen_ai.operation.name", "invoke_agent")
    with tracer.start_as_current_span(f"chat {MODEL}") as span:
        resp = client.messages.create(model=MODEL, ...)
        span.set_attribute("gen_ai.usage.input_tokens", resp.usage.input_tokens)
        span.set_attribute("gen_ai.usage.output_tokens", resp.usage.output_tokens)
        span.set_attribute("gen_ai.response.finish_reasons", [resp.stop_reason])
```

## What to look at

* **Loops**: the same `execute_tool` name and arguments repeating under one agent span.
* **Wrong tool**: the chat span before it (what did the model see? was the right tool even offered?).
* **Latency**: which spans dominate; sequential tool calls that could be parallel.
* **Cost**: sum `gen_ai.usage.*` per run, per user, per feature; spot context bloat (input tokens rising each turn).
* **Quality**: attach eval scores and user feedback to traces; sample production traces into eval sets.

## Exercise: summarise a trace

Write `summarise(spans)` returning a dict with `input_tokens` and `output_tokens` (sums over chat
spans), `tool_calls` (count of execute_tool spans), `tool_errors` (execute_tool spans with
status `"error"`), and `slowest` (the name of the span with the largest `end - start`, ignoring the
root, ties by first).

```python exercise id=trace
spans = [
    {"name": "invoke_agent a", "parent": None, "start": 0, "end": 3000, "status": "ok", "attrs": {"gen_ai.operation.name": "invoke_agent"}},
    {"name": "chat m", "parent": 1, "start": 0, "end": 900, "status": "ok", "attrs": {"gen_ai.operation.name": "chat", "gen_ai.usage.input_tokens": 500, "gen_ai.usage.output_tokens": 40}},
    {"name": "execute_tool search", "parent": 1, "start": 900, "end": 2100, "status": "error", "attrs": {"gen_ai.operation.name": "execute_tool"}},
    {"name": "chat m", "parent": 1, "start": 2100, "end": 2900, "status": "ok", "attrs": {"gen_ai.operation.name": "chat", "gen_ai.usage.input_tokens": 620, "gen_ai.usage.output_tokens": 55}},
]

def summarise(spans):
    # TODO
    return {}

print(summarise(spans))
```

```text expect id=trace
{'input_tokens': 1120, 'output_tokens': 95, 'tool_calls': 1, 'tool_errors': 1, 'slowest': 'execute_tool search'}
```

```python solution id=trace
spans = [
    {"name": "invoke_agent a", "parent": None, "start": 0, "end": 3000, "status": "ok", "attrs": {"gen_ai.operation.name": "invoke_agent"}},
    {"name": "chat m", "parent": 1, "start": 0, "end": 900, "status": "ok", "attrs": {"gen_ai.operation.name": "chat", "gen_ai.usage.input_tokens": 500, "gen_ai.usage.output_tokens": 40}},
    {"name": "execute_tool search", "parent": 1, "start": 900, "end": 2100, "status": "error", "attrs": {"gen_ai.operation.name": "execute_tool"}},
    {"name": "chat m", "parent": 1, "start": 2100, "end": 2900, "status": "ok", "attrs": {"gen_ai.operation.name": "chat", "gen_ai.usage.input_tokens": 620, "gen_ai.usage.output_tokens": 55}},
]

def summarise(spans):
    op = lambda s: s["attrs"].get("gen_ai.operation.name")
    chats = [s for s in spans if op(s) == "chat"]
    tools = [s for s in spans if op(s) == "execute_tool"]
    children = [s for s in spans if s["parent"] is not None]
    slowest = max(children, key=lambda s: s["end"] - s["start"])
    return {"input_tokens": sum(s["attrs"]["gen_ai.usage.input_tokens"] for s in chats),
            "output_tokens": sum(s["attrs"]["gen_ai.usage.output_tokens"] for s in chats),
            "tool_calls": len(tools),
            "tool_errors": sum(s["status"] == "error" for s in tools),
            "slowest": slowest["name"]}

print(summarise(spans))
```

## Interview check

**Q: How do you trace an agent?**
> One trace per run: a root agent span with child spans for each model call and tool call (and nested sub-agent spans), carrying model, token usage, finish reason, tool name and call id, errors and latency, using OpenTelemetry GenAI conventions so any backend can read it.

**Q: What are the OTel GenAI conventions?**
> Standard span names and `gen_ai.*` attributes for model calls (`chat`), agent invocations (`invoke_agent`), and tool executions (`execute_tool`), including `gen_ai.request.model` and `gen_ai.usage.input_tokens`/`output_tokens`. They are still in development status, so pin a version.

**Q: Should you log full prompts and completions?**
> In dev and for sampled production traces, yes, they are essential for debugging, but they contain PII and secrets: make content capture opt-in, redact, restrict access and set retention.

**Q: LangSmith vs Langfuse?**
> Both trace LLM apps and agents, host datasets and evals and score traces. LangSmith is LangChain's commercial platform with deep LangGraph integration; Langfuse is open source (self-hostable) with SDK decorators and OTel ingestion. Either works with any framework through OTel.

**Q: A user says "the bot was slow and wrong". How do traces help?**
> Find their trace by request id; read the span tree to see which model call or tool was slow, what context the model had when it chose the wrong tool, and whether a tool error was swallowed. Then add the case to the eval set.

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
