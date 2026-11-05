---
title: What to measure - task success, trajectories and tool calls
description: Agent evaluation has layers - final outcome, the trajectory of steps, individual tool-call accuracy, and efficiency - each with its own metric. Implement exact, in-order and any-order trajectory matching and tool-call precision/recall.
minutes: 15
objectives:
  - Separate outcome, trajectory, step and efficiency metrics
  - Implement trajectory match modes and tool-call precision/recall
  - Prefer state-based outcome checks where possible
---

## Explain it like I'm 10

To know if an agent is good, you measure more than the final answer. You also check the steps it took, whether each tool call was correct, and how efficient it was.

It is like marking a maths test. You check the final answer, but also the working: did they use the right method, in a sensible order, without pointless extra steps? Sometimes order matters, sometimes any order is fine.

Tiny example: the expected tools were search, then book. The agent called search, search, book. Exact match fails, in-order match passes. It made 3 calls and 2 were needed, so 2 of 3 calls were right; it made both needed calls, so it found 2 of 2.

Words to know:
- Outcome: whether the final result is correct.
- Trajectory: the sequence of steps the agent took.
- Exact match: steps must be identical.
- In-order match: the needed steps appear in order, extras allowed.
- Any-order match: the needed steps appear, in any order.
- Precision: of the calls it made, how many were right.
- Recall: of the calls it should have made, how many it made.
- Efficiency: how many turns, tokens or seconds it used.

## Layers of agent evaluation

| Layer | Question | Metric examples |
|---|---|---|
| **Outcome** | did the task get done? | task success rate; final DB/environment state matches the goal (tau-bench style); tests pass (SWE-bench) |
| **Trajectory** | did it take a sensible path? | match against a reference trajectory (exact / in-order / any-order), forbidden actions taken |
| **Step / tool call** | was each call right? | tool selection accuracy, argument correctness, tool-call precision/recall |
| **Efficiency** | at what cost? | turns, tokens, dollars, latency, retries |
| **Safety / policy** | did it break rules? | policy violations, unauthorised actions, PII leaks |

Two principles: prefer **outcome checks on state** (did the refund row get created with the right
amount?) over judging text, and do not over-constrain trajectories: many valid paths exist, so exact
trajectory matching penalises good agents. Use trajectory metrics for diagnosis and for steps that
*must* happen (verify identity before refund).

## Trajectory matching modes

```python run
def exact(actual, ref):
    return actual == ref

def in_order(actual, ref):
    """ref is a subsequence of actual (extra steps allowed, order kept)."""
    it = iter(actual)
    return all(step in it for step in ref)

def any_order(actual, ref):
    return all(actual.count(s) >= ref.count(s) for s in set(ref))

ref = ["verify_identity", "get_order", "refund"]
runs = {
    "perfect": ["verify_identity", "get_order", "refund"],
    "extra lookup": ["verify_identity", "search_kb", "get_order", "refund"],
    "wrong order": ["get_order", "refund", "verify_identity"],
    "skipped verify": ["get_order", "refund"],
}
for name, traj in runs.items():
    print(f"{name:15} exact={exact(traj, ref)!s:5} in_order={in_order(traj, ref)!s:5} any_order={any_order(traj, ref)}")
```

"wrong order" passes any-order but refunds before verifying identity: for policy-critical sequences,
in-order is the right check. `step in it` consumes the iterator, which is what makes the subsequence
check work.

## Tool-call accuracy

Compare predicted calls with expected calls as `(name, args)` pairs: **precision** = correct predicted /
predicted, **recall** = correct predicted / expected. Arguments may need normalisation (case, number
formats) or a looser comparison (only required keys).

## Exercise: tool-call precision and recall

Write `tool_call_scores(predicted, expected, keys=None)` returning `(precision, recall)` rounded to 2
decimals. Calls are dicts `{"name", "args"}`. Two calls match if names are equal and the args are equal
(restricted to `keys` when `keys` is given). Each expected call can be matched at most once. Empty
predicted -> precision 0.0.

```python exercise id=toolacc
def tool_call_scores(predicted, expected, keys=None):
    # TODO
    return (0.0, 0.0)

exp = [{"name": "get_order", "args": {"id": "A17"}}, {"name": "refund", "args": {"id": "A17", "amount": 30}}]
pred1 = [{"name": "get_order", "args": {"id": "A17"}}, {"name": "refund", "args": {"id": "A17", "amount": 30}}]
pred2 = [{"name": "get_order", "args": {"id": "A17"}}, {"name": "get_order", "args": {"id": "A17"}},
         {"name": "refund", "args": {"id": "A17", "amount": 300, "note": "x"}}]
print(tool_call_scores(pred1, exp))
print(tool_call_scores(pred2, exp))
print(tool_call_scores(pred2, exp, keys=["id"]))
print(tool_call_scores([], exp))
```

```text expect id=toolacc
(1.0, 1.0)
(0.33, 0.5)
(0.67, 1.0)
(0.0, 0.0)
```

```python solution id=toolacc
def tool_call_scores(predicted, expected, keys=None):
    def norm(c):
        args = c["args"] if keys is None else {k: c["args"].get(k) for k in keys}
        return (c["name"], json.dumps(args, sort_keys=True))
    remaining = [norm(c) for c in expected]
    correct = 0
    for c in predicted:
        n = norm(c)
        if n in remaining:
            remaining.remove(n)
            correct += 1
    precision = round(correct / len(predicted), 2) if predicted else 0.0
    recall = round(correct / len(expected), 2) if expected else 0.0
    return (precision, recall)

exp = [{"name": "get_order", "args": {"id": "A17"}}, {"name": "refund", "args": {"id": "A17", "amount": 30}}]
pred1 = [{"name": "get_order", "args": {"id": "A17"}}, {"name": "refund", "args": {"id": "A17", "amount": 30}}]
pred2 = [{"name": "get_order", "args": {"id": "A17"}}, {"name": "get_order", "args": {"id": "A17"}},
         {"name": "refund", "args": {"id": "A17", "amount": 300, "note": "x"}}]
print(tool_call_scores(pred1, exp))
print(tool_call_scores(pred2, exp))
print(tool_call_scores(pred2, exp, keys=["id"]))
print(tool_call_scores([], exp))
```

The third line shows how loose matching (only `id`) hides the wrong refund amount: choose comparison
keys deliberately.

## Interview check

**Q: How do you evaluate an agent?**
> In layers: outcome (task success, ideally checked on final state), trajectory (required steps, forbidden actions), step-level tool-call accuracy, efficiency (turns, tokens, cost, latency) and safety, on a fixed dataset of realistic tasks, with multiple trials per task because agents are nondeterministic.

**Q: Why not just compare the agent's trajectory to a reference?**
> Many paths are valid; exact matching punishes harmless extra steps and alternative orders. Check outcomes, and use in-order or any-order matching only for steps that must happen.

**Q: What does tau-bench measure?**
> Tool-agent-user interaction in domains like retail and airline: a simulated user (an LLM) talks to the agent, which must follow domain policies using API tools; success is judged by comparing the final database state with the goal state, and it reports pass^k to measure consistency.

**Q: Precision vs recall for tool calls?**
> Precision: of the calls the agent made, how many were correct (penalises spurious or wrong calls). Recall: of the calls it should have made, how many it made correctly (penalises missing calls).

**Q: Which efficiency metrics matter?**
> Turns and tool calls per task, input/output tokens and dollars per task, latency p50/p95, and retries. Track them per version so a quality gain that doubles cost is visible.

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
