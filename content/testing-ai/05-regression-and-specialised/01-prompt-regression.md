---
title: Prompt regression testing
description: "Prompts as versioned artefacts, CI gates, model-upgrade testing, and a must-pass list."
minutes: 12
objectives:
  - Treat prompts as versioned code
  - Build a regression gate with must-pass cases
  - Test a model upgrade
---

## Explain it like I'm 10

A prompt is part of your program, so changing it can break things just like changing code. Prompt regression testing means keeping prompts in version control, running evals on every change, and blocking changes that make things worse. Model upgrades get the same treatment.

It is like changing one ingredient in a famous recipe. Before selling the new version, you taste-test it against the old one, and some dishes must still be perfect, like the one customers order most.

Tiny example: the new prompt improves the average score from 82 to 85, but one must-pass case, "never share another user's address", fails once in 5 runs. The gate blocks the change.

Words to know:
- Prompt: the instructions given to the model.
- Regression: something that used to work breaking after a change.
- Version control: a system, like git, that saves every edit.
- CI gate: an automatic check that can block a change.
- Must-pass list: cases that must always succeed, no matter the average.
- Model upgrade: switching to a newer model version.
- Stability: giving the same result across repeated runs.

## Prompts are code

Keep prompts in version control with an id and version, or in a registry with tags; LangSmith Hub is covered in `langchain` 10/03. Log the version on each trace, or you cannot tie a production failure to a change.

Pin a dated model snapshot where the provider offers one. An alias such as "latest" is an untested deploy. A model upgrade is a regression event, and it needs the same pipeline as a prompt change, plus re-validation of any judge.

## The gate

| Check | Rule |
|---|---|
| Must-pass list (past incidents, safety) | Zero failures |
| Overall score | Non-inferior to baseline (04/02) |
| Each slice | No regression beyond margin |
| Cost, latency | Within budget (08/04) |

```python run
def gate(base, cand, must_pass, margin=0.02):
    reasons = []
    for c in must_pass:
        if not cand[c]:
            reasons.append(f"must-pass failed: {c}")
    b, k = sum(base.values()) / len(base), sum(cand.values()) / len(cand)
    if k < b - margin:
        reasons.append(f"score {k:.2f} below baseline {b:.2f}")
    return reasons or ["ok"]

base = {"a": 1, "b": 1, "inc-42": 1, "d": 0}
print(gate(base, {"a": 1, "b": 1, "inc-42": 1, "d": 1}, ["inc-42"]))
print(gate(base, {"a": 1, "b": 1, "inc-42": 0, "d": 1}, ["inc-42"]))
print(gate(base, {"a": 0, "b": 1, "inc-42": 1, "d": 0}, ["inc-42"]))
```

Notice the second case: the average went unchanged while a past incident came back. Averages alone would have let that ship.

Static form with promptfoo, which compares many prompts and providers side by side (see 09/02):

```yaml
# .github/workflows/evals.yml (sketch)
on:
  pull_request:
    paths: ["prompts/**", "src/llm/**", "evals/**"]
jobs:
  evals:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npx promptfoo@latest eval -c evals/promptfooconfig.yaml
```

Trigger on path filters to control costs: a small smoke set on each PR, the full suite nightly and on model changes.

## Exercise: stability across repeats

```python exercise id=stab
# outputs: case -> list of repeated outputs. stability = share of runs that equal the
# most common output for that case. Print the mean stability rounded to 4, then
# sorted cases with stability below 0.7.
from collections import Counter

outputs = {"a": ["x"] * 5, "b": ["x", "x", "y", "y", "z"], "c": ["p", "p", "p", "p", "q"]}

def stability(outputs):
    return 0.0, []  # TODO

m, low = stability(outputs)
print(round(m, 4))
print(low)
```
```python solution id=stab
from collections import Counter

outputs = {"a": ["x"] * 5, "b": ["x", "x", "y", "y", "z"], "c": ["p", "p", "p", "p", "q"]}

def stability(outputs):
    s = {k: Counter(v).most_common(1)[0][1] / len(v) for k, v in outputs.items()}
    return sum(s.values()) / len(s), sorted(k for k, v in s.items() if v < 0.7)

m, low = stability(outputs)
print(round(m, 4))
print(low)
```
```text expect id=stab
0.7333
['b']
```

## Interview check

**Q: How do you regression-test a prompt?**
> Version it, run a golden set in CI on any change, gate on must-pass cases, non-inferiority overall and per slice, and diff row by row.

**Q: How do you handle a model upgrade?**
> Treat it as a release: run the full suite on old and new, compare with paired stats, recheck cost and latency, re-validate judges, then shadow and canary.

**Q: Why pin model versions?**
> A floating alias changes behaviour without a diff, so failures have no cause you can point to.

**Q: Should evals run on every commit?**
> Run a small, cached smoke set when relevant paths change, and the full suite nightly. Every commit is wasteful for changes that do not touch the LLM path.

**Q: What belongs in the must-pass list?**
> Past incidents, safety rules, legal commitments. Things where an average is the wrong tool.

