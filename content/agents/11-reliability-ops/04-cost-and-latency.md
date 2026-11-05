---
title: Cost and latency optimisation
description: Where an agent's money and seconds go, and the levers - model routing and cascades, prompt caching, response caching, fewer turns via better tools, parallel calls, smaller and distilled models, streaming and batch APIs - with the arithmetic.
minutes: 15
objectives:
  - Break an agent's cost into input, cached, output and tool costs
  - Compute prompt-caching savings with cache write and read multipliers
  - Choose the right lever for a cost or latency target
---

## Explain it like I'm 10

Agents can get slow and expensive, because they call models many times with more and more text. This lesson shows where the money and seconds go, and the tricks to cut both.

It is like running a food stall. Reusing ingredients you already chopped saves time. Asking a junior cook for easy orders and the head chef only for hard ones saves money. Showing customers their food as each part is ready makes the wait feel shorter, even though cooking takes just as long.

Tiny example from the lesson: every turn sends the same 10,000-token instructions. With prompt caching, the first turn costs a little extra (1.25 times) to store them, and later turns read them for about a tenth of the price. Over 10 turns that saves about 75%, but for a single turn caching costs more, not less.

Words to know:
- Latency: how long you wait.
- Token: a small chunk of text; you pay per token.
- Prompt caching: the service remembering an identical start of a prompt so it is cheaper next time.
- Response caching: saving full answers to reuse for the same question.
- Model routing: sending each request to the cheapest model that can handle it.
- Cascade: try a small model first and move to a bigger one only if it is unsure.
- Streaming: showing the answer piece by piece as it is written.
- Batch API: sending many requests to run later at about half the price.

## Where it goes

Per run: `sum over turns (input_tokens * p_in + output_tokens * p_out) + tool costs`, and input grows
every turn. Latency: `sum over sequential turns (time to first token + output_tokens / tokens_per_sec) +
tool latency`. Output tokens are typically about 4-5x the price of input tokens and dominate latency.

## Levers

| Lever | Saves | Notes |
|---|---|---|
| **Fewer turns** | both | task-level tools, better descriptions, parallel tool calls, plan once |
| **Prompt caching** | input cost, time to first token | stable prefix (tools, system, early history) reused across turns |
| **Model routing / cascades** | cost | small model by default, escalate to a large one on hard turns or low confidence |
| **Response caching** | both | exact or semantic cache of tool results and whole answers (careful with personalised data) |
| **Context trimming** | input cost, quality | compaction, tool-result clearing (module 07) |
| **Shorter outputs** | latency, cost | concise tool args, `max_tokens`, no verbose reasoning where not needed |
| **Smaller / fine-tuned models** | cost, latency | distil a large model's trajectories into a small model for a narrow task |
| **Batch APIs** | ~50% cost | offline work only (evals, backfills), results within hours |
| **Streaming** | perceived latency | show progress and partial text; does not reduce total time |

## Prompt caching arithmetic

Anthropic prompt caching: mark a breakpoint with `cache_control: {"type": "ephemeral"}`; cache
**writes** cost 1.25x the base input price (5-minute TTL; a 1-hour TTL costs 2x), cache **reads** cost
about 0.1x on most models (newer premium models discount reads further: 0.05x on Claude Opus 5.5,
0.025x on Fable 5.1). Prefixes must be byte-identical (render order tools, system, messages) and above a
model-dependent minimum length (512 to 4096 tokens); shorter prefixes silently do not cache. Verify with
`usage.cache_read_input_tokens`. OpenAI caches prefixes of 1024+ tokens automatically with a discount on
cached input. Check current pricing pages; the code below uses 1.25x / 0.1x.

```python run
P_IN = 3 / 1_000_000          # illustrative $ per input token
def run_cost(prefix, new_per_turn, turns, cached):
    if not cached:
        return turns * (prefix + new_per_turn) * P_IN
    write = prefix * 1.25 * P_IN
    reads = (turns - 1) * prefix * 0.10 * P_IN
    return write + reads + turns * new_per_turn * P_IN

for turns in (1, 2, 10):
    a, b = run_cost(10_000, 500, turns, False), run_cost(10_000, 500, turns, True)
    print(f"turns={turns:2d} uncached=${a:.4f} cached=${b:.4f}")
```

