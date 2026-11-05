---
title: Handoffs, swarms and debate
description: Peer-to-peer control transfer (handoffs as tool calls, the OpenAI Swarm / Agents SDK pattern), what context travels with a handoff, and multi-agent debate for accuracy, all implemented.
minutes: 15
objectives:
  - Implement handoffs where the active agent changes mid-conversation
  - Decide what history and state a handoff carries
  - Implement a simple debate with a judge
---

## Explain it like I'm 10

A handoff is when one agent passes the conversation to another agent, who then takes charge and talks to the user. Debate is when several agents answer, read each other's answers, and revise, so mistakes may get spotted. This lesson covers both.

A handoff is like phoning a help line: the first person says "let me pass you to billing", and billing now talks to you directly. Someone must decide what notes get passed along. Debate is like a class discussion where pupils change their answer after hearing others, then the class votes.

Tiny example from the lesson: a user says "I was charged twice for A17". Triage hands off to billing, and only billing has the refund tool, so billing refunds A17 and replies. If agents keep bouncing back and forth, like triage, billing, triage, billing, a check catches this ping-pong.

Words to know:
- Handoff: transferring control of a conversation from one agent to another.
- Swarm: peer agents that hand off to each other without one boss.
- Context transfer: what history or notes travel with a handoff.
- Debate: agents critiquing and revising answers, then a judge or vote picks one.
- Ping-pong: two agents endlessly handing work back and forth.
- Permission boundary: each agent has its own allowed tools.

Where the picture stops working: debating agents can all agree on the same wrong answer, and every extra agent and round costs more.

## Handoffs

In a **handoff** design there is no permanent supervisor: the *active* agent can transfer control to
another agent, which then talks to the user directly. The OpenAI Agents SDK models a handoff as a tool
(`transfer_to_<agent>`) generated from `Agent(handoffs=[...])`; LangGraph has a swarm library built on
`Command(goto=...)`. Typical use: a triage agent hands off to billing, which hands off to refunds.

Design questions:

* **What context moves?** Full history (simple, costly, leaks the previous agent's instructions' effects),
  a filtered history (the SDK's `input_filter`), or a structured handoff payload (`{reason, customer_id, summary}`).
* **Can it hand back?** Allow returns to triage, but guard against ping-pong loops.
* **Who answers the user?** The active agent, so the user sees one conversation.

```python run
AGENTS = {
    "triage":  {"handoffs": ["billing", "tech"], "tools": {}},
    "billing": {"handoffs": ["triage"], "tools": {"refund": lambda order: f"refunded {order}"}},
    "tech":    {"handoffs": ["triage"], "tools": {}},
}
scripts = {
    "triage":  ScriptedLLM([{"tool_calls": [call("transfer_to_billing", "h1", reason="double charge")]}]),
    "billing": ScriptedLLM([{"tool_calls": [call("refund", "r1", order="A17")]},
                            {"text": "I refunded order A17. Anything else?"}]),
}

def run(user_msg, start="triage", max_steps=8):
    active, messages, path = start, [{"role": "user", "content": user_msg}], [start]
    for _ in range(max_steps):
        r = scripts[active](messages)
        messages.append({"role": "assistant", "content": r["text"], "tool_calls": r["tool_calls"], "agent": active})
        if not r["tool_calls"]:
            return active, r["text"], path
        for tc in r["tool_calls"]:
            if tc["name"].startswith("transfer_to_"):
                target = tc["name"][len("transfer_to_"):]
                assert target in AGENTS[active]["handoffs"], "handoff not allowed"
                messages.append({"role": "tool", "tool_call_id": tc["id"], "content": f"transferred to {target}"})
                active = target; path.append(target)
            else:
                out = AGENTS[active]["tools"][tc["name"]](**tc["args"])
                messages.append({"role": "tool", "tool_call_id": tc["id"], "content": out})
    return active, "max steps", path

print(run("I was charged twice for A17"))
```

Notice that `refund` only exists in billing's toolset: handoffs are also a **permission boundary**.

## Debate

Multi-agent debate (Du et al. 2023): several agents answer, read each other's answers, revise over a
few rounds, and a judge or majority picks the final answer. It can improve factuality and reasoning,
but agents also converge on a shared wrong answer (conformity) and cost multiplies by agents x rounds.

```python run
from collections import Counter

def debate(initial, revise, rounds):
    answers = list(initial)
    for r in range(rounds):
        answers = [revise(i, a, answers) for i, a in enumerate(answers)]
        print(f"round {r + 1}: {answers}")
    return Counter(answers).most_common(1)[0][0]

# each agent switches to the majority view of the others if at least 2 of them agree
def revise(i, mine, all_answers):
    others = Counter(a for j, a in enumerate(all_answers) if j != i).most_common(1)[0]
    return others[0] if others[1] >= 2 else mine

print("final:", debate(["17", "17", "19", "17"], revise, rounds=2))
```

## Exercise: detect handoff ping-pong

Write `detect_ping_pong(path, limit)` returning True if any pair of agents `A -> B -> A` alternation
occurs `limit` or more times in a row, i.e. the path contains `A, B, A, B, ...` of length
`2 * limit` or more (consecutive). Example with limit 2: `["t", "b", "t", "b"]` is True.

```python exercise id=pingpong
def detect_ping_pong(path, limit=2):
    # TODO
    return False

print(detect_ping_pong(["triage", "billing", "triage", "billing"]))
print(detect_ping_pong(["triage", "billing", "refunds", "billing"]))
print(detect_ping_pong(["a", "b", "a", "b", "a", "b"], limit=3))
print(detect_ping_pong(["a", "b", "a", "c", "a", "b"], limit=3))
```

```text expect id=pingpong
True
False
True
False
```

```python solution id=pingpong
def detect_ping_pong(path, limit=2):
    need = 2 * limit
    for start in range(len(path) - need + 1):
        w = path[start:start + need]
        a, b = w[0], w[1]
        if a != b and all(x == (a if k % 2 == 0 else b) for k, x in enumerate(w)):
            return True
    return False

print(detect_ping_pong(["triage", "billing", "triage", "billing"]))
print(detect_ping_pong(["triage", "billing", "refunds", "billing"]))
print(detect_ping_pong(["a", "b", "a", "b", "a", "b"], limit=3))
print(detect_ping_pong(["a", "b", "a", "c", "a", "b"], limit=3))
```

## Interview check

**Q: Handoff vs agent-as-tool?**
> With agent-as-tool the parent stays in control and gets a result back. With a handoff, control transfers: the new agent owns the conversation and responds to the user until it hands off again.

**Q: What context should a handoff pass?**
> The minimum the receiver needs: a structured payload (reason, ids, summary) and relevant history, filtered of the previous agent's internal tool chatter. Full history is simplest but costly and can confuse the receiver.

**Q: How do you prevent handoff loops?**
> Restrict which agents can hand off to which, detect ping-pong patterns, cap total handoffs and route to a human or a fallback when exceeded.

**Q: Does multi-agent debate improve accuracy?**
> Sometimes, on reasoning and factual tasks, but gains are inconsistent and agents can conform to a shared error. It multiplies cost; compare against self-consistency voting at equal budget.

**Q: How are handoffs a security feature?**
> Each agent can have its own tool permissions, so only the refunds agent can refund. Combined with approval gates, this limits what a manipulated triage agent can do.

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
