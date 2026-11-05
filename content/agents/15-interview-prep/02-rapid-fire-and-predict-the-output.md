---
title: Rapid-fire drill and predict-the-output
description: Forty short agent-engineering questions with one-line answers, then predict-the-output puzzles on loops, tool pairing, budgets and caching that you run to check yourself.
minutes: 20
objectives:
  - Answer common agent questions in one or two sentences
  - Predict harness behaviour without running code
  - Spot version-dependent answers and say so
---

## Explain it like I'm 10

This lesson is quick practice. First come forty short questions with one-line answers, to build speed. Then come small puzzles where you guess what some agent code will print, and run it to check.

It is like times-table practice followed by a "what happens next?" quiz. You answer fast to build memory, then you look at a little machine and guess what comes out before switching it on.

Tiny example from the lesson: a guard stops the loop when the model makes the exact same search call more than 2 times. How many model calls happen? Guess first, then run the cell: it prints 3, because the third identical call is the one that trips the guard.

Words to know:
- Rapid-fire: many short questions answered quickly.
- Predict the output: guessing a program's result before running it.
- Tool pairing: every tool request must be followed by a matching result.
- Budget: a limit on turns, tokens or cost.
- Caching: reusing stored work to save time or money.
- Harness bug: a mistake in your loop code, not in the model.

Cover the answer column and say yours out loud.

## Loop and tools

| # | Question | Answer |
|---|---|---|
| 1 | Who executes a client tool? | Your code. The model only requests it |
| 2 | Anthropic stop reason for a tool request? | `tool_use` |
| 3 | Where do Anthropic tool results go? | `tool_result` blocks in the next **user** message, matched by `tool_use_id` |
| 4 | OpenAI tool-call arguments type? | A JSON **string**; parse and validate |
| 5 | `stop_reason: max_tokens` means? | Output truncated; not finished |
| 6 | Force a specific tool? | Anthropic `{"type": "tool", "name": ...}`; OpenAI `{"type": "function", "function": {"name": ...}}`. Rejected (400) on Claude Opus 5.5 / Sonnet 5.5: use `auto` + instruction, `strict`, or structured outputs |
| 7 | Force any tool? | Anthropic `any` (same caveat); OpenAI `required` |
| 8 | Disable parallel calls? | Anthropic `disable_parallel_tool_use: true`; OpenAI `parallel_tool_calls=False` |
| 9 | Tool failure: raise or return? | Return an error result (`is_error`), after harness retries for transient errors |
| 10 | tool_choice with extended thinking? | Only `auto` or `none`. Current Claude models think adaptively (`thinking: {"type": "adaptive"}` + effort); `budget_tokens` is a 400 on Opus 4.7+ |

## Patterns, planning, memory

| # | Question | Answer |
|---|---|---|
| 11 | Five workflow patterns? | Chaining, routing, parallelization, orchestrator-workers, evaluator-optimizer |
| 12 | Self-consistency? | Sample several reasoning chains, majority-vote the answer |
| 13 | ToT search strategies? | BFS/beam and DFS with backtracking, with an LLM or code value function |
| 14 | LATS adds? | MCTS over agent trajectories, environment feedback, reflections |
| 15 | Reflexion stores? | Verbal reflections in an episodic memory across trials |
| 16 | Three long-term memory types? | Semantic, episodic, procedural |
| 17 | First tokens to drop under pressure? | Old bulky tool results |
| 18 | Compaction invariant? | Never split a tool call from its result |
| 19 | Context rot? | Quality falls as context grows; curate, do not stuff |
| 20 | JIT context? | Handles plus search/read tools instead of pre-loading |

## Multi-agent, safety

| # | Question | Answer |
|---|---|---|
| 21 | Handoff vs agent-as-tool? | Handoff transfers control; agent-as-tool returns a result to the parent |
| 22 | OpenAI Agents SDK handoff mechanism? | Generated `transfer_to_<agent>` tools |
| 23 | A2A discovery document? | Agent card (well-known URL) |
| 24 | A2A task states? | submitted, working, input-required, auth-required, completed, canceled, failed, rejected |
| 25 | MCP vs A2A? | Agent-to-tools vs agent-to-agent |
| 26 | Lethal trifecta? | Private data + untrusted content + external communication |
| 27 | Indirect injection source examples? | Web pages, emails, PDFs, issues, tool descriptions, other agents, memories |
| 28 | Deny vs allow precedence? | Deny wins |
| 29 | Markdown image risk? | Data exfiltration through the image URL |
| 30 | Dual-LLM pattern? | Privileged planner never reads untrusted text; quarantined reader has no tools |

## Reliability, evals, cost