One turn is *more* expensive with caching (the write premium); caching pays from the second hit. In a
real agent the growing history can also be cached by moving the breakpoint forward each turn.

```python
resp = client.messages.create(
    model=MODEL, max_tokens=1024,
    system=[{"type": "text", "text": LONG_STABLE_INSTRUCTIONS, "cache_control": {"type": "ephemeral"}}],
    tools=TOOLS, messages=messages,
)
print(resp.usage.cache_creation_input_tokens, resp.usage.cache_read_input_tokens)
```

## Routing with a cascade

```python run
def small_model(q):
    return ("42", 0.95) if "simple" in q else ("not sure", 0.30)
def large_model(q):
    return ("detailed answer", 0.90)

COST = {"small": 0.0002, "large": 0.01}
def cascade(q, threshold=0.7):
    ans, conf = small_model(q)
    if conf >= threshold:
        return ans, COST["small"]
    ans, _ = large_model(q)
    return ans, COST["small"] + COST["large"]

qs = ["simple sum"] * 8 + ["hard legal question"] * 2
total = sum(cascade(q)[1] for q in qs)
print(f"cascade ${total:.4f} vs always-large ${len(qs) * COST['large']:.4f}")
```

The cascade only helps if the small model's confidence is **calibrated**; measure escalation rate and
the quality of non-escalated answers on an eval set.

## Exercise: caching savings

Using `run_cost` semantics above, write `savings(prefix, new, turns)` returning the percentage saved by
caching, rounded to 1 decimal. Print it for (10000, 500, 10), (10000, 500, 1) and (2000, 2000, 5).

```python exercise id=cache
P_IN = 3 / 1_000_000
def run_cost(prefix, new_per_turn, turns, cached):
    if not cached:
        return turns * (prefix + new_per_turn) * P_IN
    return (prefix * 1.25 + (turns - 1) * prefix * 0.10 + turns * new_per_turn) * P_IN

def savings(prefix, new, turns):
    return 0.0  # TODO

print(savings(10000, 500, 10))
print(savings(10000, 500, 1))
print(savings(2000, 2000, 5))
```

```text expect id=cache
74.8
-23.8
33.5
```

```python solution id=cache
P_IN = 3 / 1_000_000
def run_cost(prefix, new_per_turn, turns, cached):
    if not cached:
        return turns * (prefix + new_per_turn) * P_IN
    return (prefix * 1.25 + (turns - 1) * prefix * 0.10 + turns * new_per_turn) * P_IN

def savings(prefix, new, turns):
    a, b = run_cost(prefix, new, turns, False), run_cost(prefix, new, turns, True)
    return round((1 - b / a) * 100, 1)

print(savings(10000, 500, 10))
print(savings(10000, 500, 1))
print(savings(2000, 2000, 5))
```

By hand for the last one: uncached `5 * 4000 = 20000` tokens; cached `2000*1.25 + 4*2000*0.1 + 5*2000 = 2500 + 800 + 10000 = 13300`;
saving `1 - 13300/20000 = 33.5%`. With a short prefix and big per-turn additions, caching the system prompt alone saves little: cache the growing history too.

## Interview check

**Q: Your agent costs too much. Where do you start?**
> Measure per-run token breakdown from traces. Usually: cut turns (better tools, parallel calls), cache the stable prefix, trim context (tool-result clearing), route easy turns to a smaller model, and cap output length. Validate each change on the eval set.

**Q: How does prompt caching work and when does it not help?**
> The provider caches the processed prefix; later requests with an identical prefix read it at a fraction of the price and with lower time to first token. It does not help with one-off requests (write premium), prefixes below the minimum, or prompts whose early part changes every request.

**Q: What is a model cascade?**
> Try a cheap model first and escalate to a stronger one when confidence is low or a check fails. It needs calibrated confidence or a verifier.

**Q: How do you reduce perceived latency?**
> Stream tokens and progress events, run independent tools in parallel, use a fast model for the first response, and precompute or cache common tool results.

**Q: When do you fine-tune a smaller model for an agent?**
> When a narrow, high-volume task is stable and you have many good trajectories (from a large model or humans) to distil; it cuts cost and latency but adds a training and evaluation pipeline.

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
