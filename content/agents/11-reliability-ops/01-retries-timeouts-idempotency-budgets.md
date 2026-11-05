---
title: Retries, timeouts, idempotency and budgets
description: Making each step of an agent safe to repeat - exponential backoff with jitter for model and tool calls, timeouts, idempotency keys so a retried refund does not pay twice, and run-level budgets.
minutes: 15
objectives:
  - Implement retry with exponential backoff and jitter on retryable errors only
  - Make side-effecting tools idempotent with keys
  - Enforce per-run budgets for turns, tokens, dollars and time
---

## Explain it like I'm 10

Model calls and tools sometimes fail for silly reasons, like a busy server. So you try again, but carefully: only for errors that might fix themselves, waiting longer each time, giving up after a limit, and making sure repeating a step does not repeat its effect, like paying twice.

It is like knocking on a friend's door. If nobody answers, you wait and knock again. If a whole crowd knocks, everyone picks a random wait so they do not all knock together. And when you post a cheque, you write a number on it so the bank never cashes the same one twice.

Tiny example from the lesson: a "503 busy" error and a "429 too many requests" error are retried, then the call works. A "400 invalid order id" is never retried, because trying again cannot fix it. A refund sent twice with the same key "run1:step3" pays only once.

Words to know:
- Retry: trying a failed action again.
- Exponential backoff: doubling the longest allowed wait between tries.
- Jitter: picking a random wait so retries do not all collide.
- Timeout: a time limit after which you give up.
- Idempotency: doing something twice has the same effect as once.
- Idempotency key: an id, built from the run and step, that lets a service spot a repeat.
- Budget: a limit on turns, tokens, money or time per run.

## What fails

* **Model API**: 429 rate limits, 529/503 overloaded, 500s, timeouts, truncated streams.
* **Tools**: network errors, slow upstreams, partial failures.
* **Your process**: crashes and deploys mid-run (next lesson).

The SDKs retry some errors for you (the Anthropic and OpenAI Python SDKs retry connection errors, 408,
409, 429 and 5xx twice by default with backoff, configurable via `max_retries`; timeouts via `timeout`).
Tools are your job.

## Retry with backoff and jitter

Retry only **retryable** errors (timeouts, 429, 5xx), never validation errors or 4xx business errors.
Back off exponentially with **jitter** so many clients do not retry in lockstep, honour `retry-after`,
and cap attempts. The clock here is virtual so the output is deterministic.

```python run
import random

class Transient(Exception): pass
class Permanent(Exception): pass

def retry(fn, attempts=5, base=0.5, cap=8.0, rng=None, clock=None):
    for i in range(attempts):
        try:
            return fn()
        except Transient as e:
            if i == attempts - 1:
                raise
            delay = rng.uniform(0, min(cap, base * 2 ** i))      # "full jitter"
            clock.append(round(delay, 3))
            # real code: time.sleep(delay) or await asyncio.sleep(delay)

failures = iter([Transient("503"), Transient("429"), None])
def flaky():
    e = next(failures)
    if e: raise e
    return "ok"

rng, waits = random.Random(0), []
print(retry(flaky, rng=rng, clock=waits), "after waits", waits)

def broken():
    raise Permanent("400 invalid order id")
try:
    retry(broken, rng=rng, clock=waits)
except Permanent as e:
    print("not retried:", e)
```

## Idempotency: retries must not double the side effect

If `refund()` timed out, did it happen? Retrying blindly can refund twice. Solutions:

* **Idempotency keys**: the caller sends a key (Stripe's `Idempotency-Key` header); the server stores
  the first result per key and returns it for repeats.
* Derive the key **deterministically** from the run and step (`f"{run_id}:{step}:{tool_call_id}"`), so a
  resumed or retried run reuses it. A fresh random key per attempt defeats the purpose.
* Make reads naturally idempotent; make writes upserts or check-then-act with constraints.

## Budgets

A run-level budget object, checked before every model and tool call, bounds the damage of loops and
retries: max turns, max tokens, max dollars, max wall-clock, max calls per tool. When it trips, stop
with a reason and partial result (module 02).

## Exercise: an idempotent refund tool

Write `refund(order_id, amount, key)`. On the first call with a key, append `(order_id, amount)` to
`LEDGER` and store and return `{"refund_id": f"rf_{len(LEDGER)}", "amount": amount}`. A repeat with the
same key and same arguments returns the stored result without touching the ledger. The same key with
**different** arguments returns `{"error": "idempotency key reused with different arguments"}`.

```python exercise id=idem
LEDGER, KEYS = [], {}

def refund(order_id, amount, key):
    # TODO
    return {}

print(refund("A17", 30, "run1:step3"))
print(refund("A17", 30, "run1:step3"))       # retry after a timeout
print(refund("A17", 50, "run1:step3"))       # bug: key reuse
print(refund("B2", 10, "run1:step4"))
print("ledger:", LEDGER)
```

```text expect id=idem
{'refund_id': 'rf_1', 'amount': 30}
{'refund_id': 'rf_1', 'amount': 30}
{'error': 'idempotency key reused with different arguments'}
{'refund_id': 'rf_2', 'amount': 10}
ledger: [('A17', 30), ('B2', 10)]
```

```python solution id=idem
LEDGER, KEYS = [], {}

def refund(order_id, amount, key):
    if key in KEYS:
        args, result = KEYS[key]
        if args != (order_id, amount):
            return {"error": "idempotency key reused with different arguments"}
        return result
    LEDGER.append((order_id, amount))
    result = {"refund_id": f"rf_{len(LEDGER)}", "amount": amount}
    KEYS[key] = ((order_id, amount), result)
    return result

print(refund("A17", 30, "run1:step3"))
print(refund("A17", 30, "run1:step3"))
print(refund("A17", 50, "run1:step3"))
print(refund("B2", 10, "run1:step4"))
print("ledger:", LEDGER)
```

## Interview check

**Q: Which errors do you retry?**
> Transient ones: timeouts, connection errors, 429 (respecting retry-after), 5xx/overloaded. Not 400-class validation, auth or business-rule errors; those go back to the model as tool errors or fail the run.

**Q: Why jitter?**
> Without it, many clients that failed together retry together, causing synchronized load spikes (thundering herd). Randomised delays spread retries out.

**Q: How do you make an agent's refund tool safe to retry?**
> Pass an idempotency key derived from run id, step and tool-call id; the payment service stores the first result per key and returns it on repeats, rejecting the same key with different arguments.

**Q: What budgets do you enforce per run?**
> Turns, input/output tokens, dollar cost, wall-clock time and per-tool call counts, all checked before each call, with a clear stop reason and partial result when exceeded.

**Q: The model API is down for 10 minutes. What should your agent service do?**
> Bounded retries with backoff, then fail over to a secondary model or provider if configured (via a gateway), or park the run in a durable state and resume later, telling the user. Do not spin retries forever.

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
