---
title: Stop conditions and loop limits
description: How an agent ends - natural stop, a final-answer tool, max turns, token and cost budgets, repeated-call detection and wall-clock limits - and what to return when a guard fires.
minutes: 13
objectives:
  - List every way an agent loop should terminate
  - Implement repeated-call detection and a token budget
  - Return a useful partial result when a limit fires
---

## Explain it like I'm 10

An agent loop has to end somehow. Usually the model says it is finished, but sometimes it gets stuck repeating itself or wandering forever, so your code needs safety limits too.

Think of a child sent to look for a lost sock. Normally they come back saying "found it". But you also say "come back after ten minutes, or if you have checked the same drawer three times". Those rules stop the search going on forever.

Tiny example: the agent keeps calling search with "refund policy", and search keeps returning an empty list. Your code counts identical calls, and on the third one the repeat guard fires. The loop stops and returns "status: repeated" instead of pretending it found an answer. An agent that changes its words each time slips past that guard; a token budget catches it instead.

One trap: a reply cut off at its length limit is not "done".

Words to know:
- Stop condition: a rule that ends the loop.
- Natural stop: the model replies without asking for any tool.
- Final-answer tool: a special tool the model calls to hand in its answer in a fixed shape.
- Max turns: the largest number of rounds allowed.
- Budget: a limit on tokens, money or time for one run.
- Token: a small chunk of text that models count and charge by.
- Guard: a check in your code that stops the run when a limit is hit.

## Ways a loop ends

| Stop | Trigger | Notes |
|---|---|---|
| Natural | model replies with no tool calls (`stop_reason: "end_turn"`) | the happy path |
| Final-answer tool | model calls `final_answer(...)` / `submit(...)` | gives a **structured** final output; common in eval harnesses and the OpenAI Agents SDK `output_type` |
| Max turns | `turn > max_turns` | OpenAI Agents SDK raises `MaxTurnsExceeded`; LangGraph raises `GraphRecursionError` at `recursion_limit` |
| Token / cost budget | cumulative tokens or dollars | protects against slow, expensive loops |
| Repeated action | same tool + same args N times | the classic "agent loops forever" bug |
| No progress | state unchanged for N turns | harder: needs a progress signal (tests passing, new facts) |
| Wall clock | deadline exceeded | needed for user-facing latency SLOs |
| Output truncated | `stop_reason: "max_tokens"` | **not** done: the reply was cut off. Raise `max_tokens` or continue |
| Human / guardrail | approval denied, tripwire | covered in module 10 |

A limit firing is a **failure signal to log and evaluate**, not just an exception. Return what you have
(the partial answer, the last observations) with a reason, so the caller or a human can continue.

## Why agents loop

* A tool returns an error the model does not understand, so it retries the same call.
* A tool returns *nothing useful* (empty list) and the prompt says "keep searching until you find it".
* The tool result is truncated or missing, so the model never "sees" the answer.
* Two tools disagree and the model alternates between them.

The fix is usually in the **tool's output** (clear errors, "no results for X; try Y") and the prompt,
with guards as the safety net.

## A guarded loop

```python run
def guarded_agent(llm, tools, goal, max_turns=10, max_tokens=400, max_repeats=2):
    messages = [{"role": "user", "content": goal}]
    seen = {}
    for turn in range(1, max_turns + 1):
        if count_tokens(messages) > max_tokens:
            return {"status": "budget", "turn": turn}
        reply = llm(messages, tools=list(tools))
        messages.append({"role": "assistant", "content": reply["text"], "tool_calls": reply["tool_calls"]})
        if not reply["tool_calls"]:
            return {"status": "done", "turn": turn, "answer": reply["text"]}
        for tc in reply["tool_calls"]:
            key = (tc["name"], json.dumps(tc["args"], sort_keys=True))
            seen[key] = seen.get(key, 0) + 1
            if seen[key] > max_repeats:
                return {"status": "repeated", "turn": turn, "call": tc["name"]}
            out = tools[tc["name"]](**tc["args"])
            messages.append({"role": "tool", "tool_call_id": tc["id"], "content": json.dumps(out)})
    return {"status": "max_turns", "turn": max_turns}

def search(q):
    return []          # always empty: the trigger for a loop

stubborn = ScriptedLLM(policy=lambda m, t: {"tool_calls": [call("search", q="refund policy")]})
print(guarded_agent(stubborn, {"search": search}, "find the refund policy"))

wanderer = ScriptedLLM(policy=lambda m, t: {"tool_calls": [call("search", q="page " + str(len(m)))]})
print(guarded_agent(wanderer, {"search": search}, "find it", max_tokens=60))
```

