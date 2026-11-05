---
title: The A2A protocol and how multi-agent systems fail
description: Agent2Agent (A2A) for agents talking to agents across services - agent cards, tasks and their states, messages and artifacts - how it differs from MCP, and the documented failure modes of multi-agent systems.
minutes: 15
objectives:
  - Explain A2A's agent card, task lifecycle and message parts
  - Contrast A2A with MCP
  - Name the main multi-agent failure modes and their mitigations
---

## Explain it like I'm 10

A2A is a shared standard that lets agents built by different teams talk to each other over the internet. Each agent publishes a card saying what it can do, and work is passed as tasks that move through clear states. This lesson also lists the common ways multi-agent systems go wrong.

It is like a library card catalogue for helpers. A card says "Translator agent: can translate English to Hindi". You send it a job ticket. The ticket moves from "submitted" to "working" to "completed", and a finished translation comes back attached. MCP is different: it connects an agent to tools, while A2A connects an agent to another agent.

Tiny example: a task goes submitted, then working, then completed. A check rejects "completed" jumping back to "working", because that move is not allowed.

Words to know:
- A2A: the Agent2Agent protocol for agents talking to agents.
- Agent card: a public description of an agent's skills and how to reach it.
- Task: one job sent to another agent, with a state.
- Artifact: a finished output an agent returns, like a file.
- Error propagation: one agent's mistake spreading to others.
- Context fragmentation: each agent knowing only part of the story.

## A2A in one page

**Agent2Agent (A2A)** is an open protocol introduced by Google in April 2025 and donated to the Linux
Foundation, for agents built by different teams or vendors to collaborate over HTTP without sharing
internals.

* **Agent Card**: a JSON document (conventionally at `/.well-known/agent-card.json`; earlier versions
  used `agent.json`) describing name, description, URL, version, capabilities (streaming, push
  notifications), auth schemes and **skills**.
* **Transport**: JSON-RPC 2.0 over HTTP(S), plus gRPC and HTTP+JSON/REST bindings, with Server-Sent
  Events for streaming and webhooks for push notifications.
* **Task**: the unit of work, with an id and a lifecycle: submitted, working, input-required,
  auth-required, and terminal completed, canceled, failed, rejected. In **A2A 1.0** (the current spec)
  these are protobuf-style enum strings on the wire: `TASK_STATE_SUBMITTED`, `TASK_STATE_WORKING`,
  `TASK_STATE_INPUT_REQUIRED`, ... `TASK_STATE_REJECTED`; spec 0.3 used lowercase `"input-required"`.
* **Message** (role `ROLE_USER` / `ROLE_AGENT` in 1.0; `user` / `agent` in 0.3) made of **parts**
  carrying text, a file or structured data. Results come back as **artifacts**.
* Methods in 1.0 are PascalCase, matching the gRPC service: `SendMessage`, `SendStreamingMessage`,
  `GetTask`, `ListTasks`, `CancelTask`, `SubscribeToTask`, `GetExtendedAgentCard`. Spec 0.3 used
  `message/send`, `message/stream`, `tasks/get`, `tasks/cancel`, which you will still see in older SDKs.

| | MCP | A2A |
|---|---|---|
| Connects | an agent/app to **tools and data** | an agent to **another agent** |
| Other side is | a deterministic-ish server exposing tools, resources, prompts | an opaque, autonomous agent with its own LLM and tools |
| Unit | tool call (request/response) | task (long-running, multi-turn, can ask for input) |
| Typical use | give my agent GitHub, Postgres, Slack | my travel agent asks the airline's booking agent |

They are complementary: an A2A agent often uses MCP internally.

```python run
agent_card = {
    "name": "Invoice Agent",
    "description": "Extracts and validates invoice data.",
    "url": "https://agents.example.test/a2a/invoice",
    "version": "1.0.0",
    "capabilities": {"streaming": True, "pushNotifications": False},
    "defaultInputModes": ["application/pdf", "text/plain"],
    "defaultOutputModes": ["application/json"],
    "skills": [{"id": "extract", "name": "Extract invoice fields", "description": "Returns vendor, total, due date",
                "tags": ["finance"]}],
}
# A2A 1.0 shape: PascalCase method, enum role, no "kind" discriminator on parts
request = {"jsonrpc": "2.0", "id": 1, "method": "SendMessage",
           "params": {"message": {"role": "ROLE_USER", "messageId": "m1",
                                  "parts": [{"text": "Extract fields from the attached invoice"}]}}}
# The same request in spec 0.3 (older SDKs): method "message/send", role "user", parts [{"kind": "text", ...}]
legacy = {"jsonrpc": "2.0", "id": 1, "method": "message/send",
          "params": {"message": {"role": "user", "messageId": "m1",
                                 "parts": [{"kind": "text", "text": "Extract fields from the attached invoice"}]}}}
print(json.dumps(agent_card["skills"][0]))
print(json.dumps(request))
print("0.3 method:", legacy["params"]["message"]["parts"][0]["kind"], "part via", legacy["method"])
```

