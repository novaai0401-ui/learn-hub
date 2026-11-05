---
title: When not to build an agent
description: Error compounding, cost and latency multipliers, nondeterminism and blast radius, and a decision checklist that keeps you at the simplest level that works.
minutes: 12
objectives:
  - Quantify how per-step reliability compounds over a trajectory
  - Estimate the cost and latency of an agent versus a workflow
  - Apply a decision checklist before choosing an agent
---

## Explain it like I'm 10

Agents are exciting, but they are not always the right answer. Every extra step an agent takes can go wrong, costs money and takes time, so you should use the simplest thing that works.

Think of a chain of ten dominoes that each stand up 95 times out of 100. The chance that all ten stand is much lower than 95 percent, because the little risks pile up. An agent with ten steps is like that chain. Where the picture stops working: real agents can notice a mistake and fix it, which dominoes cannot, so checking each step matters a lot.

Tiny example: if each step succeeds 95 percent of the time, ten steps in a row succeed only about 60 percent of the time.

Words to know:
- Error compounding: small chances of failure at each step multiplying into a big chance of failure overall.
- Latency: how long you wait for an answer.
- Nondeterminism: the same question can get a different answer each time.
- Blast radius: how much damage a wrong action could do.
- Verification: a check that tells you whether a step really worked.
- Trajectory: the whole list of steps an agent took.

## Start simple, add autonomy only when it pays

The standing advice from every lab that ships agents: find the **simplest solution possible**, often a
single well-prompted call with retrieval, and only increase complexity when it measurably improves
outcomes. Agents cost you four things.

### 1. Errors compound

If each step succeeds independently with probability `p`, an `n`-step trajectory succeeds with
`p ** n`. A 95%-reliable step looks great alone and terrible chained twenty times.

```python run
for p in (0.99, 0.95, 0.90):
    row = [f"{p ** n:.3f}" for n in (1, 5, 10, 20)]
    print(f"p={p:.2f}  n=1,5,10,20 ->", row)
```

`0.95 ** 20` is about 0.358: a 20-step agent built from "95% good" steps fails almost two thirds of
the time. Real agents do better than this because they observe errors and recover, which is exactly why
**feeding errors back** (module 03) and **verification** (module 06) matter.

### 2. Cost and latency multiply

Every turn re-sends the whole growing context. With a system prompt of `S` tokens and each turn adding
`d` tokens, turn `k` sends about `S + k*d` input tokens, so total input grows **quadratically** in the
number of turns. Prompt caching (module 11) cuts the price of the repeated prefix, not the latency of
sequential calls.

### 3. Nondeterminism

The same input can take different paths. That breaks snapshot tests, makes bugs hard to reproduce and
means you need **statistical evaluation** (pass@k, pass^k, module 12), not a single green test.

### 4. Blast radius

An agent with write tools can do damage at machine speed: refund the wrong order, delete files, email
a customer. Every write tool needs permissions, approvals or reversibility (module 10).

## Decision checklist

| Question | If yes |
|---|---|
| Can you enumerate the steps in advance? | workflow |
| Is one call with good context (RAG, examples) enough? | single call |
| Must the result be identical every run (compliance, billing)? | deterministic code, LLM only for language |
| Is latency budget under ~2 s? | single call or small model, no loop |
| Are the steps open-ended and the path depends on what you find? | agent |
| Is there a cheap way to verify success (tests, a checker)? | agents work far better here |
| Can mistakes be undone or reviewed before they land? | agent is acceptable with approvals |

## Exercise: estimate a trajectory

Write `success(p, n)` and `input_tokens(S, d, turns)` (sum over turns `k = 1..turns` of `S + k*d`).
Print the success rate of 12 steps at 0.97 to 3 decimals and the total input tokens for `S=2000`,
`d=500`, `turns=12`.

```python exercise id=estimate
def success(p, n):
    return 0.0  # TODO

def input_tokens(S, d, turns):
    return 0  # TODO

print(f"{success(0.97, 12):.3f}")
print(input_tokens(2000, 500, 12))
```

```text expect id=estimate
0.694
63000
```

```python solution id=estimate
def success(p, n):
    return p ** n

def input_tokens(S, d, turns):
    return sum(S + k * d for k in range(1, turns + 1))

print(f"{success(0.97, 12):.3f}")
print(input_tokens(2000, 500, 12))
```

Check by hand: `12*2000 + 500*(1+...+12) = 24000 + 500*78 = 63000`.

## Interview check

**Q: Give three reasons not to use an agent.**
> Error compounding over many steps, cost and latency that grow with turns (context re-sent each call), and nondeterminism that makes testing and compliance hard. Also blast radius when it has write tools.

**Q: Your agent has 95% per-step accuracy and takes 15 steps. What success rate do you expect, and why is real life better or worse?**
> Naively `0.95 ** 15`, about 46%. Real agents can be better because they observe tool errors and retry, and worse because errors are correlated (one wrong assumption poisons later steps).

**Q: Why does an agent's input-token cost grow faster than linearly?**
> Each call re-sends the whole history, so turn k pays for all prior turns. Total input is roughly `n*S + d*n(n+1)/2`, quadratic in turns. Compaction and prompt caching fight this.

**Q: When is an agent clearly the right tool?**
> Open-ended tasks where the path depends on intermediate findings (debugging, research, multi-system support cases), where there is a reliable verifier (tests, a checker), and where actions are reversible or gated.

**Q: What do you build first when someone says "let's add an agent"?**
> An evaluation set and the simplest baseline (a single call with retrieval). Then add steps or autonomy only if the eval says it helps.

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
