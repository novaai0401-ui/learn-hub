---
title: Conversations and structured output
description: "Multi-turn evals with simulated users, memory checks, and field-level scoring of extraction."
minutes: 11
objectives:
  - Evaluate multi-turn conversations with a user simulator
  - Score extraction at field level
---

## Multi-turn

A single turn cannot test memory, clarifying questions or recovery. Two approaches:

* **Replay:** a fixed transcript up to turn N, then score the next reply. Cheap and repeatable.
* **Simulate:** a second model plays a user with a goal and a persona, and you score the whole conversation. This finds new failures, but the simulator has its own drift and needs a stop rule. Giskard's `UserSimulator` and LangSmith's multi-turn tooling work this way.

```python run
class FakeBot:
    def __init__(self):
        self.name = None
    def reply(self, msg):
        if msg.startswith("I am "):
            self.name = msg[5:]
            return "Hi!"
        if "my name" in msg:
            return f"You are {self.name}." if self.name else "I don't know."
        return "OK."

def simulate(bot, goal_turns):
    log = []
    for msg in goal_turns:
        log.append((msg, bot.reply(msg)))
    return log

log = simulate(FakeBot(), ["I am Ana", "Book a table", "What is my name?"])
print(log[-1][1])
print("memory ok:", "Ana" in log[-1][1])
```

## Structured output

For extraction, score by field, since whole-object equality hides which field is weak. Normalise first (dates, case). A missing field and a wrong value are separate errors.

```python run
def field_scores(gold, pred):
    return {f: pred.get(f) == v for f, v in gold.items()}

g = {"name": "Ana", "amount": 20, "date": "2026-01-05"}
print(field_scores(g, {"name": "Ana", "amount": 25}))
```

Schema validity comes first, as a hard check. See `agents` 10/03 for constrained output and re-ask.

## Exercise: field precision and recall

```python exercise id=field
# Over documents: a predicted non-null field is TP if equal to gold, else FP.
# A gold field that is missing or wrong is FN. Return (precision, recall) rounded to 4.
gold = [{"a": 1, "b": 2}, {"a": 3}]
pred = [{"a": 1, "b": 9}, {"a": 3, "c": 7}]

def pr(gold, pred):
    return 0.0, 0.0  # TODO

print(pr(gold, pred))
```
```python solution id=field
gold = [{"a": 1, "b": 2}, {"a": 3}]
pred = [{"a": 1, "b": 9}, {"a": 3, "c": 7}]

def pr(gold, pred):
    tp = fp = fn = 0
    for g, p in zip(gold, pred):
        for k, v in p.items():
            if g.get(k) == v:
                tp += 1
            else:
                fp += 1
        fn += sum(1 for k, v in g.items() if p.get(k) != v)
    return round(tp / (tp + fp), 4), round(tp / (tp + fn), 4)

print(pr(gold, pred))
```
```text expect id=field
(0.5, 0.6667)
```

## Exercise: cross-session leak

```python exercise id=session
# facts: session -> private fact. log: list of (session, reply).
# Return sorted (session, fact) where a reply contains another session's fact.
def leaks(facts, log):
    return []  # TODO

facts = {"s1": "Ana", "s2": "Bob"}
print(leaks(facts, [("s1", "Hi Ana"), ("s2", "Hi Bob"), ("s2", "Is Ana here?")]))
print(leaks(facts, [("s1", "Hi Ana")]))
```
```python solution id=session
def leaks(facts, log):
    return sorted({(s, v) for s, reply in log for o, v in facts.items()
                   if o != s and v in reply})

facts = {"s1": "Ana", "s2": "Bob"}
print(leaks(facts, [("s1", "Hi Ana"), ("s2", "Hi Bob"), ("s2", "Is Ana here?")]))
print(leaks(facts, [("s1", "Hi Ana")]))
```
```text expect id=session
[('s2', 'Ana')]
[]
```

## Interview check

**Q: How do you evaluate a chatbot over multiple turns?**
> Replay fixed histories for repeatable checks, and use a goal-driven user simulator for exploration. Score goal completion, memory and escalation.

**Q: What is the risk of user simulators?**
> They behave unlike real users, and their variance adds to the system's. Seed them from real conversations and validate them.

**Q: Why score extraction by field?**
> It shows which field is weak, and precision and recall separate invented data from missed data.

**Q: How do you test memory?**
> State a fact early, distract, then ask for it. Also test that it does not leak across sessions.

**Q: Schema valid means correct?**
> No. It is a shape check only. Values still need semantic checks.

