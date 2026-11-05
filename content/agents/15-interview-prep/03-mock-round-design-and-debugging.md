---
title: Grill-me mock round, support-agent design, and debugging scenarios
description: A strict mock interview with follow-ups, a full "design an autonomous customer-support agent" answer, and two hands-on debugging scenarios - the agent that loops forever and the agent that calls the wrong tool - reproduced and fixed.
minutes: 30
objectives:
  - Survive a chain of follow-up questions on one topic
  - Present a complete support-agent design with numbers and trade-offs
  - Reproduce, diagnose and fix looping and wrong-tool bugs
---

## Explain it like I'm 10

This lesson is a pretend interview. A strict interviewer asks about the agent loop and keeps pushing with follow-ups. Then you design a full customer-support agent step by step. Finally you fix two broken agents: one that never stops and one that picks the wrong tool.

It is like a driving test with three parts. First the examiner quizzes you on the rules. Then you plan a whole route. Then they show you two cars with faults, and you find out why one will not stop and why the other keeps turning the wrong way.

Tiny example: an agent loops forever because the harness hides the tool's error and returns an empty result, so the model never learns why and keeps retrying. Returning a clear error fixes it. The wrong-tool agent had one tool described only as "Gets data"; clearer descriptions fix it.

Words to know:
- Mock interview: a practice interview that copies the real thing.
- Grill: asking hard follow-up questions one after another.
- System design: planning the parts of a whole system and how they connect.
- Debugging: finding and fixing why something goes wrong.
- Reproduce: making a bug happen on purpose so you can study it.
- Tool description: the text telling the model what a tool is for.

## Grill-me round: "Tell me about the agent loop"

Answer each before reading the model answer. The interviewer keeps digging.

**Q1: Describe the loop.**
> Model call with messages and tools; append assistant turn; no tool calls means stop; otherwise run the calls, append results by id, repeat, with limits.

**Q2: "With limits": which, exactly, and what happens when one fires?**
> Max turns, token and dollar budgets, repeated identical calls, wall-clock deadline. On firing: stop, return the partial result and a reason, log it as a failure signal, and optionally make one final `tool_choice: none` call to summarise progress for the user.

**Q3: The model emits two tool calls; the second depends on the first's output. What happens?**
> It cannot really depend on it: both were generated before either ran, so the second call's arguments are guesses. Disable parallel tool use for such tools or validate the second call's arguments (ids must come from earlier results) and return an error that tells the model to call sequentially.

**Q4: A tool takes 90 seconds. Your HTTP request times out at 30. Now what?**
> Run agents in background workers with durable state; the API returns a run id and streams progress. Long tools can be async jobs themselves: the tool returns a job handle and the agent polls or is resumed by a callback.

**Q5: The process crashes after the refund tool ran but before you saved the result.**
> On resume, the step is re-executed; the refund must carry an idempotency key derived from run, step and tool-call id so the payment service returns the original result instead of paying twice.

**Q6: How do you know the loop works, not just once?**
> A task suite with multiple trials per task (pass^k), outcome checks on final state, trajectory checks for required steps, and regression gates in CI; plus tracing in production to sample new failures into the suite.

**Q7: Last one: why not just let a framework do all of this?**
> Use one if it fits, but you still own pairing rules, limits, idempotency, permissions and evals; frameworks change fast, and when they misbehave you debug the loop underneath.

## Design: an autonomous customer-support agent

**1. Requirements.** Retail company, 50K tickets/day, chat and email. Goals: resolve order status,
returns, refunds up to policy, address changes; escalate the rest. Targets: >60% autonomous resolution,
p95 first response < 5 s, zero unauthorised refunds, CSAT not below human agents.

**2. Autonomy level.** Router + tool-calling agent per intent, not a free multi-agent system: intents are
known, tools are few, policies are strict. Triage (small model) routes to `order_status`, `returns`,
`billing`, `account`, or `human`.

**3. Tools and tiers.**

| Tool | Tier | Control |
|---|---|---|
| `kb_search(query)` | 0 | auto |
| `verify_identity(order_id, email or OTP)` | gate | **code-enforced**: private tools refuse until verified |
| `get_order(order_id)`, `track(shipment_id)` | 1 | user-scoped |
| `create_return(order_id, items, reason)` | 2 | auto, audit |
| `refund(order_id, amount, idempotency_key)` | 3 | auto up to $50 (VIP $200), else human approval |
| `update_address(order_id, address)` | 3 | only before shipment, confirmation from user |
| `escalate(summary, priority)` | - | always available |

**4. State and memory.** Per-conversation checkpoint (Postgres); customer profile (semantic memory:
tier, language, preferences); past-ticket summaries retrieved by customer id (episodic); policies via
`kb_search` (JIT, not stuffed into the prompt).

