---
title: Orchestrator-workers and evaluator-optimizer
description: An orchestrator LLM decides the subtasks at runtime and merges worker results; an evaluator LLM grades a draft and drives revisions until it passes. Both implemented with scripted models.
minutes: 15
objectives:
  - Implement orchestrator-workers with dynamic subtasks
  - Implement an evaluator-optimizer loop with a stopping rule
  - Explain how both differ from parallelization and from a free agent
---

## Explain it like I'm 10

Two slightly smarter patterns. In orchestrator-workers, a lead model decides what the smaller jobs are at run time, hands each to a worker, and joins the results. In evaluator-optimizer, one model writes a draft and another grades it against a checklist, and the draft is improved until it passes.

The first is like a head chef who reads a new order and decides "you make the soup, you make the salad", then plates it all together. The second is like a pupil handing an essay to a teacher who marks it, writes "add an example", and hands it back, again and again.

Tiny example: an offer must mention price, deadline and contact. Draft one has only the price, so the checker says "add: deadline, contact". Draft two adds the deadline; draft three adds the contact and passes. If it still failed after the round limit, you would stop anyway. The checker can be plain code, like this word check, which is more reliable than a model grader.

Words to know:
- Orchestrator: the lead model that splits the work and merges results.
- Worker: a model call that does one assigned subtask.
- Subtask: one small piece of a bigger job.
- Evaluator: a model that grades work against stated criteria.
- Optimizer: the model that revises the draft using the feedback.
- Criteria: the clear checklist used for grading.

## Orchestrator-workers

Like sectioning, but the **subtasks are not known in advance**: an orchestrator model reads the request,
emits a list of subtasks, workers (LLM calls or sub-agents) run them, and a synthesiser merges results.
Example: "update every file that uses the old logging API" (which files is only known after looking).
Anthropic's multi-agent research system is this pattern: a lead agent spawns parallel search subagents
and synthesises.

```python run
def orchestrator(messages, tools):
    req = last_user(messages)
    if "compare" in req:
        items = [w.strip() for w in req.split("compare")[1].split(" and ")]
        return {"text": json.dumps([{"worker": "research", "topic": i} for i in items])}
    return {"text": json.dumps([{"worker": "research", "topic": req}])}

def research_worker(topic):
    facts = {"LangGraph": "graph-based, durable state", "CrewAI": "role-based crews",
             "AG2": "conversable agents"}
    return f"{topic}: {facts.get(topic, 'unknown')}"

def synthesise(results):
    return "Comparison -> " + "; ".join(results)

orch = ScriptedLLM(policy=orchestrator)
plan = json.loads(orch([{"role": "user", "content": "compare LangGraph and CrewAI and AG2"}])["text"])
print("plan:", plan)
results = [research_worker(p["topic"]) for p in plan]
print(synthesise(results))
```

## Evaluator-optimizer

One model generates; another (or the same with a different prompt) **evaluates against explicit
criteria** and returns feedback; the generator revises. Stop when the evaluator passes **or** after N
rounds. It works when you can articulate the criteria and when feedback actually improves the output
(translation nuance, code that must pass tests, a summary with required facts).

```python run
REQUIRED = ["price", "deadline", "contact"]

def evaluator(draft):
    missing = [w for w in REQUIRED if w not in draft]
    return {"pass": not missing, "feedback": f"add: {', '.join(missing)}" if missing else "ok"}

def generator(messages, tools):
    fb = [m["content"] for m in messages if m["role"] == "user" and m["content"].startswith("add:")]
    draft = "Offer: price 10 EUR."
    if fb:
        draft += " deadline Friday."
    if len(fb) >= 2:
        draft += " contact sales@acme.io."
    return {"text": draft}

gen = ScriptedLLM(policy=generator)
messages = [{"role": "user", "content": "Write the offer."}]
for round_ in range(1, 5):
    draft = gen(messages)["text"]
    verdict = evaluator(draft)
    print(f"round {round_}: {draft!r} -> {verdict}")
    if verdict["pass"]:
        break
    messages += [{"role": "assistant", "content": draft}, {"role": "user", "content": verdict["feedback"]}]
```

When the evaluator is code (tests, a schema, a regex), the loop is reliable. When it is an LLM,
calibrate it (module 12) and cap the rounds: LLM critics can oscillate or approve too early.

## Exercise: bounded evaluator-optimizer

Write `optimize(generate, evaluate, max_rounds)` that calls `generate(feedback)` (feedback is `None`
on the first round), evaluates, and returns `(status, rounds, draft)` with status `"pass"` or
`"gave_up"`.

```python exercise id=optimize
def optimize(generate, evaluate, max_rounds=3):
    # TODO
    return ("gave_up", 0, None)

def make_gen(fix_at):
    state = {"n": 0}
    def generate(feedback):
        state["n"] += 1
        return "good" if state["n"] >= fix_at else f"bad{state['n']}"
    return generate

evaluate = lambda d: (d == "good", "needs to be good")
print(optimize(make_gen(2), evaluate))
print(optimize(make_gen(5), evaluate))
```

```text expect id=optimize
('pass', 2, 'good')
('gave_up', 3, 'bad3')
```

```python solution id=optimize
def optimize(generate, evaluate, max_rounds=3):
    feedback, draft = None, None
    for r in range(1, max_rounds + 1):
        draft = generate(feedback)
        ok, feedback = evaluate(draft)
        if ok:
            return ("pass", r, draft)
    return ("gave_up", max_rounds, draft)

def make_gen(fix_at):
    state = {"n": 0}
    def generate(feedback):
        state["n"] += 1
        return "good" if state["n"] >= fix_at else f"bad{state['n']}"
    return generate

evaluate = lambda d: (d == "good", "needs to be good")
print(optimize(make_gen(2), evaluate))
print(optimize(make_gen(5), evaluate))
```

## Interview check

**Q: Orchestrator-workers vs parallelization?**
> Parallelization has a fixed set of subtasks defined in code. In orchestrator-workers an LLM decides the subtasks at runtime from the input, then merges results.

**Q: When does evaluator-optimizer work well?**
> When there are clear criteria the evaluator can check and when feedback reliably improves the next draft, best of all when the evaluator is deterministic (tests, schemas).

**Q: Risks of an LLM evaluator?**
> Leniency, self-preference when judging its own model family, oscillating feedback and cost. Cap rounds, calibrate the judge against human labels, and use rubrics.

**Q: How is orchestrator-workers different from a full multi-agent system?**
> It is a workflow: one planning step, fixed worker roles, one synthesis. Multi-agent systems let agents loop, communicate and hand off autonomously, which is more flexible and much harder to control.

**Q: How do workers report back without blowing up the orchestrator's context?**
> Each worker returns a condensed result (summary plus references) instead of its full trajectory; the orchestrator only sees distilled outputs. This is a main reason sub-agents help with context limits.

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
