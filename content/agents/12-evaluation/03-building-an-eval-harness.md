---
title: Building an agent eval harness
description: A from-scratch harness - task dataset with graders, multiple trials per task, outcome and trajectory checks, cost tracking, a report, and a regression gate for CI - plus how the same thing looks with real tools.
minutes: 18
objectives:
  - Structure eval tasks with inputs, environment setup and graders
  - Run multiple trials, aggregate success, pass^k and cost
  - Gate releases on regressions
---

## Explain it like I'm 10

An eval harness is a program that tests your agent on a set of tasks, runs each task several times, checks the results, tracks cost, and prints a report. A gate then blocks a change if the new version is worse.

It is like a weekly spelling test for the class. Each word is a task. You test each word more than once, because a pupil might get lucky. You write the scores on a chart. If this week's score drops below last week's, the teacher says "we revise before moving on".

Tiny example from the lesson: 3 tasks, 4 tries each. Version 2 is cheaper, but on vague requests it sometimes skips checking who the customer is, so some tasks now fail on some tries. The average hides it; the per-task report shows it. In the exercise, task t2 drops from 1.0 to 0.5, more than the allowed 0.1, so the gate fails. A missing task counts as a failure.

Words to know:
- Eval harness: the code that runs and scores evaluations.
- Dataset: the list of test tasks.
- Grader: the function that decides pass or fail for a task.
- Trial: one run of one task.
- Flaky: sometimes passes and sometimes fails with no change.
- Regression gate: a check that stops a change that makes scores worse.
- CI: continuous integration, automatic checks run on every change.

## Anatomy

```text
dataset:  task id, input, initial environment state, graders (state check, must-call, judge), tags
runner:   for each task x trial: fresh environment -> run agent -> capture transcript, final state, usage
graders:  code checks first (state, schema, required/forbidden tools), LLM judge for the rest
report:   success rate, pass^k, per-tag breakdown, tokens/cost/latency, failing transcripts
gate:     compare with the baseline; fail CI on significant regressions
```

Sources of tasks: hand-written golden tasks, production traces (especially failures and complaints),
synthetic variations, and adversarial cases (injection, policy edge cases). Start with 20-50 good tasks
and grow; a small, trusted set beats a large noisy one.

## The harness

```python run
import random

def make_agent(version):
    """Agent factory. v2 'forgets' identity verification on vague requests sometimes."""
    def agent(task, env, rng):
        calls = []
        if version == "v1" or "order" in task["input"] or rng.random() < 0.5:
            calls.append("verify_identity")
        calls.append("get_order")
        if "refund" in task["input"]:
            calls.append("refund")
            env["refunds"].append(task["order"])
        tokens = 900 if version == "v1" else 600
        return {"calls": calls, "tokens": tokens}
    return agent

TASKS = [
    {"id": "t1", "input": "refund order A17", "order": "A17", "tags": ["refund"]},
    {"id": "t2", "input": "where is my parcel", "order": "B2", "tags": ["status"]},
    {"id": "t3", "input": "money back please refund", "order": "C3", "tags": ["refund"]},
]

def grade(task, env, out):
    checks = {
        "state": (task["order"] in env["refunds"]) == ("refund" in task["input"]),
        "verified_first": out["calls"][0] == "verify_identity",
    }
    return all(checks.values()), checks

def evaluate(version, trials=4, seed=0):
    rng = random.Random(seed)
    agent = make_agent(version)
    rows = []
    for task in TASKS:
        for trial in range(trials):
            env = {"refunds": []}                      # fresh environment per trial
            out = agent(task, env, rng)
            ok, checks = grade(task, env, out)
            rows.append({"task": task["id"], "ok": ok, "tokens": out["tokens"], "checks": checks})
    return rows

for v in ("v1", "v2"):
    rows = evaluate(v)
    per_task = {}
    for r in rows:
        per_task.setdefault(r["task"], []).append(r["ok"])
    success = sum(r["ok"] for r in rows) / len(rows)
    all_pass = sum(all(v_) for v_ in per_task.values()) / len(per_task)
    print(f"{v}: success={success:.2f} tasks_all_trials_pass={all_pass:.2f} "
          f"avg_tokens={sum(r['tokens'] for r in rows) / len(rows):.0f} per_task={ {k: sum(x) for k, x in per_task.items()} }")
```