A2A 1.0 removed the `kind` discriminator (the part type is implied by which field is present) and
renamed the methods. Check which spec version your SDK and peer speak; the agent card declares it.

## How multi-agent systems fail

A 2025 study of multi-agent LLM systems (Cemri et al., "Why Do Multi-Agent LLM Systems Fail?", the
MAST taxonomy) grouped failures into three families. Practical versions:

| Family | Examples | Mitigation |
|---|---|---|
| Specification and design | vague roles, agents ignoring constraints, unclear termination | precise task specs with objective, output format, boundaries; explicit stop criteria |
| Inter-agent misalignment | duplicated work, withheld information, ignoring a peer's input, ping-pong handoffs | structured handoff payloads, shared state/plan, loop detection |
| Verification and termination | premature "done", no or weak checking of results | dedicated verifier steps with objective checks, eval of the final output |

Plus the system-level ones: **cost explosion** (fan-out x turns), **error propagation** (a wrong summary
treated as fact downstream), **context fragmentation** (no agent has the full picture), and
**security**: an agent receiving another agent's output must treat it as untrusted input.

## Exercise: validate task state transitions

The exercise uses the readable 0.3 state names; in 1.0 the same machine uses `TASK_STATE_*` strings.
Allowed transitions: `submitted -> working | rejected | canceled`, `working -> working | input-required |
auth-required | completed | failed | canceled`, `input-required -> working | canceled`,
`auth-required -> working | canceled`. Terminal states allow nothing. Write `check(history)` returning
`"ok"` or `"illegal: A -> B"` for the first illegal step.

```python exercise id=a2a
ALLOWED = {
    # TODO: fill in
}

def check(history):
    # TODO
    return "ok"

print(check(["submitted", "working", "input-required", "working", "completed"]))
print(check(["submitted", "completed"]))
print(check(["submitted", "working", "completed", "working"]))
print(check(["submitted", "working", "auth-required", "canceled"]))
```

```text expect id=a2a
ok
illegal: submitted -> completed
illegal: completed -> working
ok
```

```python solution id=a2a
ALLOWED = {
    "submitted": {"working", "rejected", "canceled"},
    "working": {"working", "input-required", "auth-required", "completed", "failed", "canceled"},
    "input-required": {"working", "canceled"},
    "auth-required": {"working", "canceled"},
}

def check(history):
    for a, b in zip(history, history[1:]):
        if b not in ALLOWED.get(a, set()):
            return f"illegal: {a} -> {b}"
    return "ok"

print(check(["submitted", "working", "input-required", "working", "completed"]))
print(check(["submitted", "completed"]))
print(check(["submitted", "working", "completed", "working"]))
print(check(["submitted", "working", "auth-required", "canceled"]))
```

## Interview check

**Q: MCP vs A2A?**
> MCP connects an agent to tools and data sources (tool calls, resources, prompts). A2A connects agents to other autonomous agents as peers, with long-running tasks, multi-turn input requests, streaming and artifacts. They complement each other.

**Q: What is an agent card?**
> A JSON metadata document an A2A agent publishes (well-known URL) listing its identity, endpoint, capabilities, auth requirements and skills, so clients can discover and call it.

**Q: Why does A2A have an `input-required` state?**
> Remote agents are autonomous and tasks can be long; the remote agent may need clarification or approval mid-task. The client supplies more input on the same task id.

**Q: Top three multi-agent failure modes you have seen or would expect?**
> Poor task specification (agents misunderstand or duplicate work), inter-agent misalignment (lost information, loops), and weak verification (premature completion). Plus cost blow-ups and error propagation through summaries.

**Q: How do you secure agent-to-agent communication?**
> Authenticate both sides (OAuth2/OIDC, mTLS as declared in the card), authorise per skill, treat incoming messages and artifacts as untrusted input (injection), limit what the calling agent can do with results, and log tasks end to end.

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
