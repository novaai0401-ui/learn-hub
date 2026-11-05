---
title: Plan-and-execute and task decomposition
description: Separate planning from acting - a planner writes an explicit step list, an executor runs each step, and a replanner repairs the plan when a step fails. Compared with step-by-step ReAct.
minutes: 15
objectives:
  - Implement planner, executor and replanner as separate roles
  - Decompose a goal into dependent steps (a DAG)
  - Choose between plan-and-execute and ReAct
---

## Explain it like I'm 10

Instead of deciding one step at a time, an agent can first write a whole plan, then work through it. If a step fails, it fixes the plan instead of starting again.

It is like planning a picnic. First you write a list: buy bread, make sandwiches, pack the basket, walk to the park. Then you do each item. If the shop is out of bread, you change the plan to "buy wraps" and carry on. Some steps depend on others; you cannot pack sandwiches you have not made.

Tiny example: plan is step 1 find flights, step 2 find hotel, step 3 total the cost. Step 2 fails because the hotel is full, so a replanner swaps in "find a different hotel" and step 3 runs after that.

Words to know:
- Plan-and-execute: write the plan first, then carry it out.
- Planner: the part that writes the list of steps.
- Executor: the part that does one step at a time.
- Replanner: the part that repairs the plan when something goes wrong.
- Decomposition: breaking a big task into smaller ones.
- DAG: a map of steps where arrows show which step must come before which, with no loops.

## Why plan first

A ReAct agent decides one step at a time. It is adaptive, but on long tasks it drifts, forgets the
goal, or re-does work. **Plan-and-execute** (inspired by Plan-and-Solve and BabyAGI-style agents) makes
the plan an explicit artifact:

1. **Planner** (a strong model) writes steps: `[{id, action, args, depends_on}]`.
2. **Executor** (can be a cheaper model or plain code) runs steps in dependency order.
3. **Replanner** runs when a step fails or new information arrives, and rewrites the *remaining* plan.

Benefits: the plan is inspectable (show it to a human for approval), cheaper (the big model plans once),
and parallelisable (independent steps run concurrently). Cost: less adaptive mid-step; a bad plan wastes
work unless you replan. Many coding agents keep a **todo list** tool for the same reason: the plan lives
in state, not only in the model's head.

## Decomposition as a DAG

```python run
plan = [
    {"id": "s1", "action": "fetch_sales", "depends_on": []},
    {"id": "s2", "action": "fetch_costs", "depends_on": []},
    {"id": "s3", "action": "compute_margin", "depends_on": ["s1", "s2"]},
    {"id": "s4", "action": "write_report", "depends_on": ["s3"]},
]

def waves(plan):
    done, out = set(), []
    remaining = list(plan)
    while remaining:
        ready = [s["id"] for s in remaining if set(s["depends_on"]) <= done]
        if not ready:
            raise ValueError("cycle or missing dependency")
        out.append(ready)
        done |= set(ready)
        remaining = [s for s in remaining if s["id"] not in done]
    return out

print(waves(plan))      # each wave can run in parallel
```

## Plan, execute, replan

```python run
def planner(messages, tools):
    failures = [m["content"] for m in messages if m["role"] == "user" and "FAILED" in m["content"]]
    if not failures:
        return {"text": json.dumps(["search:flights LHR-JFK", "book:cheapest", "email:confirmation"])}
    return {"text": json.dumps(["search:flights LHR-EWR", "book:cheapest", "email:confirmation"])}

def execute(step):
    tool, arg = step.split(":", 1)
    if step == "search:flights LHR-JFK":
        return False, "no seats to JFK"
    return True, f"{tool} ok ({arg})"

llm = ScriptedLLM(policy=planner)
messages = [{"role": "user", "content": "Book me a flight London to New York and email me."}]
steps = json.loads(llm(messages)["text"])
done = []
while steps:
    step = steps.pop(0)
    ok, out = execute(step)
    print(("OK  " if ok else "FAIL"), step, "->", out)
    if ok:
        done.append(step)
        continue
    messages.append({"role": "user", "content": f"Step {step} FAILED: {out}. Done so far: {done}. Replan."})
    steps = [s for s in json.loads(llm(messages)["text"]) if s not in done]
print("planner calls:", llm.calls)
```

## Exercise: execute a plan with replanning

Write `run_plan(plan, execute, replan, max_replans)`. Run steps in order; on failure call
`replan(failed_step, done)` which returns a new list of remaining steps, counting replans. Return
`(status, done)` where status is `"ok"` or `"too many replans"` (when a failure happens after
`max_replans` replans already).

```python exercise id=replan
def run_plan(plan, execute, replan, max_replans=2):
    done, replans = [], 0
    steps = list(plan)
    # TODO
    return ("ok", done)

broken = {"pay:card"}
def execute(step):
    return step not in broken

def replan(failed, done):
    return ["pay:paypal", "ship"] if failed == "pay:card" else ["ship"]

print(run_plan(["cart", "pay:card", "ship"], execute, replan))
broken.add("pay:paypal")
print(run_plan(["cart", "pay:card", "ship"], execute, lambda f, d: ["pay:paypal", "ship"], max_replans=1))
```

```text expect id=replan
('ok', ['cart', 'pay:paypal', 'ship'])
('too many replans', ['cart'])
```

```python solution id=replan
def run_plan(plan, execute, replan, max_replans=2):
    done, replans = [], 0
    steps = list(plan)
    while steps:
        step = steps.pop(0)
        if execute(step):
            done.append(step)
            continue
        if replans >= max_replans:
            return ("too many replans", done)
        replans += 1
        steps = replan(step, done)
    return ("ok", done)

broken = {"pay:card"}
def execute(step):
    return step not in broken

def replan(failed, done):
    return ["pay:paypal", "ship"] if failed == "pay:card" else ["ship"]

print(run_plan(["cart", "pay:card", "ship"], execute, replan))
broken.add("pay:paypal")
print(run_plan(["cart", "pay:card", "ship"], execute, lambda f, d: ["pay:paypal", "ship"], max_replans=1))
```

Second case: `pay:card` fails (replan 1), `pay:paypal` fails and the budget of 1 replan is spent.

## Interview check

**Q: Plan-and-execute vs ReAct?**
> Plan-and-execute writes an explicit multi-step plan up front, executes it (possibly with a cheaper model or in parallel) and replans on failure. ReAct decides each step after observing the last. Plans are inspectable, cheaper and keep long tasks on track; ReAct adapts better when every step reveals new information. Hybrids (plan, then ReAct per step, replan on surprises) are common.

**Q: What triggers a replan?**
> A step failure, an observation contradicting the plan's assumptions, new user input, or a checkpoint review. The replanner sees the goal, completed steps and the failure, and rewrites only the remaining steps.

**Q: How do you represent a plan so steps can run in parallel?**
> As a DAG of steps with dependencies; execute in topological "waves" where each wave's steps have all dependencies done.

**Q: Why do coding agents keep a todo list?**
> It externalises the plan into state the model re-reads, so long sessions do not lose track, and the user sees progress. It also survives context compaction.

**Q: Risks of planning?**
> Plans built on wrong assumptions, over-long plans that waste work, and plans the executor cannot do with its tools. Validate the plan (known tools, acyclic, within budget) before executing, and show high-impact plans to a human.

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
