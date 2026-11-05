---
title: Reflection, self-critique and Reflexion
description: Let the agent critique its own attempt and try again. Plain self-refine, Reflexion's verbal memory of past failures across trials, why external signals (tests, tools) beat pure introspection, and a Reflexion loop with a test oracle.
minutes: 15
objectives:
  - Distinguish self-refine (within an attempt) from Reflexion (across trials)
  - Implement a Reflexion loop with an episodic memory of reflections
  - Explain when self-critique fails and what to ground it in
---

## Explain it like I'm 10

An agent can look at its own attempt, find what went wrong, and try again. This works best when something outside the agent, like a test, says whether the attempt really worked, because a model judging itself can fool itself.

It is like baking a cake. You can taste it yourself and guess, but a thermometer in the middle tells you for sure if it is cooked. Reflexion adds a notebook: after each failed cake you write "too much sugar last time", and you read your notes before the next try.

Tiny example: try 1 writes add(a, b) as abs(a) + abs(b). The tests say 2 of 3 pass, because add(-1, 1) gave 2 instead of 0. The agent notes "do not take abs; negatives must stay negative". Try 2 reads that note, writes a + b, and all 3 tests pass.

Words to know:
- Reflection: the agent critiquing its own work.
- Self-refine: improving an answer using the model's own feedback.
- Reflexion: keeping written lessons from past failed tries and using them next time.
- Episodic memory: memory of specific past attempts.
- Test oracle: something outside the model that decides pass or fail.
- Grounding: tying feedback to real evidence, not just the model's opinion.
- Sandbox: a safe closed-off place to run code.

## Three flavours

| Technique | Loop | Feedback source |
|---|---|---|
| Self-refine (Madaan et al. 2023) | draft -> critique -> revise, same episode | the model itself |
| Evaluator-optimizer (module 05) | generator and separate evaluator | another prompt/model or code |
| **Reflexion** (Shinn et al. 2023) | full attempt -> evaluate -> write a **verbal reflection** -> store it -> new attempt with reflections in context | an evaluator (tests, env reward, LLM) plus the model's own reflection |

Reflexion is "reinforcement learning through words": no weights change; the lesson learned is stored as
text in an **episodic memory** and prepended to the next trial. On HumanEval the paper reported 91%
pass@1 versus 80% for the GPT-4 baseline, with unit tests as the evaluator.

## Why grounding matters

Research on self-correction (Huang et al. 2023, "LLMs cannot self-correct reasoning yet") found that
without external feedback, models asked to "check your answer" often change correct answers to wrong
ones. Reflection works when the critique is grounded in a **signal the model could not fake**: failing
tests, a tool error, a schema violation, a retrieved fact that contradicts the claim.

## Reflexion with a test oracle

The actor writes a function; tests evaluate it; on failure the model writes a reflection that the next
trial sees.

```python run
TESTS = [((2, 3), 5), ((-1, 1), 0), ((0, 0), 0)]

def run_tests(src):
    env = {}
    exec(src, env)
    fails = [(args, exp, env["add"](*args)) for args, exp in TESTS if env["add"](*args) != exp]
    return fails

def actor(messages, tools):
    reflections = [m["content"] for m in messages if m["content"].startswith("REFLECTION")]
    if not reflections:
        return {"text": "def add(a, b):\n    return abs(a) + abs(b)"}
    return {"text": "def add(a, b):\n    return a + b"}

def reflect(fails):
    args, exp, got = fails[0]
    return f"REFLECTION: add{args} returned {got}, expected {exp}. Do not take abs(); negatives must stay negative."

llm = ScriptedLLM(policy=actor)
memory = []                                 # episodic memory of reflections, persists across trials
for trial in range(1, 4):
    messages = [{"role": "user", "content": m} for m in memory] + [{"role": "user", "content": "Write add(a, b)."}]
    src = llm(messages)["text"]
    fails = run_tests(src)
    print(f"trial {trial}: {len(TESTS) - len(fails)}/{len(TESTS)} tests pass")
    if not fails:
        break
    memory.append(reflect(fails))
    print("  stored:", memory[-1])
```

> `exec` is fine here on scripted code. A real coding agent runs model-written code in a **sandbox**
> (module 08 and 10), never `exec` in your server process.

## Exercise: Reflexion loop with a memory cap

Write `reflexion(attempt, evaluate, max_trials, memory_size)`. Each trial calls
`attempt(reflections)` (the list of the last `memory_size` reflections), then `evaluate(output)` which
returns `(ok, reflection_text)`. Return `(trial_number, output)` on success or `(None, reflections)`
after `max_trials`. Keep only the most recent `memory_size` reflections.

```python exercise id=reflexion
def reflexion(attempt, evaluate, max_trials=4, memory_size=2):
    reflections = []
    # TODO
    return (None, reflections)

def attempt(refl):
    return "v" + str(len(refl))

def evaluate_needs(k):
    return lambda out: (out == f"v{k}", f"r-after-{out}")

print(reflexion(attempt, evaluate_needs(2)))
print(reflexion(attempt, evaluate_needs(3)))
```

```text expect id=reflexion
(3, 'v2')
(None, ['r-after-v2', 'r-after-v2'])
```

```python solution id=reflexion
def reflexion(attempt, evaluate, max_trials=4, memory_size=2):
    reflections = []
    for trial in range(1, max_trials + 1):
        out = attempt(list(reflections))
        ok, text = evaluate(out)
        if ok:
            return (trial, out)
        reflections = (reflections + [text])[-memory_size:]
    return (None, reflections)

def attempt(refl):
    return "v" + str(len(refl))

def evaluate_needs(k):
    return lambda out: (out == f"v{k}", f"r-after-{out}")

print(reflexion(attempt, evaluate_needs(2)))
print(reflexion(attempt, evaluate_needs(3)))
```

The second case shows a real limitation: with memory capped at 2 the attempt can never produce `v3`.
Bounded memory is necessary for context, but it can also discard the lesson that mattered.

## Interview check

**Q: Explain Reflexion.**
> After each failed trial, an evaluator scores the attempt and the model writes a natural-language reflection on what went wrong; reflections are stored in an episodic memory and included in the next trial's context. Learning happens in-context, with no weight updates.

**Q: Does "review your answer" always improve results?**
> No. Without an external signal, self-correction can make reasoning worse. Ground critique in tests, tool results, retrieved evidence or a calibrated judge.

**Q: Self-refine vs Reflexion?**
> Self-refine iterates on one output within an episode using the model's own feedback. Reflexion runs whole new trials and carries verbal lessons across them, usually with an external evaluator.

**Q: How do you stop reflection loops from running forever?**
> Max trials, a budget, stop on no improvement (same failures twice), and bounded reflection memory.

**Q: Where would you use reflection in a production agent?**
> Coding agents (tests fail -> reflect -> fix), data extraction (schema validation fails), and post-task "lessons learned" written to long-term procedural memory for future runs.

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
