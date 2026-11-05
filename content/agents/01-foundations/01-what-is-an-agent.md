---
title: What an agent is
description: An agent is an LLM using tools in a loop, with memory, until it decides the task is done. How that differs from a workflow, and the spectrum of autonomy in between.
minutes: 14
objectives:
  - Define an agent precisely as LLM + tools + loop + memory
  - Distinguish workflows (code decides the path) from agents (the model decides)
  - Place a system on the autonomy spectrum and justify it
---

## Explain it like I'm 10

A chatbot can only talk. An agent is a computer helper that can also do things: it picks a tool, looks at what happened, and keeps going until it thinks the job is finished.

Picture asking a friend to find the cheapest pizza. A chatbot friend just guesses. An agent friend phones shop one, writes the price down, phones shop two, compares, and only then tells you. A workflow is different: there your mum wrote the exact list of shops to call in order, so the friend never chooses.

Tiny example: "Is it raining in Pune?" The agent decides to use a weather tool, reads "rain, 22 degrees", then answers "Yes, take an umbrella."

Words to know:
- LLM: a language model, the program that reads text and writes the next words.
- Tool: a function the model is allowed to ask your code to run, like search or a calculator.
- Loop: ask the model, run the tool it wanted, show it the result, ask again.
- Memory or state: the notes that carry over from one step to the next.
- Workflow: a fixed path written in code, where your code, not the model, picks the next step.
- Autonomy: how much the model is allowed to decide on its own.

## The one-line definition

> An **agent** is a system in which a language model **chooses actions** (usually tool calls), observes
> their results, and repeats **in a loop** until it decides the goal is met, carrying **state/memory**
> between steps.

Four parts, and each one is something an interviewer will poke at:

| Part | What it is | Without it you have |
|---|---|---|
| **LLM** (the policy) | decides the next step from the current context | a script |
| **Tools** | functions with schemas the model may call: search, SQL, code execution, APIs | a chatbot that can only talk |
| **Loop** | call model, run the tools it asked for, append results, call again | a single tool call ("function calling") |
| **Memory / state** | the growing message list, plus anything persisted (notes, vector store, DB) | an agent that forgets every step |

Anthropic's "Building effective agents" draws the line that matters most in design reviews:

* **Workflow**: LLMs and tools orchestrated through **predefined code paths**. *Your code* decides what
  happens next. Predictable, testable, cheaper.
* **Agent**: the LLM **dynamically directs its own process and tool usage**. *The model* decides what
  happens next and when to stop. Flexible for open-ended tasks, but costlier, slower and harder to test.

Both are "agentic systems". Most production wins are workflows with one or two agentic steps.

## The spectrum of autonomy

| Level | Who chooses the next step | Example |
|---|---|---|
| 0. Single LLM call | nobody (one shot) | summarize this ticket |
| 1. Chain / workflow | code, fixed order | extract, then translate, then format |
| 2. Router | model picks one branch, code runs it | classify ticket, send to the billing prompt |
| 3. Tool-calling agent | model picks tools in a loop, bounded by max turns | support bot that looks up orders and issues refunds |
| 4. Autonomous / multi-agent | model plans, spawns sub-agents, runs for hours | coding agent fixing an issue end to end |

Every step up buys flexibility and costs predictability. A senior answer always says *which level* the
problem needs and *why not the one above it*.

## Seeing the difference in code

Both programs answer "What is the weather in Paris in Fahrenheit?" with the same two tools. The
workflow hard-codes the order. The agent lets the (scripted) model decide. `ScriptedLLM` and `call` are
this track's deterministic fake model, explained in lesson 03; they are loaded for you.

```python run
def get_weather(city):        # tool 1
    return {"Paris": 18, "Oslo": 4}[city]

def c_to_f(c):                # tool 2
    return round(c * 9 / 5 + 32, 1)

TOOLS = {"get_weather": get_weather, "c_to_f": c_to_f}

# --- Workflow: code decides the path ---
def workflow(city):
    c = get_weather(city)
    return f"{city}: {c_to_f(c)}F"

print("workflow ->", workflow("Paris"))

# --- Agent: the model decides the path ---
llm = ScriptedLLM([
    {"tool_calls": [call("get_weather", city="Paris")]},
    {"tool_calls": [call("c_to_f", c=18)]},
    {"text": "Paris is 64.4F right now."},
])

messages = [{"role": "user", "content": "Weather in Paris in Fahrenheit?"}]
while True:
    reply = llm(messages, tools=list(TOOLS))
    messages.append({"role": "assistant", "content": reply["text"], "tool_calls": reply["tool_calls"]})
    if not reply["tool_calls"]:           # the model chose to stop
        break
    for tc in reply["tool_calls"]:
        out = TOOLS[tc["name"]](**tc["args"])
        print("  agent ran", tc["name"], tc["args"], "->", out)
        messages.append({"role": "tool", "tool_call_id": tc["id"], "content": str(out)})

print("agent    ->", messages[-1]["content"], f"({llm.calls} model calls)")
```

The workflow made zero model calls and is trivially testable. The agent made three, but could have
handled "weather in Oslo, and is it colder than Paris?" without new code. That is the whole trade.

## Exercise: classify systems on the spectrum

Return the autonomy level (0 to 4 from the table) for each system description.

```python exercise id=levels
systems = {
    "one prompt that writes a product description": None,
    "code calls extract() then translate() then format()": None,
    "model classifies a ticket, code runs the matching handler": None,
    "model calls lookup_order and refund tools in a loop, max 10 turns": None,
    "planner spawns sub-agents that run for hours on a codebase": None,
}
# TODO: fill each None with 0, 1, 2, 3 or 4
for k, v in systems.items():
    print(v, "-", k)
```

```text expect id=levels
0 - one prompt that writes a product description
1 - code calls extract() then translate() then format()
2 - model classifies a ticket, code runs the matching handler
3 - model calls lookup_order and refund tools in a loop, max 10 turns
4 - planner spawns sub-agents that run for hours on a codebase
```

```python solution id=levels
systems = {
    "one prompt that writes a product description": 0,
    "code calls extract() then translate() then format()": 1,
    "model classifies a ticket, code runs the matching handler": 2,
    "model calls lookup_order and refund tools in a loop, max 10 turns": 3,
    "planner spawns sub-agents that run for hours on a codebase": 4,
}
for k, v in systems.items():
    print(v, "-", k)
```

## Interview check

**Q: Define an AI agent in one sentence.**
> An LLM that chooses actions (tool calls) in a loop, observing each result and carrying state, until it decides the goal is reached. The model, not your code, controls the control flow.

**Q: Agent vs workflow: what is the real distinguishing property?**
> Who decides the next step. In a workflow the path is fixed in code (even if LLMs run inside each step). In an agent the model picks the next tool and the stopping point at runtime. That single property drives cost, latency, testability and risk.

**Q: Is "function calling" an agent?**
> Not by itself. One function call is a structured output. It becomes an agent when you put it in a loop that feeds results back and lets the model call again or stop.

**Q: A PM asks for "an agent" to generate weekly reports from three fixed queries. What do you build?**
> A workflow: run the three queries in code, then one LLM call to write the report. The path is known, so an agent only adds cost, latency and nondeterminism. Use an agent when the steps cannot be enumerated ahead of time.

**Q: Where does memory live in a basic agent?**
> In the message list (the context window) that grows each turn: user input, assistant turns, tool calls and tool results. Anything beyond that, such as summaries, a vector store or a database of past episodes, is long-term memory you build yourself.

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
