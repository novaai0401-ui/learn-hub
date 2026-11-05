---
title: The tool landscape
description: "How to pick an eval tool, a comparison, and the shared model behind them."
minutes: 10
objectives:
  - Compare the main tools by what they do best
  - Map any tool onto the common shape
---

## Explain it like I'm 10

There are many tools for testing AI apps. They look different but share the same idea underneath: a set of examples, a task to run, scorers to grade, and a report. This lesson helps you pick one by asking what you need.

It is like choosing a sports kit. A football, cricket and tennis kit look different, but each has something to play with, rules, a scoreboard and a results sheet. You pick based on the game you are playing, your team, and your budget.

Tiny example: a team needs tests in CI, written as config files, with no paid service. One tool fits that well. Another team wants a hosted dashboard to share results with managers, so a hosted tool fits better.

Words to know:
- Eval tool: software that runs and scores AI evaluations.
- Dataset: the list of test examples.
- Scorer: the function that grades an output.
- CI: continuous integration, automatic checks run on every change.
- Hosted: run by a company on its servers, often with a web dashboard.
- Open source: code anyone can read, use and change.

APIs below were checked against official docs in October-November 2026. These tools move quickly, so verify before you quote one.

| Tool | Form | Best at | Notes |
|---|---|---|---|
| promptfoo | CLI, YAML, Node | Prompt/provider comparison, red teaming in CI | Established. Open source. On 9 March 2026 promptfoo said it had agreed to be acquired by OpenAI, subject to customary closing conditions, and that it stays open source. I found no closing announcement, so say "agreed", not "owned" |
| DeepEval | Python, pytest-like | Unit-test style evals, many metrics | `deepeval test run` |
| Ragas | Python | RAG metrics | Collections API is the recommended one |
| LangSmith | SaaS + SDK | LangChain teams; tracing, datasets, online evals | Framework-agnostic SDK |
| Braintrust | SaaS + SDK | Experiment comparison, team workflow | `Eval(...)`, `bt eval` |
| Inspect | Python, UK AISI and Meridian Labs | Rigorous evals, sandboxes, safety research | `inspect eval` |
| Giskard | Python, Hub | Scenario checks, vulnerability scanning | v3 (Python 3.12+) is newer: `giskard.checks`, `giskard.scan`. PyPI still classes it Beta |

**How to pick:** where do your people work (YAML or Python)? Is tracing or CI the first need? Self-hosting and data residency? Red team needed? Own your datasets in plain files so that a tool swap is cheap.

```python run
TOOLS = {
    "promptfoo": {"prompts": "prompts", "data": "tests", "metric": "assert"},
    "deepeval": {"data": "LLMTestCase", "metric": "metrics"},
    "inspect": {"data": "dataset", "task": "solver", "metric": "scorer"},
    "braintrust": {"data": "data", "task": "task", "metric": "scores"},
}
for t in sorted(TOOLS):
    print(t, "->", TOOLS[t]["data"], "/", TOOLS[t]["metric"])
```

## Exercise: pick a tool

```python exercise id=pick
# need: set of needs. Return tools (sorted) whose capabilities include all needs.
CAPS = {"promptfoo": {"yaml", "redteam", "ci"}, "deepeval": {"python", "ci", "metrics"},
        "inspect": {"python", "sandbox", "ci"}, "giskard": {"python", "redteam", "ci"}}

def pick(need):
    return []  # TODO

print(pick({"redteam", "ci"}))
print(pick({"python", "sandbox"}))
print(pick({"yaml", "sandbox"}))
```
```python solution id=pick
CAPS = {"promptfoo": {"yaml", "redteam", "ci"}, "deepeval": {"python", "ci", "metrics"},
        "inspect": {"python", "sandbox", "ci"}, "giskard": {"python", "redteam", "ci"}}

def pick(need):
    return sorted(t for t, c in CAPS.items() if need <= c)

print(pick({"redteam", "ci"}))
print(pick({"python", "sandbox"}))
print(pick({"yaml", "sandbox"}))
```
```text expect id=pick
['giskard', 'promptfoo']
['inspect']
[]
```

## Interview check

**Q: Which eval tool would you pick?**
> It depends: promptfoo for YAML prompt comparison and red team in CI, DeepEval for pytest-style metrics, Ragas for RAG, LangSmith or Braintrust for team experiments and tracing, Inspect for rigorous sandboxed evals.

**Q: What is the shared shape?**
> Dataset, task, scorer, experiment. Learn it once.

**Q: How do you avoid lock-in?**
> Keep datasets and rubrics in plain files, and keep app code free of the tool's types.

**Q: Which is the biggest risk with built-in metrics?**
> Trusting them unvalidated. Each is a judge with a hidden prompt, so calibrate on your data.

**Q: Why is vendor neutrality a question for promptfoo?**
> A model vendor agreed to buy it in March 2026, subject to closing, so watch support for other models and the licence over time. The project says it stays open source. Separately, its red-team attack generation defaults to an OpenAI provider, which you can change.