The stubborn model is caught on its third identical call (`turn` 3). The wanderer varies its query, so
repeat detection misses it; the token budget catches it instead. You need several guards.

## Exercise: a final-answer tool

Make the loop also stop when the model calls the special tool `final_answer`, returning its `answer`
argument **without executing anything**. Keep the natural stop as well.

```python exercise id=final
def agent(llm, tools, goal, max_turns=5):
    messages = [{"role": "user", "content": goal}]
    for turn in range(1, max_turns + 1):
        reply = llm(messages, tools=list(tools) + ["final_answer"])
        messages.append({"role": "assistant", "content": reply["text"], "tool_calls": reply["tool_calls"]})
        if not reply["tool_calls"]:
            return ("text", turn, reply["text"])
        for tc in reply["tool_calls"]:
            # TODO: handle final_answer
            out = tools[tc["name"]](**tc["args"])
            messages.append({"role": "tool", "tool_call_id": tc["id"], "content": json.dumps(out)})
    return ("max_turns", max_turns, None)

def lookup(k): return {"capital_fr": "Paris"}[k]
a = ScriptedLLM([{"tool_calls": [call("lookup", k="capital_fr")]},
                 {"tool_calls": [call("final_answer", id="c2", answer={"city": "Paris"})]}])
print(agent(a, {"lookup": lookup}, "capital of France?"))
b = ScriptedLLM([{"text": "Paris"}])
print(agent(b, {"lookup": lookup}, "capital of France?"))
```

```text expect id=final
('final_answer', 2, {'city': 'Paris'})
('text', 1, 'Paris')
```

```python solution id=final
def agent(llm, tools, goal, max_turns=5):
    messages = [{"role": "user", "content": goal}]
    for turn in range(1, max_turns + 1):
        reply = llm(messages, tools=list(tools) + ["final_answer"])
        messages.append({"role": "assistant", "content": reply["text"], "tool_calls": reply["tool_calls"]})
        if not reply["tool_calls"]:
            return ("text", turn, reply["text"])
        for tc in reply["tool_calls"]:
            if tc["name"] == "final_answer":
                return ("final_answer", turn, tc["args"]["answer"])
            out = tools[tc["name"]](**tc["args"])
            messages.append({"role": "tool", "tool_call_id": tc["id"], "content": json.dumps(out)})
    return ("max_turns", max_turns, None)

def lookup(k): return {"capital_fr": "Paris"}[k]
a = ScriptedLLM([{"tool_calls": [call("lookup", k="capital_fr")]},
                 {"tool_calls": [call("final_answer", id="c2", answer={"city": "Paris"})]}])
print(agent(a, {"lookup": lookup}, "capital of France?"))
b = ScriptedLLM([{"text": "Paris"}])
print(agent(b, {"lookup": lookup}, "capital of France?"))
```

## Interview check

**Q: List the stop conditions you put on a production agent loop.**
> Natural end_turn or a final-answer tool; max turns; token and dollar budgets; repeated identical calls; no-progress detection; wall-clock deadline; guardrail or approval stops. Each returns a reason and partial state, and each firing is logged as an eval signal.

**Q: `stop_reason` is `max_tokens`. Is the agent done?**
> No. The output was truncated mid-reply (possibly mid tool call). Raise `max_tokens`, or append the partial reply and ask it to continue; never treat it as a final answer.

**Q: Why use a final-answer tool instead of plain text?**
> It gives a schema-validated, structured result and an unambiguous stop signal, and lets you require the agent to end only through it (tool_choice `any` / OpenAI `required`; on the newest Claude models, which reject forced tool_choice, enforce it in the harness by re-prompting when the model replies with plain text). Plain text is ambiguous: is it a question to the user or the answer?

**Q: Your agent repeats the same search forever. Root cause and fix?**
> Usually the tool output: empty or confusing results with a prompt that says keep trying. Fix the tool to say "no results for X; try a broader query or give up", tell the prompt when to stop, and keep a repeat detector and max turns as backstops.

**Q: What happens in LangGraph and the OpenAI Agents SDK when the limit hits?**
> LangGraph raises `GraphRecursionError` after `recursion_limit` super-steps (configurable per invoke). The OpenAI Agents SDK raises `MaxTurnsExceeded` after `max_turns` (default 10) in `Runner.run`. Catch them and return partial state.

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
