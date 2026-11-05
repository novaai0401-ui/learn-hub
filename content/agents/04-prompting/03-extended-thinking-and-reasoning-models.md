---
title: Extended thinking and reasoning models
description: Reasoning models think before answering. How thinking works in the Anthropic API today (adaptive thinking and effort, the legacy budget_tokens mode, interleaved thinking, preserving thinking blocks across tool calls), OpenAI reasoning effort, and how prompting changes.
minutes: 14
objectives:
  - Configure extended thinking and reasoning effort correctly
  - Preserve thinking blocks in a tool-use loop
  - Decide when a reasoning model is worth its cost in an agent
---

## Explain it like I'm 10

Some newer models are built to think quietly before they answer. You can let them think more for hard problems and less for easy ones. Thinking costs money and time, so it is a dial you turn on purpose.

It is like a chess player who is allowed to think before each move. For a simple move they think a moment; for a tricky one they think longer. You can say "think a lot" or "think a little". And if they pause halfway to look something up, they need their earlier thoughts handed back unchanged to carry on.

Tiny example: an easy question like "capital of France?" needs almost no thinking. A puzzle with five clues gets a high effort setting, uses more thinking tokens, and costs more but is more often right.

Words to know:
- Reasoning model: a model trained to think through steps before replying.
- Extended thinking: the model's private working-out, returned as thinking blocks.
- Effort: a setting for how hard the model should think.
- Budget tokens: an older setting that capped how many tokens thinking could use.
- Interleaved thinking: thinking between tool calls, not only at the start.
- Thinking block: a piece of the reply holding the model's working-out, which must be sent back unchanged.

## What changes with reasoning models

Reasoning models (Claude with extended thinking, OpenAI o-series and GPT-5-class models with reasoning
effort, Gemini thinking models) are trained with reinforcement learning to produce a long internal
chain of thought before the visible answer. For agents this means:

* Fewer explicit "think step by step" instructions are needed; give **goals and constraints**, not a
  script of reasoning steps.
* Better **planning and tool selection** on hard tasks, at higher latency and token cost.
* **Interleaved thinking**: the model can think *between* tool calls (after reading a result), not just
  once at the start. With **adaptive thinking** (Claude 4.6 and later) this is automatic, with no header.
  The beta header `interleaved-thinking-2025-05-14` was only needed for the older manual
  `budget_tokens` mode on Claude 4 / 4.5 models.

## Anthropic thinking: adaptive (current) and budget_tokens (legacy)

The API changed shape in 2025-2026, and interviewers notice stale answers.

**Current models (Claude 4.6 and later, e.g. `claude-opus-5-5`, `claude-sonnet-5-5`)** use
**adaptive thinking**: the model decides when and how much to think, and you steer depth with
**effort** (`low`, `medium`, `high`, `xhigh`, `max`) inside `output_config`:

```python
resp = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=16000,
    thinking={"type": "adaptive", "display": "summarized"},  # display defaults to "omitted" on the newest models
    output_config={"effort": "high"},                       # Opus 5.5 defaults to "medium"
    tools=tools,                                            # tool_choice auto; forced any/tool is a 400 on Opus 5.5
    messages=messages,
)
# resp.content: [{"type": "thinking", "thinking": "...", "signature": "..."},
#                {"type": "tool_use", ...}]
```

**Legacy models (Claude Sonnet 4.5, Haiku 4.5 and older)** use a fixed budget:

```python
thinking={"type": "enabled", "budget_tokens": 8000}   # >= 1024 and < max_tokens
```

`budget_tokens` is deprecated on Opus/Sonnet 4.6 and **rejected with a 400** on Opus 4.7 and later
(including Opus 5.5 and Sonnet 5.5). On Opus 5.5 thinking cannot be turned off at all; lower the effort
instead.

Rules that bite in agent loops:

1. Thinking tokens are billed as **output** tokens, whatever is displayed. On the newest models the
   default `display` is `"omitted"` (empty thinking text); `"summarized"` returns a summary. You never get
   the raw chain of thought, but you pay for all of it.
2. During a tool-use cycle you must pass the **thinking blocks back unchanged** (with their signatures)
   in the assistant message, or the request fails. Easiest: append `resp.content` whole. Newer models also
   bind thinking blocks to the model and the conversation, so keep history append-only (do not edit
   earlier turns).
