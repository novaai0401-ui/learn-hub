---
title: Parallelization - sectioning and voting
description: Run independent LLM calls concurrently and aggregate them - sectioning splits a task into parts, voting repeats the same task for agreement (self-consistency) - with asyncio and a majority vote.
minutes: 13
objectives:
  - Implement sectioning with asyncio.gather and an aggregator
  - Implement voting with thresholds and tie handling
  - Explain self-consistency and when voting helps
---

## Explain it like I'm 10

Some jobs go faster or better if you ask the model several things at once. Sectioning splits one job into separate parts done side by side. Voting asks the same question several times and goes with the answer most of them agree on.

Sectioning is like three friends each writing one chapter of a group report at the same time. Voting is like asking five classmates the answer to a quiz question and going with what most of them say. Where the picture stops working: if the model has the same blind spot every time, all the votes can agree and still be wrong.

Tiny example: you ask "is this email spam?" five times. Four say yes and one says no. Majority says spam, and the 4 out of 5 split tells you how sure to be.

Words to know:
- Parallelization: running several model calls at the same time.
- Sectioning: splitting a task into different independent parts.
- Voting: repeating the same task and taking the most common answer.
- Self-consistency: voting over several reasoning attempts.
- Rate limit: the most calls a service lets you make in a period of time.
- Confidence signal: how strongly the votes agree.

## Two flavours

* **Sectioning**: split the work into independent pieces run in parallel. Example: one call answers the
  user while another screens the same input for policy violations (guardrails in parallel), or review a
  PR file by file.
* **Voting**: run the **same** task several times (different samples, prompts or models) and aggregate.
  Example: three reviewers flag a vulnerability; flag if two agree. **Self-consistency** (Wang et al.
  2022) samples several chains of thought and takes the majority final answer.

## Sectioning

```python run
import asyncio

async def llm_call(task, text):
    await asyncio.sleep(0)
    if task == "summary":
        return "Customer wants a refund for a damaged lamp."
    if task == "sentiment":
        return "negative"
    if task == "pii":
        return ["email"] if "@" in text else []

async def analyse(ticket):
    tasks = ["summary", "sentiment", "pii"]
    outs = await asyncio.gather(*(llm_call(t, ticket) for t in tasks))
    return dict(zip(tasks, outs))

print(asyncio.run(analyse("My lamp arrived broken!! mail me at a@x.io")))
```

Latency is the slowest call instead of the sum. Watch provider **rate limits**: fan-out multiplies
requests per second; bound it with a semaphore.

## Voting

```python run
from collections import Counter

samples = ["42", "42", "41", "42", "40"]          # five sampled final answers
votes = Counter(samples)
answer, n = votes.most_common(1)[0]
print(votes.most_common(), "->", answer, f"agreement={n / len(samples):.2f}")
```

Agreement is a cheap **confidence signal**: low agreement means escalate or think harder. Voting only
helps when errors are somewhat independent; five samples from the same model at temperature 0 just
repeat the same mistake. (Current Claude models no longer accept `temperature` / `top_p` / `top_k` at
all, a 400 from 2026-10-21; diversity there comes from the default sampling, varied prompts or different
models.)

## Exercise: vote with a threshold

Write `vote(answers, threshold)` returning `(winner, agreement)` where agreement is the winner's share
rounded to 2 decimals. If agreement is below `threshold` or the top two counts tie, return
`("escalate", agreement)`.

```python exercise id=vote
from collections import Counter

def vote(answers, threshold=0.5):
    # TODO
    return ("?", 0.0)

print(vote(["yes", "yes", "no"]))
print(vote(["a", "b", "a", "b"]))
print(vote(["a", "b", "c", "a", "d"]))
print(vote(["a", "b", "c", "a", "d"], threshold=0.4))
```

```text expect id=vote
('yes', 0.67)
('escalate', 0.5)
('escalate', 0.4)
('a', 0.4)
```

```python solution id=vote
from collections import Counter

def vote(answers, threshold=0.5):
    top = Counter(answers).most_common()
    winner, n = top[0]
    agreement = round(n / len(answers), 2)
    if agreement < threshold or (len(top) > 1 and top[1][1] == n):
        return ("escalate", agreement)
    return (winner, agreement)

print(vote(["yes", "yes", "no"]))
print(vote(["a", "b", "a", "b"]))
print(vote(["a", "b", "c", "a", "d"]))
print(vote(["a", "b", "c", "a", "d"], threshold=0.4))
```

## Interview check

**Q: Sectioning vs voting?**
> Sectioning runs different subtasks in parallel and combines them; voting runs the same task several times and aggregates for accuracy or confidence.

**Q: What is self-consistency?**
> Sample multiple reasoning chains at non-zero temperature and take the most common final answer. It improves accuracy on reasoning tasks at k times the cost.

**Q: When does voting not help?**
> When errors are correlated (same model, same prompt, temperature 0) or when answers are free-form and cannot be compared without a judge. Diversify prompts or models, or use an LLM judge to cluster answers.

**Q: Why run guardrails in parallel with the main call?**
> To avoid adding their latency: the main response is produced concurrently and only released if the guardrail passes (the OpenAI Agents SDK runs input guardrails alongside the agent and trips a tripwire to cancel).

**Q: Risk of fan-out?**
> Rate limits, cost multiplication and tail latency (you wait for the slowest). Bound concurrency, set timeouts per call and decide what to do with partial results.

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
