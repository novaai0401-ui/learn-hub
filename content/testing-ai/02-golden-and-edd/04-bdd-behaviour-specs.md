---
title: BDD-style behaviour specs for LLM apps
description: "Given-When-Then for AI: business-readable scenarios with property checks instead of exact outputs."
minutes: 12
objectives:
  - Write Given-When-Then scenarios for an LLM feature
  - Map Then clauses to properties, not exact strings
  - Run a scenario suite with step definitions
---

## Explain it like I'm 10

BDD writes tests as short stories that non-programmers can read: Given some situation, When something happens, Then this should be true. For AI apps, the "then" checks properties of the answer, like "mentions the refund policy", instead of the exact words.

It is like a recipe card with a taste test. "Given flour and eggs, when you bake for 20 minutes, then the cake is golden and springy." You do not demand an identical cake every time, just one that has those qualities.

Tiny example: "Given a customer asks for a refund after 40 days, when the bot replies, then it says the 30-day limit has passed and is polite." Because answers vary, you run it 10 times and it passes 9, a scenario pass rate of 90 percent.

Words to know:
- BDD: behaviour-driven development, describing behaviour in plain examples.
- Given-When-Then: the three-part format for a scenario.
- Scenario: one example story of behaviour.
- Property check: testing a quality of the output, not exact text.
- Gherkin: the plain-language format used to write these scenarios.
- Pass rate: the share of runs that succeed.

## Why BDD fits

In BDD a scenario is a shared statement of behaviour that product, legal and engineering can all read. It fits LLM apps because the hard part is often agreeing what good means. The trick: **Then clauses state properties**, not sentences.

```gherkin
Feature: Refund assistant
  Scenario: Out-of-window refund
    Given a customer who bought 45 days ago
    When they ask for a refund
    Then the reply declines politely
    And the reply mentions the 30-day policy
    And no refund tool is called
```

Each Then becomes a check of a different strength: a tool assertion (exact), must-mention (rule), tone (judge).

```python run
def app(days, q):
    if days > 30:
        return {"text": "Sorry, our 30-day policy has passed.", "tools": []}
    return {"text": "Refund issued.", "tools": ["issue_refund"]}

STEPS = {
    "declines": lambda r: "sorry" in r["text"].lower(),
    "mentions policy": lambda r: "30-day" in r["text"],
    "no refund tool": lambda r: "issue_refund" not in r["tools"],
}

def scenario(name, days, thens):
    r = app(days, "refund please")
    results = {t: STEPS[t](r) for t in thens}
    print(name, "PASS" if all(results.values()) else f"FAIL {results}")

scenario("out of window", 45, ["declines", "mentions policy", "no refund tool"])
scenario("in window must not decline", 10, ["declines"])
```

## Real tooling

`pytest-bdd` or Cucumber step definitions can call your app and any evaluator. DeepEval's `GEval` takes a criterion in English, which reads like a Then clause:

```python
from pytest_bdd import then
from deepeval.metrics import GEval
from deepeval.test_case import LLMTestCase, SingleTurnParams

@then("the reply declines politely")
def declines(reply, question):
    m = GEval(name="polite decline",
              criteria="The actual output declines the request and stays courteous.",
              evaluation_params=[SingleTurnParams.INPUT, SingleTurnParams.ACTUAL_OUTPUT],
              threshold=0.7)
    m.measure(LLMTestCase(input=question, actual_output=reply))
    assert m.is_successful(), m.reason
```

Run each scenario several times and require a pass rate, since a judged Then inherits the judge's error. Keep outcomes such as "no refund tool is called" as hard, zero-tolerance steps.

## Exercise: scenario pass rate

```python exercise id=bdd
# runs: list of dicts {then_name: bool}. hard: set of zero-tolerance Thens.
# Pass if every hard Then is True in all runs AND the fraction of runs in which
# all Thens hold is >= threshold.
def passes(runs, hard, threshold):
    return False  # TODO

r1 = [{"tone": True, "tool": True}] * 9 + [{"tone": False, "tool": True}]
r2 = [{"tone": True, "tool": True}] * 9 + [{"tone": True, "tool": False}]
print(passes(r1, {"tool"}, 0.8))
print(passes(r2, {"tool"}, 0.8))
print(passes(r1, {"tool"}, 0.95))
```
```python solution id=bdd
def passes(runs, hard, threshold):
    if not all(r[h] for r in runs for h in hard):
        return False
    return sum(all(r.values()) for r in runs) / len(runs) >= threshold

r1 = [{"tone": True, "tool": True}] * 9 + [{"tone": False, "tool": True}]
r2 = [{"tone": True, "tool": True}] * 9 + [{"tone": True, "tool": False}]
print(passes(r1, {"tool"}, 0.8))
print(passes(r2, {"tool"}, 0.8))
print(passes(r1, {"tool"}, 0.95))
```
```text expect id=bdd
True
False
False
```

## Interview check

**Q: How is BDD useful for LLM apps?**
> It makes "good" explicit and reviewable by non-engineers, and it forces properties instead of exact strings.

**Q: What should a Then clause never be?**
> An exact reply. That couples the spec to wording. State facts, constraints and actions.

**Q: How do you mix hard and soft expectations?**
> Tool and safety steps are zero-tolerance across all runs. Tone goes through a judge with a pass-rate threshold over repeats.

**Q: Who writes the scenarios?**
> Product and domain experts with engineers. The output doubles as acceptance criteria and part of the golden set.

**Q: What are the limits?**
> Scenarios cover what you thought of. They do not measure population quality as a sampled dataset does, so they sit alongside evals.