3. `tool_choice`: with thinking enabled only `auto` or `none` work. On Claude Opus 5.5, Sonnet 5.5 and
   Fable 5.1 forced `any` / `tool` is rejected outright; use `auto` plus a prompt instruction naming the
   tool, `strict: true` tools, or structured outputs.
4. Changing thinking or effort parameters mid-conversation invalidates message-level prompt cache
   breakpoints.
5. Legacy budget mode only: `budget_tokens` must be at least 1024 and below `max_tokens`.

OpenAI reasoning models take `reasoning={"effort": "low" | "medium" | "high"}` in the Responses API (some
models also accept `"minimal"`); reasoning tokens are hidden but billed, and the Responses API can carry
encrypted reasoning items between turns.

## Thinking as a budget dial

```python run
# A toy: accuracy rises with thinking budget but with diminishing returns; latency rises linearly.
import math
for budget in (0, 1024, 4096, 16384):
    acc = 0.55 + 0.35 * (1 - math.exp(-budget / 4000))
    latency = 1.5 + budget / 400            # pretend 400 thinking tokens/s
    print(f"budget={budget:6d}  accuracy~{acc:.3f}  latency~{latency:5.1f}s")
```

The numbers are invented, but the shape is what teams measure: route easy turns to low effort and hard
planning turns to high effort (model routing, module 11).

## Exercise: build a valid legacy thinking request

This is the **legacy** `budget_tokens` mode (Sonnet 4.5 / Haiku 4.5 and older), still common in
existing code. Write `thinking_request(max_tokens, budget, tool_choice)` returning the kwargs dict, or raise
`ValueError` with the exact messages below. Checks in order: budget below 1024 ->
`"budget_tokens must be >= 1024"`; budget not below max_tokens -> `"budget_tokens must be < max_tokens"`;
tool_choice not in `("auto", "none")` -> `"tool_choice must be auto or none with thinking"`.

```python exercise id=thinking
def thinking_request(max_tokens, budget, tool_choice="auto"):
    # TODO
    return {}

for args in [(16000, 8000, "auto"), (4000, 512, "auto"), (4000, 4000, "auto"), (16000, 2048, "any")]:
    try:
        print(thinking_request(*args))
    except ValueError as e:
        print("ValueError:", e)
```

```text expect id=thinking
{'max_tokens': 16000, 'thinking': {'type': 'enabled', 'budget_tokens': 8000}, 'tool_choice': {'type': 'auto'}}
ValueError: budget_tokens must be >= 1024
ValueError: budget_tokens must be < max_tokens
ValueError: tool_choice must be auto or none with thinking
```

```python solution id=thinking
def thinking_request(max_tokens, budget, tool_choice="auto"):
    if budget < 1024:
        raise ValueError("budget_tokens must be >= 1024")
    if budget >= max_tokens:
        raise ValueError("budget_tokens must be < max_tokens")
    if tool_choice not in ("auto", "none"):
        raise ValueError("tool_choice must be auto or none with thinking")
    return {"max_tokens": max_tokens, "thinking": {"type": "enabled", "budget_tokens": budget},
            "tool_choice": {"type": tool_choice}}

for args in [(16000, 8000, "auto"), (4000, 512, "auto"), (4000, 4000, "auto"), (16000, 2048, "any")]:
    try:
        print(thinking_request(*args))
    except ValueError as e:
        print("ValueError:", e)
```

## Exercise: validate a request for the model it targets

A harness that routes between models must build a valid request for each one. Write
`build(model, effort, tool_choice)` from the rules below, raising `ValueError` with the exact messages.
Checks in order:

1. effort given but not in the family's allowed set -> `"effort <e> not supported on <model>"`
   (the legacy family allows no effort at all);
2. tool_choice `any` or `tool` -> `"forced tool_choice not supported on <model>"` (with thinking on,
   no family here accepts it).

Return `{"thinking": ..., "tool_choice": {"type": tool_choice}}`, plus `"output_config": {"effort": e}`
when an effort is given.

