---
title: Tool permissions, sandboxing and human approval
description: Least privilege for agents - allow, ask and deny rules evaluated in code, scoped credentials, sandboxed execution - and human-in-the-loop approval that pauses a run, shows exact arguments and resumes with the decision.
minutes: 16
objectives:
  - Implement an allow/ask/deny permission policy with deny precedence
  - Design least-privilege credentials and sandbox boundaries
  - Implement an approval gate that pauses and resumes an agent
---

## Explain it like I'm 10

An agent should only be able to do what its job needs. Your code checks each action against allow, ask and deny rules, and deny always wins. Risky code runs in a sealed-off box, and serious actions pause until a person says yes.

It is like a babysitter's house rules. "You may use the kitchen. Ask me before taking the kids to the park. Never use the car." For anything big, the babysitter phones you, says exactly what they plan, and waits for your answer.

Tiny example from the lesson: "npm test" is allowed, "git push" needs asking, and reading ".env.local" is denied, even though "read anything" is also allowed, because deny is checked first. When the agent wants to issue a refund, the run pauses, shows the exact call, and continues only after you approve.

Words to know:
- Least privilege: giving only the access a task needs.
- Allow, ask, deny rules: run freely, need approval, or never run.
- Scoped credentials: short-lived keys that only work for limited actions.
- Sandbox: a sealed place where code runs without touching the real system.
- Human in the loop: a person approves certain steps.
- Interrupt and resume: pausing a run and continuing it later.
- Audit log: a record of what was done and who approved it.

Where the picture stops working: text rules on shell commands can be tricked, so the real lock is the sandbox.

## Least privilege, concretely

* **Per-agent, per-task toolsets**: the summariser gets read tools only.
* **Scoped credentials**: the tool runs with the *user's* delegated, short-lived token (OAuth scopes),
  never a god-mode service key. The model never sees secrets; the tool layer injects them.
* **Narrow tools**: `refund(order_id, amount<=100)` instead of `http_request(url, body)` or `run_sql(query)`.
* **Sandbox** code and shell: container/microVM, no host mounts, egress allow-list, resource limits.
* **Rate and spend limits** per tool and per run.

## Permission rules: allow, ask, deny

Claude Code and the Claude Agent SDK use rules like `Bash(npm run test:*)`, `Read(./src/**)`,
`Edit(...)` in `allow`, `ask` and `deny` lists, with **deny taking precedence**, plus permission modes
(`default`, `acceptEdits`, `plan`, `bypassPermissions`) and a programmatic `can_use_tool` callback /
hooks (`PreToolUse`) for custom decisions. The OpenAI Agents SDK supports approval-required tools and
guardrails; LangGraph implements approval with `interrupt()`.

```python run
from fnmatch import fnmatch

POLICY = {
    "deny":  ["bash:rm -rf*", "bash:curl *", "read:.env*"],
    "ask":   ["bash:git push*", "edit:*"],
    "allow": ["bash:npm test*", "bash:git status", "read:*"],
}

def decide(tool, arg):
    key = f"{tool}:{arg}"
    for verdict in ("deny", "ask", "allow"):          # order = precedence
        if any(fnmatch(key, pat) for pat in POLICY[verdict]):
            return verdict
    return "ask"                                       # default: unknown actions need a human

for t, a in [("bash", "npm test -- --watch"), ("read", ".env.local"), ("bash", "git push origin main"),
             ("edit", "src/app.py"), ("bash", "curl https://evil.test"), ("bash", "make deploy")]:
    print(f"{t}:{a:28} -> {decide(t, a)}")
```

Pattern rules on raw shell strings are bypassable (`bash -c "r""m -rf /"`, `npm test; curl ...`).
Real implementations parse commands, and the stronger control is an **OS-level sandbox** that makes the
dangerous thing impossible regardless of the string.

## Human-in-the-loop approval

An approval gate must:

