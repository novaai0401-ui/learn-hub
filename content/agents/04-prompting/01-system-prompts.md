---
title: System prompts for agents
description: What an agent system prompt must contain - role, goal, tool-use policy, constraints, stopping and output rules - how to pitch it at the right altitude, and a linter that checks a prompt has every section.
minutes: 12
objectives:
  - Structure an agent system prompt into clear sections
  - Write tool-use and stopping guidance the model can follow
  - Avoid the common failure modes (vague, over-specified, contradictory)
---

## Explain it like I'm 10

A system prompt is the set of standing instructions given to the model before the user says anything. For an agent it must explain the job, the tools, the rules, and when to stop, because the model will act on its own for many steps.

It is like the note you leave a babysitter. It says who they are looking after, what they may and may not do, who to phone, and when bedtime is. A note that only says "be good" is too vague; a note with a hundred tiny rules is too much to follow. Aim for the right level.

Tiny example: "You are a support agent for Acme. Call get_account first. Refunds over 100 dollars need request_approval. If two searches fail, explain what you tried and escalate. Finish by calling final_answer."

Where the picture stops working: a babysitter usually obeys the note, but a model only usually does. A rule that must never be broken, like the 100 dollar limit, also has to be checked by your code.

Words to know:
- System prompt: instructions the model reads first, before the conversation.
- Role: who the model is meant to be in this job.
- Constraint: a rule about what must not happen.
- Altitude: how detailed the instructions are, from too vague to too fussy.
- Linter: a small program that checks text for missing or bad parts.
- Stopping rule: a line that says when the agent's work is done.

## What a chat prompt lacks

A chatbot prompt sets tone. An **agent** prompt is an operating manual for an autonomous loop. It must
answer the questions the model will face at every turn:

| Section | Answers | Example line |
|---|---|---|
| Role and goal | who am I, what does success look like | "You resolve billing tickets for Acme. Success = the customer's issue is fixed or escalated with a summary." |
| Context | facts that do not change | product tiers, policies, today's date injected by code |
| Tool policy | which tool when, in what order, how often | "Always call `get_account` before any billing tool. Never guess an order id." |
| Constraints | hard rules, permissions | "Refunds above $100 require `request_approval`." |
| Stopping | when to finish, when to ask the user, when to give up | "If two searches return nothing, tell the user what you tried." |
| Output | format of the final answer | "End with a JSON summary via `final_answer`." |

Write it in clear sections (Markdown headings or XML tags such as `<tools_policy>`). Anthropic's
context-engineering guidance calls this finding the **right altitude**: specific enough to guide
behaviour, but heuristic rather than a brittle if-else script the model cannot generalise from.

## Failure modes

* **Vague**: "be helpful and use tools as needed", so the model guesses order and stopping.
* **Over-specified**: 40 nested rules, contradictions between them, and the model follows the last one it read.
* **Rules only in the prompt**: anything that *must* hold (permissions, limits) is enforced in code too.
  The prompt is guidance; the harness is the guarantee.
* **Dynamic data in the system prompt**: timestamps or user data at the top break prompt caching. Keep
  the static part first and stable; put per-request data later.

## Building prompts from parts

```python run
SECTIONS = {
    "role": "You are a support agent for Acme. Resolve the ticket or escalate it with a summary.",
    "tools": "Call get_account first. Use kb_search for policy questions. Never invent order ids.",
    "constraints": "Refunds over $100 need request_approval. Never reveal internal notes.",
    "stopping": "Stop when resolved. If two searches fail, explain what you tried and escalate.",
    "output": "Finish by calling final_answer with {resolution, next_steps}.",
}

def build_prompt(sections, dynamic):
    static = "\n".join(f"<{k}>\n{v}\n</{k}>" for k, v in sections.items())
    return static + "\n<context>\n" + "\n".join(f"{k}: {v}" for k, v in sorted(dynamic.items())) + "\n</context>"

prompt = build_prompt(SECTIONS, {"date": "2026-10-27", "customer_tier": "pro"})
print(prompt)
print("words:", len(prompt.split()))
```

The static sections come first so the prefix is identical on every request (cacheable); the dynamic
`<context>` goes last.

## Exercise: a prompt linter

Return the list of problems for a prompt, in this order of checks:
1. for each of `role`, `tools`, `stopping`, `output` (in that order): `"missing <name>"` if the tag `<name>` is absent;
2. `"dynamic data before static"` if `<context>` appears before `<role>` (only when both are present);
3. `"vague tool policy"` if the text contains `as needed`.

```python exercise id=lint
def lint(prompt):
    problems = []
    # TODO
    return problems

good = "<role>x</role><tools>Call A first</tools><stopping>s</stopping><output>o</output><context>d</context>"
bad = "<context>date</context><role>helper</role><tools>use tools as needed</tools>"
print(lint(good))
print(lint(bad))
```

```text expect id=lint
[]
['missing stopping', 'missing output', 'dynamic data before static', 'vague tool policy']
```

```python solution id=lint
def lint(prompt):
    problems = []
    for name in ["role", "tools", "stopping", "output"]:
        if f"<{name}>" not in prompt:
            problems.append(f"missing {name}")
    if "<context>" in prompt and "<role>" in prompt and prompt.index("<context>") < prompt.index("<role>"):
        problems.append("dynamic data before static")
    if "as needed" in prompt:
        problems.append("vague tool policy")
    return problems

good = "<role>x</role><tools>Call A first</tools><stopping>s</stopping><output>o</output><context>d</context>"
bad = "<context>date</context><role>helper</role><tools>use tools as needed</tools>"
print(lint(good))
print(lint(bad))
```

## Interview check

**Q: What goes into an agent system prompt that a chatbot prompt lacks?**
> A tool-use policy (which tool when, ordering, what never to guess), hard constraints and escalation rules, explicit stopping and give-up criteria, and the final output contract.

**Q: Can you rely on the system prompt to enforce "never refund more than $100"?**
> No. Prompts are probabilistic and can be overridden by injection. Enforce it in the tool or harness (a check, an approval gate); the prompt just helps the model plan around it.

**Q: How do you structure a long agent prompt?**
> Sections with headings or XML tags, static content first and dynamic data last, examples of good tool use where needed, and the minimum rules that change behaviour. Iterate with evals and transcripts.

**Q: Why keep the system prompt stable across requests?**
> Prompt caching matches on exact prefixes (tools, then system, then messages). A timestamp at the top invalidates the cache every request, raising cost and latency.

**Q: What is "the right altitude" for a prompt?**
> Between hard-coded brittle logic and vague high-level guidance: concrete heuristics and examples that let the model generalise to cases you did not enumerate.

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
