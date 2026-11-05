---
title: The top 20 agentic-AI interview questions, answered in depth
description: The questions that come up again and again in agent-engineering interviews, each with a senior-level answer, the follow-up an interviewer will push on, and a pointer to the lesson that goes deeper.
minutes: 30
objectives:
  - Answer each core agent question with mechanism, trade-off and example
  - Anticipate the follow-up and answer it too
  - Know which lesson to revisit for each weak spot
---

## Explain it like I'm 10

This lesson is a practice sheet for interviews. It gathers the twenty questions about agents that come up most often, each with a strong answer, the follow-up question an interviewer is likely to ask, and a link to the lesson with more detail.

It is like revising for an exam with the twenty questions that appear most often. For each one you practise a clear answer: what it is, how it works, what you give up, and a real example. Then you practise the next question the examiner might ask.

Tiny example: question one, "What is an agent?" A good short answer: "A model that chooses tool calls in a loop, watching the results, until it decides the goal is met. In a workflow, code picks the path instead." A likely follow-up: "Is a RAG chatbot an agent?" Answer: "Not if it always searches once in a fixed order; yes if the model decides when and what to search."

Words to know:
- Agent: a model that picks actions in a loop until done.
- Workflow: a fixed path of steps written in code.
- Trade-off: what you gain and what you give up with a choice.
- Follow-up: the harder question an interviewer asks next.
- MCP and A2A: standards for connecting agents to tools, and agents to other agents.
- Lethal trifecta: private data, untrusted content and a way to send data out, all together.

Say each answer out loud in under two minutes. A senior answer has a **definition**, the **mechanism**,
a **trade-off** and a **production example**.

### 1. What is an AI agent, and how is it different from a workflow or a chatbot?
An LLM that chooses actions (tool calls) in a loop, observing results and carrying state, until it
decides the goal is met. In a workflow, code decides the path; in an agent, the model does. A chatbot
only produces text. *Follow-up: "Is a RAG chatbot an agent?"* Not if retrieval always runs once in a
fixed pipeline; yes if the model decides when and what to retrieve in a loop. (01/01, 08/01)

### 2. When would you not build an agent?
When the steps are known (workflow), when one call with good context suffices, when outputs must be
deterministic, under tight latency budgets, or when actions are irreversible and cannot be gated.
Errors compound (`0.95 ** 20` is about 0.36), costs grow quadratically with turns. *Follow-up: "What do
you build first?"* An eval set and the simplest baseline. (01/02)

### 3. Walk me through the agent loop. How does it terminate?
Call the model with messages and tools; append the assistant turn; if there are no tool calls, stop;
else execute each call, append results by id, repeat. Terminates on natural end_turn, a final-answer
tool, or guards: max turns, token/cost budget, repeated-call detection, deadline, guardrail. `max_tokens`
truncation is **not** done. (02/01, 02/02)

### 4. How does tool calling work at the API level?
You send tool definitions (name, description, JSON Schema). The model returns structured calls
(Anthropic `tool_use` blocks, `stop_reason: tool_use`; OpenAI `tool_calls` with JSON-string arguments).
Your code executes them and returns results (`tool_result` in the next user message / `role: tool`)
paired by id. The model never executes anything itself (except provider-hosted server tools). (02/03, 03/01)

### 5. How do you handle tool errors and parallel tool calls?
Validate arguments; retry transient failures in the harness; return remaining failures as error
results (`is_error`) with actionable messages so the model can adapt. For parallel calls, execute
concurrently when independent and return all results, matched by id, in one message; disable
parallelism when order matters. (03/02)

### 6. How do you design good tools?
Few, task-level tools rather than thin API wrappers; precise descriptions (when to use, returns,
limits); namespaced names; constrained arguments (enums, ids from previous calls); token-efficient,
paginated output; actionable errors; evaluate tools with the model and iterate. (03/03)

### 7. Explain ReAct. How do reasoning models change agent prompting?
ReAct interleaves reasoning, actions and observations; today it is implemented with native tool calls.
Reasoning models think internally (extended thinking, reasoning effort), including between tool calls
(interleaved thinking), so prompts focus on goals, constraints and stopping rules rather than scripted
steps. Pass thinking blocks back unchanged in tool loops. (04/02, 04/03)

### 8. Name the workflow patterns and when to use each.
Prompt chaining (fixed steps with gates), routing (classify to specialised handlers), parallelization
(sectioning or voting), orchestrator-workers (dynamic subtasks), evaluator-optimizer (critique and
revise against clear criteria). Then autonomous agents when the path cannot be predicted. (05/01-05/03)

### 9. Plan-and-execute vs ReAct?
Plan-and-execute writes an explicit plan once (inspectable, cheaper, parallelisable) and replans on
failure; ReAct decides step by step (adaptive, but drifts on long tasks). Hybrids are common: a todo list
plus ReAct execution. (06/01)

### 10. How does Reflexion work and when does self-critique fail?
After a failed trial, an evaluator scores it and the model writes a verbal reflection stored in episodic
memory for the next trial. Without external feedback (tests, tool results, evidence), self-correction
often makes answers worse. (06/03)

### 11. How do you give an agent memory?
Short-term: the context window, managed by compaction, summarisation and tool-result clearing without
splitting tool pairs. Long-term: semantic facts, episodic experiences and procedural rules stored outside
the context (profiles, vector stores, notes files), scoped per user, retrieved into context when relevant,
with write policies and forgetting. (07/01, 07/02)