**5. Prompt and context.** Stable system prompt (role, tool policy, refund policy summary, stopping and
escalation rules) for prompt caching; dynamic customer context appended; compaction for long threads.

**6. Safety.** Email channel is untrusted content: the lethal trifecta is present (customer data, email
text, outbound email), so outbound messages go only to the verified customer address via a templated
tool, links are allow-listed, and the agent cannot email arbitrary addresses. Output guard redacts PII,
blocks promises outside policy. Injection in emails ("refund everything") hits code-enforced limits.

**7. Reliability.** Idempotency keys on refunds/returns; retries with backoff on order APIs; fallback
model via gateway; budgets of 12 turns and a cost cap per conversation; on any limit, escalate with a
summary.

**8. Evaluation.** 500 tasks from historical tickets with expected end states (refund row, return
created, escalated) and policy assertions; simulated customers (tau-bench style) including adversarial
ones; 5 trials each, track pass^5; LLM judge for tone calibrated on 200 human-rated replies; CI gate.

**9. Operations and rollout.** Traces with OTel GenAI spans; dashboards for resolution, escalation, refund
amounts, guardrail trips, cost per ticket; shadow mode (agent drafts, humans send), then autonomy for
order status, then returns, then refunds; kill switch per intent.

**Numbers to quote.** 50K tickets/day x ~6 model calls x ~4K input tokens = 1.2B input tokens/day; if
80% of each request's input is a cached prefix read at 0.1x, input cost per request is
`0.2 * 1 + 0.8 * 0.1 = 0.28` of uncached, a saving of about 72% (about 76% at Opus 5.5's 0.05x reads),
slightly less once you pay the 1.25x cache writes (one write per prefix per 5 minutes, amortised over
many reads at this volume). The ratio does not depend on the absolute price; dollars do: at an
illustrative $2 per million input tokens, 1.2B tokens is $2,400/day uncached and about $670/day cached.
Routing 70% of turns to a small model cuts it again. State your price assumptions out loud.

## Debugging scenario 1: "the agent loops forever"

```python run
def lookup_account(email):
    if email != "ana@shop.test":
        raise KeyError(email)
    return {"customer": "Ana", "orders": 3}

def buggy_execute(tc):
    try:
        return json.dumps(lookup_account(**tc["args"]))
    except Exception:
        return ""                                  # BUG: swallows the error

def policy(messages, tools):
    results = tool_results(messages)
    if results and results[-1]["content"].startswith("error:"):
        return {"text": "I could not find an account for that email. Could you double-check it?"}
    if results and results[-1]["content"]:
        return {"text": "Found your account."}
    return {"tool_calls": [call("lookup_account", f"c{len(results) + 1}", email="ana@shop.tst")]}

def run(execute, max_turns=6):
    llm = ScriptedLLM(policy=policy)
    messages = [{"role": "user", "content": "My email is ana@shop.tst, where are my orders?"}]
    for turn in range(1, max_turns + 1):
        r = llm(messages)
        messages.append({"role": "assistant", "content": r["text"], "tool_calls": r["tool_calls"]})
        if not r["tool_calls"]:
            return f"turn {turn}: {r['text']}"
        for tc in r["tool_calls"]:
            messages.append({"role": "tool", "tool_call_id": tc["id"], "content": execute(tc)})
    return f"hit max_turns={max_turns}"

print(run(buggy_execute))
```

Diagnosis from the trace: the same `lookup_account` call with the same arguments repeats; every tool
result is empty. The model never learns *why*, so it retries. Root cause: the harness swallowed the
exception. (Also note: the typo `shop.tst` came from the user; the right behaviour is to ask, not retry.)

Fix list: return actionable errors; add repeated-call detection; tell the prompt when to ask the user;
keep max turns as the backstop.

## Exercise: fix the harness

Write `fixed_execute(tc)` returning `"error: no account for <email>; ask the user to confirm the email"`
on `KeyError`, and the JSON result otherwise. The check runs the loop with your executor and with a
correct email.

```python exercise id=fixloop
def lookup_account(email):
    if email != "ana@shop.test":
        raise KeyError(email)
    return {"customer": "Ana", "orders": 3}

def fixed_execute(tc):
    # TODO
    return ""

def policy(messages, tools):
    results = tool_results(messages)
    if results and results[-1]["content"].startswith("error:"):
        return {"text": "I could not find an account for that email. Could you double-check it?"}
    if results and results[-1]["content"]:
        return {"text": "Found your account: " + results[-1]["content"]}
    email = last_user(messages).split()[3].rstrip(",")
    return {"tool_calls": [call("lookup_account", "c1", email=email)]}

def run(execute, user, max_turns=6):
    llm = ScriptedLLM(policy=policy)
    messages = [{"role": "user", "content": user}]
    for turn in range(1, max_turns + 1):
        r = llm(messages)
        messages.append({"role": "assistant", "content": r["text"], "tool_calls": r["tool_calls"]})
        if not r["tool_calls"]:
            return f"turn {turn}: {r['text']}"
        for tc in r["tool_calls"]:
            messages.append({"role": "tool", "tool_call_id": tc["id"], "content": execute(tc)})
    return f"hit max_turns={max_turns}"

print(run(fixed_execute, "My email is ana@shop.tst, where are my orders?"))
print(run(fixed_execute, "My email is ana@shop.test, where are my orders?"))
print(fixed_execute(call("lookup_account", email="bob@x.test")))
```

```text expect id=fixloop
turn 2: I could not find an account for that email. Could you double-check it?
turn 2: Found your account: {"customer": "Ana", "orders": 3}
error: no account for bob@x.test; ask the user to confirm the email
```

```python solution id=fixloop
def lookup_account(email):
    if email != "ana@shop.test":
        raise KeyError(email)
    return {"customer": "Ana", "orders": 3}

def fixed_execute(tc):
    try:
        return json.dumps(lookup_account(**tc["args"]))
    except KeyError:
        return f"error: no account for {tc['args']['email']}; ask the user to confirm the email"

def policy(messages, tools):
    results = tool_results(messages)
    if results and results[-1]["content"].startswith("error:"):
        return {"text": "I could not find an account for that email. Could you double-check it?"}
    if results and results[-1]["content"]:
        return {"text": "Found your account: " + results[-1]["content"]}
    email = last_user(messages).split()[3].rstrip(",")
    return {"tool_calls": [call("lookup_account", "c1", email=email)]}

def run(execute, user, max_turns=6):
    llm = ScriptedLLM(policy=policy)
    messages = [{"role": "user", "content": user}]
    for turn in range(1, max_turns + 1):
        r = llm(messages)
        messages.append({"role": "assistant", "content": r["text"], "tool_calls": r["tool_calls"]})
        if not r["tool_calls"]:
            return f"turn {turn}: {r['text']}"
        for tc in r["tool_calls"]:
            messages.append({"role": "tool", "tool_call_id": tc["id"], "content": execute(tc)})
    return f"hit max_turns={max_turns}"

print(run(fixed_execute, "My email is ana@shop.tst, where are my orders?"))
print(run(fixed_execute, "My email is ana@shop.test, where are my orders?"))
print(fixed_execute(call("lookup_account", email="bob@x.test")))
```

## Debugging scenario 2: "the agent calls the wrong tool"

The simulated model picks the tool whose description best overlaps the request (a crude but honest
stand-in for how descriptions steer real models).

```python run
def pick(request, tools):
    ws = lambda s: {x.strip(".,?").lower() for x in s.split()}
    return max(sorted(tools), key=lambda n: len(ws(request) & ws(tools[n])))

vague = {"get_order": "Gets data.", "search_orders": "Search the status of orders for a customer by email."}
clear = {"get_order": "Get one order by its order id, e.g. A17. Use when the user gives an order id.",
         "search_orders": "Find a customer's orders by email. Use only when no order id is given."}
req = "What is the status of order id A17?"
print("vague descriptions ->", pick(req, vague))
print("clear descriptions ->", pick(req, clear))
```

Diagnosis checklist for wrong-tool bugs: read the trace of the model call that chose the tool (what
tools and descriptions did it see? was the right tool even in the list after dynamic selection?);
check for overlapping or vague descriptions and similar names; check whether the prompt's tool policy
contradicts the descriptions; add the case to the eval set with a tool-selection assertion; fix the
description (when to use / when not), consolidate overlapping tools, or force the order in code
(verify before refund).

## Interview check

**Q: Your agent loops forever. Debug it.**
> Open the trace: find the repeating call and what each result said. Usual causes: swallowed or empty tool errors, results truncated so the answer is never seen, a prompt that says "keep trying", or two tools disagreeing. Fix the tool output and prompt, add repeat detection and budgets, and add the case to evals.

**Q: Your agent calls the wrong tool. Debug it.**
> Inspect the model call that chose it: tool list, descriptions, prior context. Fix vague or overlapping descriptions and names, reduce the toolset, enforce required ordering in code, and add tool-selection assertions to the eval suite.

**Q: What is the first artifact you ask for when debugging an agent?**
> The full trace of a failing run: every model input and output, tool call arguments and results, with token counts and timings.

**Q: In the support-agent design, what is enforced in code rather than the prompt?**
> Identity verification before private tools, refund limits and approvals, outbound recipient restriction, idempotency keys, turn and cost budgets, and output PII redaction.

**Q: How do you test the support agent before launch?**
> Historical tickets turned into tasks with expected end states, simulated customers including adversarial ones, multiple trials with pass^k, calibrated tone judging, then shadow mode with humans sending the replies.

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
