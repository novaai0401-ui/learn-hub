---
title: Build an eval harness
description: "A dataset, a task, scorers and a report: the shape all eval tools share, built with a fake LLM."
minutes: 14
objectives:
  - Implement the dataset, task, scorer loop
  - Treat task exceptions as scored failures
  - Compare runs row by row
---

## Explain it like I'm 10

An eval harness is the small program that runs your AI system on every example, scores each answer, and prints a report. Most eval tools share the same four parts: a dataset, a task, scorers, and a report.

It is like a school sports day. The dataset is the list of races. The task is a runner running one race. The scorers are the timekeepers. The report is the results board. Compare this year's board with last year's to see who got better.

Tiny example: 3 questions. The task gives answers; a scorer checks each and marks 1, 1 and 0. The report says 2 out of 3. Last week it was 3 out of 3, so diffing the two runs shows question 3 got worse.

Words to know:
- Eval harness: the code that runs and scores evaluations.
- Dataset: the list of examples to test on.
- Task: the function that produces an output from an input.
- Scorer: a function that grades one output.
- Report: the summary of scores.
- Diff: a comparison showing what changed between two runs.
- Fake LLM: a stand-in model with prepared answers, used so tests run here.

Every tool in module 9 has the same anatomy: a **dataset**, a **task** (your app), **scorers**, and a **report**. The `agents` track (12/03) builds a harness for agents; here it is general, with failure handling.

```python run
class FakeLLM:
    TABLE = {"2+2": "4", "capital of France": "Paris is the capital.", "boom": None}
    def __call__(self, q):
        r = self.TABLE.get(q, "I don't know")
        if r is None:
            raise TimeoutError("provider timeout")
        return r

DATASET = [
    {"input": "2+2", "expected": "4", "tags": ["math"]},
    {"input": "capital of France", "expected": "Paris", "tags": ["geo"]},
    {"input": "boom", "expected": "x", "tags": ["geo"]},
    {"input": "who won 2099?", "expected": "don't know", "tags": ["refusal"]},
]

def contains(out, ex): return float(ex["expected"].lower() in out.lower())
def short(out, ex): return float(len(out) < 30)

def run_eval(task, data, scorers):
    rows = []
    for ex in data:
        try:
            out, err = task(ex["input"]), None
            scores = {s.__name__: s(out, ex) for s in scorers}
        except Exception as e:
            out, err = None, type(e).__name__
            scores = {s.__name__: 0.0 for s in scorers}   # an error counts as a failure
        rows.append({"input": ex["input"], "output": out, "error": err, "scores": scores})
    return rows

rows = run_eval(FakeLLM(), DATASET, [contains, short])
for r in rows:
    print(r["input"], r["scores"], r["error"])
print("contains mean:", sum(r["scores"]["contains"] for r in rows) / len(rows))
```

## Design points that matter

* **Errors are data.** If a timeout drops the row, a provider outage raises your average. Score it as a failure and report the error rate separately.
* **Keep every output.** The report is a starting point; reading failures is the work.
* **Record metadata:** prompt version, model, dataset version, git SHA, cost, latency.
* **Repeat nondeterministic cases** and store all runs.
* **Compare row by row,** not only on the average. "Three cases got worse, five better" beats "up 1%".

## Exercise: diff two runs

```python exercise id=diff
# Compare baseline and candidate dicts {case: score}. Return sorted regressions
# (candidate < baseline), sorted improvements, and the count unchanged.
base = {"a": 1, "b": 0, "c": 1, "d": 1, "e": 0}
cand = {"a": 1, "b": 1, "c": 0, "d": 0, "e": 0}

def diff(base, cand):
    return [], [], 0  # TODO

print(*diff(base, cand), sep="\n")
```
```python solution id=diff
base = {"a": 1, "b": 0, "c": 1, "d": 1, "e": 0}
cand = {"a": 1, "b": 1, "c": 0, "d": 0, "e": 0}

def diff(base, cand):
    reg = sorted(k for k in base if cand[k] < base[k])
    imp = sorted(k for k in base if cand[k] > base[k])
    return reg, imp, len(base) - len(reg) - len(imp)

print(*diff(base, cand), sep="\n")
```
```text expect id=diff
['c', 'd']
['b']
2
```

## Interview check

**Q: What are the components of any eval framework?**
> Dataset, task, scorers, and a stored, comparable experiment. Inspect names them dataset, solver, scorer; Braintrust names them data, task, scores.

**Q: How do you treat an exception from the model during an eval?**
> Score it as a failure and report it separately. Dropping the row hides outages and biases the mean upward.

**Q: Why is row-level diffing better than comparing means?**
> Equal means can hide offsetting changes. A diff shows which cases regressed, and those pairs support stronger paired statistics.

**Q: What metadata makes an eval reproducible?**
> Prompt and code version, model id, parameters, dataset version, and scorer version including the judge's model and prompt.

**Q: Would you build or buy the harness?**
> A small script teaches the shape and starts the loop. Adopt a tool once you need a comparison UI, tracing, human review and team workflows. Own your datasets either way, so you stay portable.