v2 is cheaper but skips verification on vague requests: the average success hides that **t2 and t3
are now flaky**. Per-task, multi-trial reporting is what exposes it.

## A regression gate

Compare a candidate with the baseline per task. Because results are noisy, gate on meaningful drops
(and run more trials for borderline cases); never on a single run.

## Exercise: the gate

Write `gate(baseline, candidate, max_drop)` where both map task id -> success rate. Return
`("pass", [])` or `("fail", regressions)` where regressions are task ids (sorted) whose rate dropped by
**more than** `max_drop`, plus any baseline task missing from the candidate (counted as a regression).
Also fail if the candidate's mean success is lower than the baseline's mean by more than `max_drop`
(add `"MEAN"` at the end of the list in that case).

```python exercise id=gate
def gate(baseline, candidate, max_drop=0.1):
    regressions = []
    # TODO
    return ("pass", regressions)

base = {"t1": 1.0, "t2": 1.0, "t3": 0.75}
print(gate(base, {"t1": 1.0, "t2": 0.95, "t3": 0.75}))
print(gate(base, {"t1": 1.0, "t2": 0.5, "t3": 0.5}))
print(gate(base, {"t1": 1.0, "t2": 1.0}))
```

```text expect id=gate
('pass', [])
('fail', ['t2', 't3', 'MEAN'])
('fail', ['t3', 'MEAN'])
```

```python solution id=gate
def gate(baseline, candidate, max_drop=0.1):
    regressions = []
    for t in sorted(baseline):
        if t not in candidate or baseline[t] - candidate[t] > max_drop:
            regressions.append(t)
    mean_b = sum(baseline.values()) / len(baseline)
    mean_c = sum(candidate.get(t, 0.0) for t in baseline) / len(baseline)
    if mean_b - mean_c > max_drop:
        regressions.append("MEAN")
    return ("fail", regressions) if regressions else ("pass", [])

base = {"t1": 1.0, "t2": 1.0, "t3": 0.75}
print(gate(base, {"t1": 1.0, "t2": 0.95, "t3": 0.75}))
print(gate(base, {"t1": 1.0, "t2": 0.5, "t3": 0.5}))
print(gate(base, {"t1": 1.0, "t2": 1.0}))
```

Third case by hand: t3 is missing, so it is a regression and counts as 0.0 in the mean; the mean drops
from 2.75/3 = 0.9167 to 2.0/3 = 0.6667, a drop of 0.25, so `MEAN` is flagged too. Treating missing
results as failures matters: a crashed task must never silently improve your numbers.

## Real tooling

* **Datasets + experiments**: LangSmith (`evaluate(target, data=..., evaluators=[...])`), Langfuse
  datasets and experiments, Braintrust, Arize Phoenix, OpenAI Evals, Inspect AI (UK AISI) for agentic
  evals with sandboxes.
* **Agent-specific**: LangChain's `agentevals` (trajectory match modes and LLM trajectory judges),
  tau-bench style user simulators, SWE-bench harness for coding agents.
* **CI**: run a fast smoke subset on every PR and the full suite nightly; store transcripts for failed
  tasks.

## Interview check

**Q: Walk me through building an eval harness for an agent.**
> Define tasks with inputs, environment setup and graders; run each task several times in a fresh, sandboxed environment; capture transcript, final state and usage; grade with code checks first and calibrated LLM judges second; report success, pass^k, per-tag and cost; compare to a baseline and gate releases; feed production failures back into the dataset.

**Q: Why multiple trials per task?**
> Agents are nondeterministic; one run cannot distinguish a fix from luck. Multiple trials give success rates, pass^k and confidence intervals.

**Q: How do you keep environments reproducible?**
> Fresh state per trial (containers, DB fixtures, mocked external APIs or recorded responses), fixed tool versions, seeded simulators, and the same model version and parameters.

**Q: Where do eval tasks come from?**
> Golden hand-written tasks, production traces (failures, escalations, complaints), synthetic variations, and adversarial tests for safety. Label them with tags so you can break results down.

**Q: How do you avoid overfitting prompts to the eval set?**
> Keep a held-out set, refresh tasks from production regularly, and review failing transcripts qualitatively rather than tuning to the number.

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
