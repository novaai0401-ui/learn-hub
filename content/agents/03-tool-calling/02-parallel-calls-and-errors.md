---
title: Parallel tool calls, tool results and errors
description: A model may request several tools in one turn. Run them concurrently, return every result matched by id in one message, and turn exceptions, timeouts and bad output into results the model can act on.
minutes: 15
objectives:
  - Execute parallel tool calls concurrently and pair results by id
  - Report tool failures with is_error instead of crashing
  - Shape tool results (size, truncation, structure) for the model
---

## Explain it like I'm 10

Sometimes a model asks for several tools in one go, like checking the weather in three cities. Your code can run them at the same time, then send back every answer, each labelled with which request it belongs to. If a tool breaks, you send back a clear error message instead of crashing.

Imagine a teacher sending three pupils to fetch a ruler, chalk and a map. They go at the same time, not one after another. Each comes back and says what they fetched. If one says "the map cupboard was locked", the teacher can decide what to do next.

Tiny example: requests 1, 2 and 3 ask for weather in Goa, Pune and Leh. Goa says 30 degrees, Pune 25, and Leh times out. You return three results: 30, 25, and "error: timed out, try again later".

Words to know:
- Parallel tool calls: several tool requests in a single model reply.
- Concurrently: running at the same time instead of waiting for each one.
- Call id: the label that matches each result to its request.
- Timeout: giving up on a task that takes too long.
- Observation: anything the model gets to read back, including an error.
- Truncate: cut a long result short, with a note saying it was cut.

## Parallel tool use