| # | Question | Answer |
|---|---|---|
| 31 | Retry what? | Timeouts, 429, 5xx; not 4xx validation/business errors |
| 32 | Why jitter? | Avoid synchronized retry storms |
| 33 | Idempotency key derived from? | Run id + step + tool-call id, stable across retries |
| 34 | Durable execution options? | Checkpointing (LangGraph) or replay (Temporal and similar) |
| 35 | pass^k means? | All k trials succeed (consistency) |
| 36 | tau-bench grades by? | Final database state vs goal state, with a simulated user |
| 37 | Judge biases? | Position, verbosity, self-enhancement |
| 38 | Anthropic cache read / write price? | Write 1.25x (5-minute TTL; 2x for 1 hour); read about 0.1x on most models (0.05x Opus 5.5) |
| 39 | OTel GenAI token attributes? | `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens` |
| 40 | LangGraph run limit error? | `GraphRecursionError` at `recursion_limit` |

## Predict the output

Decide what each cell prints **before** running it.

```python run
# P1: how many model calls before the guard fires?
calls = 0
seen = {}
for turn in range(1, 11):
    calls += 1
    key = ("search", "same query")
    seen[key] = seen.get(key, 0) + 1
    if seen[key] > 2:
        break
print("model calls:", calls)
```

```python run
# P2: which tool results get orphaned if we keep only the last 3 messages?
msgs = ["user", "assistant+call(c1)", "tool(c1)", "assistant+call(c2)", "tool(c2)", "assistant(final)"]
kept = msgs[-3:]
orphans = [m for m in kept if m.startswith("tool(") and f"call({m[5:7]})" not in " ".join(kept)]
print(kept, "orphans:", orphans)
```

```python run
# P3: total input tokens over 4 turns, S=1000, each turn adds 200
print(sum(1000 + k * 200 for k in range(1, 5)))
```

P1 prints 3 (the third identical call trips `> 2`). P2 keeps `tool(c2)` with its call, so no orphans;
change `-3` to `-2` and `tool(c2)` loses its call. P3: `4*1000 + 200*(1+2+3+4) = 6000`.

## Exercise: predict and confirm

Fill in your predictions; the check compares them with the computed values.

```python exercise id=predict
from math import comb
predictions = {
    "0.9 ** 10 rounded to 2": None,
    "pass^2 with n=4, c=2 (rounded to 4)": None,
    "cached cost multiplier for 1 write + 3 reads of the same prefix (1.25 + 3*0.1)": None,
}
actual = {
    "0.9 ** 10 rounded to 2": round(0.9 ** 10, 2),
    "pass^2 with n=4, c=2 (rounded to 4)": round(comb(2, 2) / comb(4, 2), 4),
    "cached cost multiplier for 1 write + 3 reads of the same prefix (1.25 + 3*0.1)": round(1.25 + 3 * 0.1, 2),
}
for k in predictions:
    print(k, "->", predictions[k], predictions[k] == actual[k])
```

```text expect id=predict
0.9 ** 10 rounded to 2 -> 0.35 True
pass^2 with n=4, c=2 (rounded to 4) -> 0.1667 True
cached cost multiplier for 1 write + 3 reads of the same prefix (1.25 + 3*0.1) -> 1.55 True
```

```python solution id=predict
from math import comb
predictions = {
    "0.9 ** 10 rounded to 2": 0.35,
    "pass^2 with n=4, c=2 (rounded to 4)": 0.1667,
    "cached cost multiplier for 1 write + 3 reads of the same prefix (1.25 + 3*0.1)": 1.55,
}
actual = {
    "0.9 ** 10 rounded to 2": round(0.9 ** 10, 2),
    "pass^2 with n=4, c=2 (rounded to 4)": round(comb(2, 2) / comb(4, 2), 4),
    "cached cost multiplier for 1 write + 3 reads of the same prefix (1.25 + 3*0.1)": round(1.25 + 3 * 0.1, 2),
}
for k in predictions:
    print(k, "->", predictions[k], predictions[k] == actual[k])
```

Compare: without caching, 4 reads of the prefix cost 4.0x; with caching 1.55x.

## Interview check

**Q: Which answers in this drill are version-dependent?**
> Model ids, beta headers (interleaved thinking, computer use tool versions), cache pricing and TTLs, SDK names (LangGraph `create_react_agent` vs LangChain 1.x `create_agent`, AutoGen vs AG2 vs Microsoft Agent Framework), and the OTel GenAI attribute names (still in development status).

**Q: Fastest way to show seniority in a rapid-fire round?**
> Give the mechanism plus the trade-off in one breath ("handoffs transfer control, which keeps one voice to the user but makes loops possible, so I cap them").

**Q: What do you say when you do not know a specific API detail?**
> Say so, describe the mechanism you would expect and how you would verify it in the docs. Inventing parameter names is worse than admitting uncertainty.

**Q: Most common harness bug?**
> Broken tool-call/result pairing: dropping the assistant tool_use turn, splitting results across messages, or compaction orphaning results.

**Q: Most common production agent failure?**
> Loops and wrong-tool calls caused by unclear tool descriptions or unhelpful tool output, caught late because there was no trajectory-level eval or tracing.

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
