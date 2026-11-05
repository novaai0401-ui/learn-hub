---
title: Agent architecture design
description: A repeatable method for designing an agentic system in an interview or a design review - requirements, autonomy level, tool inventory with risk tiers, state and memory, control flow, safety, evaluation and operations - with a tool risk classifier implemented.
minutes: 15
objectives:
  - Run a structured agent design from requirements to operations
  - Classify tools into risk tiers and attach controls
  - Present trade-offs explicitly (autonomy, cost, latency, safety)
---

## Explain it like I'm 10

When you design an agent system, in an interview or at work, it helps to follow the same checklist every time: what the job is, the least freedom the agent needs, which tools it needs and how risky each is, how it remembers, how it stays safe and reliable, and how you test and run it.

It is like planning a school trip. You decide where you are going, how much the pupils may wander alone, what equipment you bring and which items need a teacher's permission, how you keep track of everyone, and how you will know the trip went well.

Tiny example from the lesson: tools are sorted into tiers. "kb_search" reads public help pages and runs freely. "get_order" reads private data, so it runs only for the current user. "add_note" changes something that can be undone, so it runs but is logged. "refund" moves money and cannot be undone, so it needs approval. "run_sql" is never given to the agent at all.

Words to know:
- Architecture: the overall design of how parts fit together.
- Requirements: what the system must do and how well.
- Autonomy level: how much the agent decides on its own.
- Risk tier: a group of tools with similar danger levels.
- Control flow: who decides the order of steps, code or model.
- Trade-off: gaining one good thing by giving up some of another.

## The method (use it in every design interview)

1. **Clarify the job**: users, tasks, volume, latency target, success definition, what "wrong" costs.
2. **Pick the lowest autonomy level that works** (module 01): single call, workflow, router, agent,
   multi-agent. Justify why not the level below.
3. **Inventory tools** with data access, side effects and reversibility; assign **risk tiers**.
4. **Control flow**: loop shape, planning, sub-agents, limits, where code enforces order (verify identity before refund).
5. **State and memory**: per-run state and checkpoints, long-term memory scoped per user, context strategy.
6. **Safety**: trifecta analysis, permissions, approvals per tier, guardrails, sandboxes.
7. **Reliability**: retries, idempotency, durable execution, fallbacks, budgets.
8. **Evaluation**: task set, graders, pass^k target, regression gates, online monitoring.
9. **Operations**: tracing, dashboards (success, escalations, cost/run), rollout (shadow mode, canary, kill switch).

## Tool risk tiers

| Tier | Examples | Control |
|---|---|---|
| 0 read, public | search docs, calculator | auto |
| 1 read, private | get_order, read_crm | auto, scoped to the current user |
| 2 write, reversible | add note, create draft, open ticket | auto with audit, limits |
| 3 write, irreversible or financial | refund, send email, delete, deploy | human approval or strict policy limits |
| 4 forbidden | arbitrary SQL/shell on production, payments without limits | do not expose |

```python run
def tier(tool):
    if tool.get("forbidden"):
        return 4
    if tool["writes"]:
        return 3 if (not tool["reversible"] or tool.get("money")) else 2
    return 1 if tool["private"] else 0

CONTROLS = {0: "auto", 1: "auto (user-scoped)", 2: "auto + audit", 3: "approval", 4: "do not expose"}
TOOLS = [
    {"name": "kb_search", "writes": False, "private": False, "reversible": True},
    {"name": "get_order", "writes": False, "private": True, "reversible": True},
    {"name": "add_note", "writes": True, "private": True, "reversible": True},
    {"name": "refund", "writes": True, "private": True, "reversible": False, "money": True},
    {"name": "run_sql", "writes": True, "private": True, "reversible": False, "forbidden": True},
]
for t in TOOLS:
    print(f"{t['name']:10} tier {tier(t)} -> {CONTROLS[tier(t)]}")
```

## Trade-offs to say out loud

* **Autonomy vs predictability**: more agent freedom handles more cases and fails in more ways.
* **Quality vs cost/latency**: bigger models, reflection, voting and multi-agent all multiply tokens.
* **Context vs focus**: more context is not better; sub-agents isolate but cost more.
* **Safety vs UX**: approvals reduce risk and add friction; tier them.
* **Framework vs control**: speed now vs debuggability and lock-in later.

## Exercise: approval policy with limits

Write `control(tool_name, args, user_tier)` for a support agent: `refund` up to 50 is `"auto"`, up to
200 is `"auto"` only for `user_tier == "vip"`, otherwise `"approval"`; anything above 200 is
`"approval"`; `delete_account` is always `"approval"`; `run_sql` is `"deny"`; everything else `"auto"`.

```python exercise id=control
def control(tool_name, args, user_tier="standard"):
    # TODO
    return "auto"

cases = [("refund", {"amount": 40}, "standard"), ("refund", {"amount": 120}, "standard"),
         ("refund", {"amount": 120}, "vip"), ("refund", {"amount": 500}, "vip"),
         ("delete_account", {}, "vip"), ("run_sql", {"q": "drop"}, "vip"), ("get_order", {"id": 1}, "standard")]
for c in cases:
    print(c[0], c[1], c[2], "->", control(*c))
```

```text expect id=control
refund {'amount': 40} standard -> auto
refund {'amount': 120} standard -> approval
refund {'amount': 120} vip -> auto
refund {'amount': 500} vip -> approval
delete_account {} vip -> approval
run_sql {'q': 'drop'} vip -> deny
get_order {'id': 1} standard -> auto
```

```python solution id=control
def control(tool_name, args, user_tier="standard"):
    if tool_name == "run_sql":
        return "deny"
    if tool_name == "delete_account":
        return "approval"
    if tool_name == "refund":
        amount = args["amount"]
        if amount <= 50:
            return "auto"
        if amount <= 200:
            return "auto" if user_tier == "vip" else "approval"
        return "approval"
    return "auto"

cases = [("refund", {"amount": 40}, "standard"), ("refund", {"amount": 120}, "standard"),
         ("refund", {"amount": 120}, "vip"), ("refund", {"amount": 500}, "vip"),
         ("delete_account", {}, "vip"), ("run_sql", {"q": "drop"}, "vip"), ("get_order", {"id": 1}, "standard")]
for c in cases:
    print(c[0], c[1], c[2], "->", control(*c))
```

## Interview check

**Q: What is your first question in an agent design interview?**
> What task, for whom, and what does success and failure cost? That decides the autonomy level, the evaluation and the safety controls. Many "agent" problems turn out to be workflows.

**Q: How do you decide which actions need human approval?**
> Classify tools by data sensitivity, side effects and reversibility. Irreversible or financial actions above a policy threshold need approval; reads and reversible writes run automatically with audit. Thresholds are enforced in code.

**Q: How do you roll out a new agent safely?**
> Offline evals first, then shadow mode (agent proposes, humans act), then limited autonomy for low-risk segments with approval gates, canary rollout, monitoring of success, escalation and cost, and a kill switch.

**Q: Where does deterministic code belong in an agent architecture?**
> Anywhere order or policy must be guaranteed: authentication and identity checks, permission and limit checks, input/output validation, state transitions, retries and idempotency. The model chooses within those rails.

**Q: What metrics go on the dashboard?**
> Task success / resolution rate, escalation rate, pass^k on the eval suite, tool error rate, turns and cost per run, latency p50/p95, guardrail trips, approval rate and user feedback.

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