| `RULES` key | Stands for | thinking sent | efforts |
|---|---|---|---|
| `legacy` | Sonnet 4.5 | `{"type": "enabled", "budget_tokens": 4096}` | none |
| `adaptive` | Opus / Sonnet 4.6 | `{"type": "adaptive"}` | low, medium, high, max |
| `current` | Opus 5.5 | `{"type": "adaptive"}` | low, medium, high, xhigh, max |

```python exercise id=routing
RULES = {
    "legacy": {"thinking": {"type": "enabled", "budget_tokens": 4096}, "efforts": set()},
    "adaptive": {"thinking": {"type": "adaptive"}, "efforts": {"low", "medium", "high", "max"}},
    "current": {"thinking": {"type": "adaptive"}, "efforts": {"low", "medium", "high", "xhigh", "max"}},
}

def build(model, effort=None, tool_choice="auto"):
    # TODO
    return {}

for args in [("current", "xhigh", "auto"), ("adaptive", "xhigh", "auto"), ("legacy", None, "none"),
             ("legacy", "high", "auto"), ("current", "low", "tool")]:
    try:
        print(build(*args))
    except ValueError as e:
        print("ValueError:", e)
```

```text expect id=routing
{'thinking': {'type': 'adaptive'}, 'tool_choice': {'type': 'auto'}, 'output_config': {'effort': 'xhigh'}}
ValueError: effort xhigh not supported on adaptive
{'thinking': {'type': 'enabled', 'budget_tokens': 4096}, 'tool_choice': {'type': 'none'}}
ValueError: effort high not supported on legacy
ValueError: forced tool_choice not supported on current
```

```python solution id=routing
RULES = {
    "legacy": {"thinking": {"type": "enabled", "budget_tokens": 4096}, "efforts": set()},
    "adaptive": {"thinking": {"type": "adaptive"}, "efforts": {"low", "medium", "high", "max"}},
    "current": {"thinking": {"type": "adaptive"}, "efforts": {"low", "medium", "high", "xhigh", "max"}},
}

def build(model, effort=None, tool_choice="auto"):
    rule = RULES[model]
    if effort is not None and effort not in rule["efforts"]:
        raise ValueError(f"effort {effort} not supported on {model}")
    if tool_choice in ("any", "tool"):
        raise ValueError(f"forced tool_choice not supported on {model}")
    req = {"thinking": dict(rule["thinking"]), "tool_choice": {"type": tool_choice}}
    if effort is not None:
        req["output_config"] = {"effort": effort}
    return req

for args in [("current", "xhigh", "auto"), ("adaptive", "xhigh", "auto"), ("legacy", None, "none"),
             ("legacy", "high", "auto"), ("current", "low", "tool")]:
    try:
        print(build(*args))
    except ValueError as e:
        print("ValueError:", e)
```

The table simplifies the real per-model rules (Opus 5, for example, lets you disable thinking at effort
`high` or below). In a real gateway keep such rules in one tested place, refreshed from the Models API
and the migration guides.

## Interview check

**Q: How does prompting change for reasoning models?**
> Less prescriptive step-by-step instructions, more clear goals, constraints and success criteria. Over-specifying the reasoning can hurt. Still give tool policies and output formats.

**Q: Your Claude tool loop fails after enabling thinking. Likely cause?**
> The assistant message was rebuilt from text and tool_use only, dropping the thinking blocks and signatures. Pass the full `content` back unchanged during the tool-use cycle. Also check `tool_choice` is auto or none, and that you are not sending `budget_tokens` to a model that only accepts adaptive thinking (a 400 on Opus 4.7 and later).

**Q: What is interleaved thinking and why does it matter for agents?**
> Thinking between tool calls, after observing results, so the model can reason about each observation before the next action. Without it, thinking happens once per assistant turn at the start. Adaptive thinking turns it on automatically; only the legacy budget mode needed the `interleaved-thinking-2025-05-14` beta header.

**Q: How is thinking billed?**
> As output tokens, including the full thinking even when the API returns a summary. Budget it like any other cost, and measure accuracy gain per dollar.

**Q: When do you not use a reasoning model in an agent?**
> Latency-sensitive simple turns (routing, extraction, chit-chat) where a small fast model is accurate enough. Use routing: cheap model by default, reasoning model for planning or hard steps.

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
