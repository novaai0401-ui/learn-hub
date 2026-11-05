---
title: The agent loop from scratch
description: Build the core loop every agent framework hides - call the model, execute requested tools, append results, repeat until the model stops - and print a full trace.
minutes: 15
objectives:
  - Implement the agent loop in about 20 lines
  - Explain each message the loop appends and why
  - Read a trajectory trace
---

## Explain it like I'm 10

Under every agent framework there is one small loop. Ask the model what to do, do what it asked, tell it the result, and ask again, until the model says "I am done".

It is like a cook following a helper who reads the recipe. The helper says "chop the onions". The cook chops and says "done, here they are". The helper says "now fry them". This goes on until the helper says "serve it". The cook does the work; the helper only decides.

Tiny example: you ask "What is 12 times 3, plus 4?" Turn one, the model asks for the multiply tool with 12 and 3. Your code returns 36. Turn two, it asks for add with 36 and 4. Your code returns 40. Turn three, it says "The answer is 40" and asks for nothing, so the loop stops.

Words to know:
- Turn: one round of asking the model and getting its reply.
- Tool call: the model's request that your code run a named function with given inputs.
- Tool result: what the function returned, sent back to the model.
- Message list: the growing record of everything said so far.
- Trace: a printed log of each step so you can see what happened.

## The loop, in words

```text
messages = [system?, user goal]
loop:
    reply = model(messages, tools)          # think
    append assistant turn (text + tool calls)
    if no tool calls: return reply text     # model decided it is done
    for each tool call:                     # act
        result = run tool(args)             # (catch errors, see module 03)
        append tool result, linked by id    # observe
```

That is the whole of a ReAct-style agent. LangGraph's prebuilt agent, the OpenAI Agents SDK `Runner`,
the Claude Agent SDK and ADK all run this loop, adding limits, streaming, tracing, handoffs and
persistence around it.

## Implementation with a trace

```python run
def run_agent(llm, tools, goal, max_turns=8):
    messages = [{"role": "user", "content": goal}]
    for turn in range(1, max_turns + 1):
        reply = llm(messages, tools=list(tools))
        messages.append({"role": "assistant", "content": reply["text"], "tool_calls": reply["tool_calls"]})
        if not reply["tool_calls"]:
            print(f"turn {turn}: final -> {reply['text']}")
            return reply["text"], messages
        for tc in reply["tool_calls"]:
            result = tools[tc["name"]](**tc["args"])
            print(f"turn {turn}: {tc['name']}({tc['args']}) -> {result}")
            messages.append({"role": "tool", "tool_call_id": tc["id"], "content": json.dumps(result)})
    return "stopped: max turns", messages

ORDERS = {"A17": {"status": "shipped", "carrier": "DHL", "tracking": "DH123"}}
def get_order(order_id):
    return ORDERS.get(order_id, {"error": "not found"})
def track(carrier, tracking):
    return {"location": "Leipzig hub", "eta": "2 days"}

llm = ScriptedLLM([
    {"text": "Let me look up the order.", "tool_calls": [call("get_order", order_id="A17")]},
    {"tool_calls": [call("track", id="c2", carrier="DHL", tracking="DH123")]},
    {"text": "Order A17 shipped with DHL, now at the Leipzig hub, about 2 days away."},
])
answer, msgs = run_agent(llm, {"get_order": get_order, "track": track}, "Where is order A17?")
print("roles:", [m["role"] for m in msgs])
print("model calls:", llm.calls, "input tokens:", llm.input_tokens)
```

Things to notice:

* The assistant turn is appended **before** running tools, including its tool calls. APIs reject a
  tool result whose call is not in the preceding assistant turn.
* Tool results are **strings** (JSON-encoded here). Models read text; return compact, structured text.
* The second call's input includes the first call's output: the agent "remembers" through the message
  list. `input_tokens` grows each turn.
* The model said "Let me look up the order." alongside a tool call. Text and tool calls can coexist in
  one turn.

## Exercise: write the loop

Complete `run_agent` so that it returns the final text and the list of tool names called, in order.
Stop after `max_turns` model calls and return `"max turns"` if the model never finishes.

```python exercise id=loop
def run_agent(llm, tools, goal, max_turns=5):
    messages = [{"role": "user", "content": goal}]
    called = []
    # TODO: the loop
    return "max turns", called

def add(a, b): return a + b
def mul(a, b): return a * b
llm = ScriptedLLM([
    {"tool_calls": [call("add", a=2, b=3)]},
    {"tool_calls": [call("mul", id="c2", a=5, b=4)]},
    {"text": "(2+3)*4 = 20"},
])
print(run_agent(llm, {"add": add, "mul": mul}, "(2+3)*4?"))
forever = ScriptedLLM(policy=lambda m, t: {"tool_calls": [call("add", a=1, b=1)]})
print(run_agent(forever, {"add": add, "mul": mul}, "loop", max_turns=3))
```

```text expect id=loop
('(2+3)*4 = 20', ['add', 'mul'])
('max turns', ['add', 'add', 'add'])
```

```python solution id=loop
def run_agent(llm, tools, goal, max_turns=5):
    messages = [{"role": "user", "content": goal}]
    called = []
    for _ in range(max_turns):
        reply = llm(messages, tools=list(tools))
        messages.append({"role": "assistant", "content": reply["text"], "tool_calls": reply["tool_calls"]})
        if not reply["tool_calls"]:
            return reply["text"], called
        for tc in reply["tool_calls"]:
            called.append(tc["name"])
            out = tools[tc["name"]](**tc["args"])
            messages.append({"role": "tool", "tool_call_id": tc["id"], "content": json.dumps(out)})
    return "max turns", called

def add(a, b): return a + b
def mul(a, b): return a * b
llm = ScriptedLLM([
    {"tool_calls": [call("add", a=2, b=3)]},
    {"tool_calls": [call("mul", id="c2", a=5, b=4)]},
    {"text": "(2+3)*4 = 20"},
])
print(run_agent(llm, {"add": add, "mul": mul}, "(2+3)*4?"))
forever = ScriptedLLM(policy=lambda m, t: {"tool_calls": [call("add", a=1, b=1)]})
print(run_agent(forever, {"add": add, "mul": mul}, "loop", max_turns=3))
```

## Interview check

**Q: Write the agent loop on a whiteboard.**
> messages = [user]; loop up to N: reply = model(messages, tools); append assistant turn; if no tool calls return text; else run each tool, append a tool result with the matching id. Add error handling, limits and tracing around it.

**Q: Why append the assistant message before the tool results?**
> The API validates that each tool result references a tool call in the immediately preceding assistant turn. It is also the true history: the model asked, then the world answered.

**Q: How does the agent remember what it already did?**
> Through the message list re-sent on every call. The model is stateless between calls; the harness supplies all state.

**Q: Where is the "reasoning" in this loop?**
> Inside each model call: the model reads the whole history and decides the next action. Optional visible text or thinking blocks expose some of it; the loop itself is plain control flow.

**Q: What is missing from a 20-line loop before production?**
> Tool error handling, argument validation, max turns and token/cost budgets, timeouts and retries, streaming, tracing, persistence of state, permission checks and approvals for risky tools, and evaluation.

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
