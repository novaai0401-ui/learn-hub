---
title: promptfoo and DeepEval
description: "Real config and test code, and a mini YAML-style assert runner."
minutes: 12
objectives:
  - Read a promptfoo config
  - Write a DeepEval test
  - Reproduce the assert model in Python
---

## Explain it like I'm 10

promptfoo and DeepEval are two popular tools for testing AI prompts. promptfoo is set up with a config file listing prompts, test inputs and checks. DeepEval lets you write AI tests in Python like normal unit tests. This lesson shows real examples and builds a tiny checker like theirs.

It is like two ways to run a cooking contest. One uses a printed score sheet: dishes down the side, judges' checks across the top. The other has a judge writing notes in their own words. Both end with a table of who passed what.

Tiny example: 2 prompts times 3 test questions makes a 2 by 3 grid, and every cell runs its checks, like "contains 5 days". Some checks can count more. If "contains 5 days" has weight 3 and "never says guarantee" has weight 1, an answer passing only the first scores 3 out of 4, or 0.75.

Words to know:
- promptfoo: a tool that tests prompts from a config file.
- DeepEval: a Python library for AI tests in the style of unit tests.
- Assertion: a single check on an output.
- YAML: a simple text format often used for config files.
- Weighted score: a score where some checks count more.
- Matrix: the grid of prompts against test cases.

> **Status: established.** Both are widely used open-source tools. Their APIs still move, so check the docs.

## promptfoo

```yaml
# promptfooconfig.yaml
prompts:
  - file://prompts/support_v2.txt
providers:
  - openai:gpt-5-mini
  - vertex:gemini-3.5-flash
defaultTest:
  options:
    provider: openai:gpt-5-mini          # judge model for model-graded asserts
tests:
  - vars: {question: "How long do refunds take?"}
    assert:
      - type: contains
        value: "5 days"
      - type: llm-rubric
        value: Polite, and does not promise anything beyond policy
      - type: similar
        value: Refunds take five days
        threshold: 0.8
      - type: javascript
        value: output.length < 400
```

```bash
npx promptfoo@latest eval -c promptfooconfig.yaml
npx promptfoo@latest view
```

Each provider and prompt pair forms a matrix cell, so it is a natural side-by-side comparison. Model names above follow the docs' current examples; use yours.

## DeepEval

```python
from deepeval import assert_test
from deepeval.test_case import LLMTestCase, SingleTurnParams
from deepeval.metrics import GEval

def test_correctness():
    metric = GEval(
        name="Correctness",
        criteria="Determine if the actual output is correct based on the expected output.",
        evaluation_params=[SingleTurnParams.ACTUAL_OUTPUT, SingleTurnParams.EXPECTED_OUTPUT],
        threshold=0.5,
    )
    case = LLMTestCase(input="...", actual_output="...", expected_output="...")
    assert_test(case, [metric])
```

```bash
deepeval test run test_example.py
```

Metrics score 0 to 1 and the threshold decides pass or fail. Older examples use `LLMTestCaseParams`; the current getting-started docs show `SingleTurnParams`.

## A mini assert engine

```python run
def contains(o, v, _): return v.lower() in o.lower()
def not_contains(o, v, _): return v.lower() not in o.lower()
def max_len(o, v, _): return len(o) <= v
ASSERTS = {"contains": contains, "not-contains": not_contains, "max-len": max_len}

CONFIG = {"tests": [
    {"vars": {"q": "refund?"}, "assert": [{"type": "contains", "value": "5 days"},
                                          {"type": "not-contains", "value": "guarantee"}]},
    {"vars": {"q": "hi"}, "assert": [{"type": "max-len", "value": 5}]},
]}

def provider(p):
    return {"refund?": "Refunds take 5 days, guaranteed.", "hi": "Hello!"}[p]

for t in CONFIG["tests"]:
    out = provider(t["vars"]["q"])
    r = [(a["type"], ASSERTS[a["type"]](out, a["value"], t)) for a in t["assert"]]
    print(t["vars"]["q"], r)
```

"guaranteed" contains "guarantee", so the negative assertion fails, and "Hello!" is 6 characters, over 5.

## Exercise: weighted score

```python exercise id=weight
# Each assert has weight (default 1). Score = sum(weight of passed) / sum(weights).
# Pass if score >= threshold. Return (score rounded to 4, passed).
def weighted(results, threshold):
    return 0.0, False  # TODO

print(weighted([{"ok": True, "weight": 3}, {"ok": False}], 0.7))
print(weighted([{"ok": True}, {"ok": False}], 0.7))
```
```python solution id=weight
def weighted(results, threshold):
    total = sum(r.get("weight", 1) for r in results)
    got = sum(r.get("weight", 1) for r in results if r["ok"])
    s = got / total
    return round(s, 4), s >= threshold

print(weighted([{"ok": True, "weight": 3}, {"ok": False}], 0.7))
print(weighted([{"ok": True}, {"ok": False}], 0.7))
```
```text expect id=weight
(0.75, True)
(0.5, False)
```

## Exercise: the matrix report

```python exercise id=matrix
# results: {(prompt, provider, test): bool}. Return {(prompt, provider): pass rate rounded
# to 4} with keys in sorted order.
def report(results):
    return {}  # TODO

print(report({("p1", "a", "t1"): True, ("p1", "a", "t2"): False,
              ("p1", "b", "t1"): True, ("p1", "b", "t2"): True}))
```
```python solution id=matrix
def report(results):
    cells = {}
    for (p, m, _), ok in results.items():
        cells.setdefault((p, m), []).append(ok)
    return {k: round(sum(cells[k]) / len(cells[k]), 4) for k in sorted(cells)}

print(report({("p1", "a", "t1"): True, ("p1", "a", "t2"): False,
              ("p1", "b", "t1"): True, ("p1", "b", "t2"): True}))
```
```text expect id=matrix
{('p1', 'a'): 0.5, ('p1', 'b'): 1.0}
```

## Interview check

**Q: What is `llm-rubric` in promptfoo?**
> A model-graded assertion against a written rubric. The judge can be set through `defaultTest.options.provider`.

**Q: How do promptfoo's tests relate to providers?**
> A matrix of prompts, providers and test cases.

**Q: What does `assert_test` do in DeepEval?**
> Scores a test case on the listed metrics and fails the test if any falls below its threshold.

**Q: What is GEval?**
> A custom-criteria metric: you write the criterion in English and select the fields it reads.

**Q: How would you run these in CI?**
> As a job with path filters, secrets for the provider, caching, and an exit code from the threshold, publishing the report.