### 12. What is context engineering?
Curating every token in the window each turn (instructions, tools, memories, retrieved data, history) to
the smallest high-signal set, under token, cost and latency budgets, with just-in-time retrieval through
handles and search tools. (07/03)

### 13. When is multi-agent worth it, and how do multi-agent systems fail?
For high-value, parallelisable, breadth-first tasks or when context isolation and specialised toolsets
help. It costs many more tokens. Failures: poor task specs, inter-agent misalignment (duplication, lost
information, loops), weak verification and premature termination, cost explosions. (09/01, 09/03)

### 14. MCP vs A2A?
MCP connects an agent to tools, resources and prompts on servers. A2A connects agents to other opaque
agents as peers with tasks, multi-turn input-required states, streaming and artifacts, discovered via
agent cards. Complementary. (09/03)

### 15. How do you defend against prompt injection? What is the lethal trifecta?
Assume injection will sometimes succeed and limit the damage: break the trifecta (private data +
untrusted content + external communication), least-privilege scoped tools, sandboxes, human approval for
consequential actions, egress controls, dual-LLM / CaMeL-style isolation; classifiers as defence in
depth. (10/01, 10/02)

### 16. How do you make an agent reliable in production?
Retries with backoff and jitter on transient errors only; timeouts; idempotency keys on side effects;
run budgets; durable execution (checkpoints or replay) so runs survive crashes and wait for approvals;
queue-based workers with leases; model fallbacks via a gateway. (11/01, 11/02, 13/02)

### 17. How do you evaluate an agent?
A task dataset with environment setup and graders: outcome checks on final state, trajectory checks for
required/forbidden steps, tool-call accuracy, efficiency and safety; multiple trials (pass^k);
calibrated LLM judges where code cannot grade; regression gates in CI; production traces feeding new
tasks. (12/01-12/03)

### 18. How do you trace and debug an agent?
One trace per run with nested spans for agent, model and tool calls using OpenTelemetry GenAI
conventions (model, tokens, finish reason, tool name/args, errors, latency), in LangSmith, Langfuse or
any OTel backend. Debug by reading what the model saw before a bad decision. (11/03, 15/03)

### 19. How do you cut agent cost and latency?
Fewer turns (better tools, parallel calls), prompt caching of a stable prefix, context trimming, model
routing and cascades, response caching, shorter outputs, smaller or distilled models, batch APIs for
offline work, streaming for perceived latency. Measure each change against evals. (11/04)

### 20. Design an autonomous customer-support agent.
Worked through in full in lesson 03 of this module: requirements, autonomy level, tool tiers, identity
verification in code, approvals, memory, escalation, evals with simulated users and pass^k, rollout.

## A self-check you can run

Map each question number to the module that covers it, then check your recall.

```python run
MAP = {1: "01", 2: "01", 3: "02", 4: "02/03", 5: "03", 6: "03", 7: "04", 8: "05", 9: "06", 10: "06",
       11: "07", 12: "07", 13: "09", 14: "09", 15: "10", 16: "11", 17: "12", 18: "11", 19: "11", 20: "15"}
from collections import Counter
print(sorted(Counter(v.split("/")[0] for v in MAP.values()).items()))
```

## Exercise: pick the pattern

For each scenario return one of `"chain"`, `"router"`, `"parallel"`, `"orchestrator"`, `"evaluator"`,
`"agent"`.

```python exercise id=pattern
scenarios = {
    "translate, then check terminology, then format": None,
    "send billing questions to one prompt and tech questions to another": None,
    "three models vote on whether code is vulnerable": None,
    "edit every file that uses a deprecated API; which files is unknown upfront": None,
    "rewrite a summary until it contains all required facts": None,
    "debug an unfamiliar production incident across logs, metrics and code": None,
}
for k, v in scenarios.items():
    print(v, "|", k)
```

```text expect id=pattern
chain | translate, then check terminology, then format
router | send billing questions to one prompt and tech questions to another
parallel | three models vote on whether code is vulnerable
orchestrator | edit every file that uses a deprecated API; which files is unknown upfront
evaluator | rewrite a summary until it contains all required facts
agent | debug an unfamiliar production incident across logs, metrics and code
```

```python solution id=pattern
scenarios = {
    "translate, then check terminology, then format": "chain",
    "send billing questions to one prompt and tech questions to another": "router",
    "three models vote on whether code is vulnerable": "parallel",
    "edit every file that uses a deprecated API; which files is unknown upfront": "orchestrator",
    "rewrite a summary until it contains all required facts": "evaluator",
    "debug an unfamiliar production incident across logs, metrics and code": "agent",
}
for k, v in scenarios.items():
    print(v, "|", k)
```

## Interview check

**Q: In one sentence, what makes something agentic?**
> The model, not your code, decides the next action and when to stop, based on observations from its actions.

**Q: The single most important property for an agent to succeed?**
> A reliable feedback signal (tests, state checks, tool errors) inside the loop, so errors are observed and corrected instead of compounding.

**Q: What do you always enforce in code, never in the prompt?**
> Permissions, spending/amount limits, identity checks, approval gates, output validation and loop/budget limits.

**Q: What is the first thing you measure for a new agent?**
> Task success on a small, realistic eval set with multiple trials, alongside cost and latency per task.

**Q: One-line answer to "how do you stop prompt injection"?**
> You cannot fully; you limit what a successful injection can do: least privilege, no lethal trifecta, sandboxing and human approval for consequential actions.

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