Modern models can return **several tool calls in one assistant turn** ("weather in Paris *and*
Oslo"). Rules that apply on both major APIs:

1. Every call in the turn needs a result, linked by id (`tool_use_id` / `tool_call_id`). Missing one is
   an API error on the next request.
2. Results for one turn go back together (Anthropic: all `tool_result` blocks in **one** user message;
   splitting them across messages also teaches the model to stop making parallel calls).
3. Independent calls can run **concurrently** in your harness; latency becomes the slowest call, not
   the sum.
4. You can turn it off: Anthropic `tool_choice: {"type": "auto", "disable_parallel_tool_use": true}`,
   OpenAI `parallel_tool_calls=False`. Do this when calls have ordering dependencies or side effects.

```python run
import asyncio

LATENCY = {"weather": 3, "fx_rate": 5, "news": 2}   # pretend seconds

async def run_tool(tc):
    await asyncio.sleep(0)                          # yield to the loop (real I/O would await here)
    if tc["name"] == "weather":
        return {"city": tc["args"]["city"], "temp_c": {"Paris": 18, "Oslo": 4}[tc["args"]["city"]]}
    if tc["name"] == "fx_rate":
        return {"pair": "EURNOK", "rate": 11.7}
    raise ValueError("unknown tool")

calls = [call("weather", "t1", city="Paris"), call("weather", "t2", city="Oslo"), call("fx_rate", "t3")]

async def main():
    results = await asyncio.gather(*(run_tool(tc) for tc in calls))
    for tc, r in zip(calls, results):          # gather preserves input order -> pair by position, send by id
        print(tc["id"], json.dumps(r))

asyncio.run(main())
print("sequential latency:", sum(LATENCY[c["name"]] for c in calls), "s")
print("parallel latency:  ", max(LATENCY[c["name"]] for c in calls), "s")
```

## Errors are observations

Tool failures are normal: timeouts, 404s, rate limits, validation errors. The model can often recover
(retry with other args, try another tool, ask the user) **if it sees a clear message**.

| Failure | What to return |
|---|---|
| Bad arguments | `is_error`, which argument, what is allowed |
| Not found | not an error per se: "no order A99 for this customer" plus a hint |
| Transient (timeout, 503) | retry in the harness first (module 11); after retries, `is_error` with "temporarily unavailable" |
| Permission denied | `is_error`, "not allowed", and do **not** hint at how to get around it |
| Bug in your tool | `is_error` with a short type + message; log the stack trace, do not send it |

```python
# Anthropic shape
{"type": "tool_result", "tool_use_id": "toolu_01", "is_error": True,
 "content": "ValidationError: 'date' must be YYYY-MM-DD, got '12/03'"}
```

With `asyncio.gather(..., return_exceptions=True)`, one failing call does not cancel the others; you
convert each exception into an error result.

## Shaping results

* **Size**: a 2 MB JSON dump wastes context and buries the answer. Return the fields the model needs,
  paginate, and **truncate with a note** ("showing 20 of 340; refine the query"). Claude Code, for
  example, caps tool output size.
* **Format**: compact JSON or short text. Include ids the model will need for follow-up calls.
* **Determinism**: sort lists so traces and caches are stable.

## Exercise: robust parallel execution

Write `execute(calls)` that runs every call with `asyncio.gather(..., return_exceptions=True)` and
returns a list of result dicts **in call order**: `{"tool_use_id", "content", "is_error"}`. Success:
`content = json.dumps(value)`. Exception: `content = f"{type(e).__name__}: {e}"`. Truncate any content
longer than 40 characters to its first 40 characters plus `"...[truncated]"`.

```python exercise id=parallel
import asyncio

async def lookup(sku):
    await asyncio.sleep(0)
    if sku == "BAD":
        raise KeyError("no such sku BAD")
    return {"sku": sku, "stock": 3}

async def history(sku):
    await asyncio.sleep(0)
    return [f"event{i}" for i in range(10)]

TOOLS = {"lookup": lookup, "history": history}

async def execute(calls):
    # TODO
    return []

calls = [call("lookup", "a", sku="X1"), call("lookup", "b", sku="BAD"), call("history", "c", sku="X1")]
for r in asyncio.run(execute(calls)):
    print(r)
```

```text expect id=parallel
{'tool_use_id': 'a', 'content': '{"sku": "X1", "stock": 3}', 'is_error': False}
{'tool_use_id': 'b', 'content': "KeyError: 'no such sku BAD'", 'is_error': True}
{'tool_use_id': 'c', 'content': '["event0", "event1", "event2", "event3",...[truncated]', 'is_error': False}
```

```python solution id=parallel
import asyncio

async def lookup(sku):
    await asyncio.sleep(0)
    if sku == "BAD":
        raise KeyError("no such sku BAD")
    return {"sku": sku, "stock": 3}

async def history(sku):
    await asyncio.sleep(0)
    return [f"event{i}" for i in range(10)]

TOOLS = {"lookup": lookup, "history": history}

async def execute(calls):
    outs = await asyncio.gather(*(TOOLS[c["name"]](**c["args"]) for c in calls), return_exceptions=True)
    results = []
    for c, o in zip(calls, outs):
        if isinstance(o, Exception):
            content, err = f"{type(o).__name__}: {o}", True
        else:
            content, err = json.dumps(o), False
        if len(content) > 40:
            content = content[:40] + "...[truncated]"
        results.append({"tool_use_id": c["id"], "content": content, "is_error": err})
    return results

calls = [call("lookup", "a", sku="X1"), call("lookup", "b", sku="BAD"), call("history", "c", sku="X1")]
for r in asyncio.run(execute(calls)):
    print(r)
```

`str(KeyError("x"))` includes the quotes (`'x'`), which is why the second line shows them.

## Interview check

**Q: The model returns three tool calls in one turn. What must your harness do?**
> Execute all three (concurrently if independent), then send back three results, each with the matching id, together in the next message. Missing or mismatched ids cause an API error.

**Q: When do you disable parallel tool calls?**
> When calls depend on each other's output, when they have side effects whose order matters (create then update), or when a downstream system cannot handle concurrent writes.

**Q: A tool throws. Do you raise or return?**
> Return it as an error result (`is_error: true`) with a short actionable message, after harness-level retries for transient errors. The model can then adapt. Raise only for harness bugs or security violations.

**Q: Your tool returns 5,000 rows. What goes wrong and what do you do?**
> Context blows up, cost and latency rise, the model loses the answer in the middle. Return a filtered, paginated, truncated result with a note about how to refine, and keep full data outside the context (a file or handle the agent can query).

**Q: How does `asyncio.gather` help and what is the catch?**
> It runs awaitables concurrently and preserves order. Without `return_exceptions=True`, the first exception propagates and you lose the other results; with it, exceptions come back as values to convert into error results.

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