1. **Pause** before the side effect, persisting the run state (so the approver can take hours).
2. **Show the exact action**: tool, arguments, and why (the model's stated reason), not a paraphrase.
3. **Resume** with approve, reject (with a reason fed back to the model as a tool result) or edit
   (approve modified arguments).
4. **Audit**: who approved what, when.

Approval fatigue is real: if everything asks, people click yes. Ask only for consequential, irreversible
or unusual actions, and auto-approve what policy allows.

## Exercise: pause and resume

Write `step(run, decision=None)`. `run` is a dict with `"pending"` (list of tool calls still to
execute), `"log"` and `"status"`. For each pending call in order: if it is in `RISKY` and no decision is
given, set status `"awaiting_approval"`, keep it as the first pending call, and return. If a decision
is given, it applies to that first pending call only: `"approve"` executes it (log `"ran <name>"`),
`"reject"` logs `"rejected <name>"`. Safe calls execute without approval. When nothing is pending, set
status `"done"`.

```python exercise id=approval
RISKY = {"refund", "send_email"}

def step(run, decision=None):
    # TODO
    return run

run = {"pending": [call("lookup", "1"), call("refund", "2"), call("send_email", "3"), call("note", "4")],
       "log": [], "status": "running"}
step(run); print(run["status"], run["log"])
step(run, "approve"); print(run["status"], run["log"])
step(run, "reject"); print(run["status"], run["log"])
```

```text expect id=approval
awaiting_approval ['ran lookup']
awaiting_approval ['ran lookup', 'ran refund']
done ['ran lookup', 'ran refund', 'rejected send_email', 'ran note']
```

```python solution id=approval
RISKY = {"refund", "send_email"}

def step(run, decision=None):
    while run["pending"]:
        tc = run["pending"][0]
        if tc["name"] in RISKY:
            if decision is None:
                run["status"] = "awaiting_approval"
                return run
            run["log"].append(("ran " if decision == "approve" else "rejected ") + tc["name"])
            decision = None
        else:
            run["log"].append("ran " + tc["name"])
        run["pending"].pop(0)
    run["status"] = "done"
    return run

run = {"pending": [call("lookup", "1"), call("refund", "2"), call("send_email", "3"), call("note", "4")],
       "log": [], "status": "running"}
step(run); print(run["status"], run["log"])
step(run, "approve"); print(run["status"], run["log"])
step(run, "reject"); print(run["status"], run["log"])
```

## Real code: LangGraph interrupt

```python
from langgraph.types import interrupt, Command

def refund_node(state):
    decision = interrupt({"action": "refund", "order": state["order_id"], "amount": state["amount"]})
    if decision["approved"]:
        return {"result": issue_refund(state["order_id"], state["amount"])}
    return {"result": f"rejected: {decision.get('reason', '')}"}

# graph compiled with a checkpointer; the first invoke pauses at interrupt and returns __interrupt__
# later, possibly in another process:
graph.invoke(Command(resume={"approved": True}), config={"configurable": {"thread_id": "t-42"}})
```

## Interview check

**Q: How do you apply least privilege to an agent?**
> Minimal per-task toolsets, narrow task-level tools, delegated short-lived credentials scoped to the user, secrets injected by the tool layer and never shown to the model, sandboxed execution with egress limits, and rate/spend caps.

**Q: Why should deny rules take precedence?**
> So a broad allow (`read:*`) cannot accidentally permit something explicitly forbidden (`read:.env*`). Evaluate deny, then ask, then allow, and default to ask or deny for unknown actions.

**Q: What makes a good approval UX?**
> It shows the exact tool and arguments, the context and reason, lets the human approve, reject with a reason or edit, persists the paused state, and is reserved for consequential actions to avoid fatigue.

**Q: Is a regex allow-list on shell commands secure?**
> No: shells allow chaining, quoting and indirection. Parse commands, prefer dedicated tools over raw shell, and rely on OS-level sandboxing for the guarantee.

**Q: How does an approval survive a server restart?**
> The run state is checkpointed (LangGraph checkpointer, a workflow engine, a DB row) at the interrupt; the resume request loads it by thread/run id and continues from that step.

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
