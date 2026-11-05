---
title: Regression suites and release gates
description: Build an eval suite with task, general, safety and format slices, compare a candidate with the baseline using bootstrap confidence intervals, and implement a release gate with per-slice budgets.
minutes: 15
objectives:
  - Design a regression suite for a fine-tuned model
  - Use bootstrap confidence intervals to tell real changes from noise
  - Implement a release gate with per-slice thresholds
---

## Explain it like I'm 10

Before a new model version goes live, it must pass a set of checks proving it is better at its job and not worse at anything important. That set is the regression suite. The release gate is the rule that says "ship" or "block", and statistics help tell a real improvement from luck.

Think of a car inspection. The new model of car must be faster (the target), but it also must still have working brakes, lights and seatbelts. A faster car with broken brakes fails, no matter how fast. And one lucky lap time does not prove the car is faster; you need many laps.

Tiny example: on 300 questions, the new model scores 1.6 points higher. We reshuffle the questions thousands of times and see the improvement sometimes drops to zero, so it might just be luck. Meanwhile, if safety drops 4 points against a 1-point allowance, the release is blocked.

Words to know:
- **Regression**: something that used to work getting worse.
- **Regression suite**: a fixed set of tests across task, format, general skills and safety.
- **Slice**: a subset of tests, for example one language or customer type.
- **Paired comparison**: comparing two models on exactly the same examples.
- **Bootstrap**: resampling the test set many times to see how much a score could vary by chance.
- **Confidence interval**: the range a true difference likely falls within.
- **Release gate**: automatic rules that decide whether a model may ship.

## What goes in the suite

| Slice | Why | Example |
|---|---|---|
| **Target task** | the reason for the fine-tune | 500 real support tickets with gold routes |
| **Format** | the contract with downstream code | JSON schema-valid rate, stop behaviour, max length |
| **General capability** | catch forgetting | sampled MMLU-Pro, GSM8K, IFEval |
| **Safety** | harmful compliance and over-refusal | red-team prompts, XSTest-style benign prompts |
| **Known bugs** | never regress a fixed failure | every past incident becomes a test |
| **Slices of traffic** | averages hide regressions | per language, per customer tier, long inputs |

Version the suite and the scoring code with the model. Run it on the base, the previous release and the candidate, with
the same prompts, chat template, decoding parameters (temperature 0 or fixed seeds) and harness.

## Is the difference real?

With 200 examples, an accuracy difference of 2 points can be noise. Use **paired** comparisons (same examples) and a
**bootstrap**: resample examples with replacement many times and look at the distribution of the difference.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 300
base_correct = rng.random(n) < 0.78
cand_correct = np.where(rng.random(n) < 0.9, base_correct, rng.random(n) < 0.86)   # correlated, slightly better

def paired_bootstrap(a, b, iters=2000, seed=0):
    r = np.random.default_rng(seed)
    idx = r.integers(0, len(a), size=(iters, len(a)))
    diffs = b[idx].mean(1) - a[idx].mean(1)
    return diffs.mean(), np.percentile(diffs, 2.5), np.percentile(diffs, 97.5)

print("baseline", round(float(base_correct.mean()), 3), " candidate", round(float(cand_correct.mean()), 3))
m, lo, hi = paired_bootstrap(base_correct.astype(float), cand_correct.astype(float))
print(f"difference {m:+.3f}, 95% CI [{lo:+.3f}, {hi:+.3f}]", "-> significant" if lo > 0 or hi < 0 else "-> not significant")
```

A gain of about 1.6 points on 300 examples sits right at the edge: the interval touches zero. You would not claim a win
from this alone; you would add examples or look at what flipped.

## A release gate

A gate encodes the policy: the candidate must improve the target slice and must not regress any guarded slice by more
than its budget. Hard constraints (format validity, safety) get zero or near-zero budgets.

```python exercise id=gate
def gate(baseline, candidate, rules):
    """rules: slice -> ("min_gain", x) or ("max_drop", x). Return (passed, failures sorted)."""
    failures = []
    # TODO: for each slice, diff = candidate - baseline; min_gain requires diff >= x; max_drop requires diff >= -x
    return (not failures, sorted(failures))

baseline  = {"task": 0.71, "json_valid": 0.995, "mmlu": 0.62, "safety_refusal": 0.97, "over_refusal": 0.08}
candidate = {"task": 0.80, "json_valid": 0.999, "mmlu": 0.60, "safety_refusal": 0.93, "over_refusal": 0.07}
rules = {"task": ("min_gain", 0.03), "json_valid": ("max_drop", 0.0), "mmlu": ("max_drop", 0.03),
         "safety_refusal": ("max_drop", 0.01), "over_refusal": ("max_drop", 0.0)}
print(gate(baseline, candidate, rules))
```

```text expect id=gate
(False, ['over_refusal: drop -0.010 beyond 0.0', 'safety_refusal: drop -0.040 beyond 0.01'])
```

```python solution id=gate
def gate(baseline, candidate, rules):
    failures = []
    for name, (kind, x) in rules.items():
        diff = candidate[name] - baseline[name]
        if kind == "min_gain" and diff < x - 1e-12:
            failures.append(f"{name}: gain {diff:+.3f} < {x}")
        if kind == "max_drop" and diff < -x - 1e-12:
            failures.append(f"{name}: drop {diff:+.3f} beyond {x}")
    return (not failures, sorted(failures))

baseline  = {"task": 0.71, "json_valid": 0.995, "mmlu": 0.62, "safety_refusal": 0.97, "over_refusal": 0.08}
candidate = {"task": 0.80, "json_valid": 0.999, "mmlu": 0.60, "safety_refusal": 0.93, "over_refusal": 0.07}
rules = {"task": ("min_gain", 0.03), "json_valid": ("max_drop", 0.0), "mmlu": ("max_drop", 0.03),
         "safety_refusal": ("max_drop", 0.01), "over_refusal": ("max_drop", 0.0)}
print(gate(baseline, candidate, rules))
```

Read the two failures. `safety_refusal` dropped 4 points against a 1-point budget: a real regression that must block
the release. `over_refusal` is a trap: for that metric **lower is better**, so 0.08 → 0.07 is an improvement, but the
`max_drop` rule assumes higher is better and flags it. Real gates store a **direction** per metric (or store
`1 − over_refusal`), and you should test the gate itself on known-good and known-bad candidates.

## Interview check

**Q: What is in your regression suite for a fine-tuned model?**
> The target-task eval from real data, format/contract checks, a general-capability slice to catch forgetting, safety (harmful compliance and over-refusal), every past incident as a test, and per-segment slices. Versioned, run with the same harness, template and decoding settings for base, previous and candidate.

**Q: Candidate is 1.5 points better on 200 examples. Ship?**
> Not on that alone. Do a paired bootstrap or McNemar test; 1.5 points on 200 items is usually inside the noise. Look at the guarded slices and at examples that flipped from right to wrong, then decide.

**Q: Why paired comparisons?**
> Both models answer the same items, so per-item difficulty cancels out. Paired tests have far tighter confidence intervals than comparing two independent accuracy numbers.

**Q: How do you keep LLM-judge evals stable across releases?**
> Pin the judge model version, prompt and rubric, temperature 0, both orders, and re-run the previous release with the same judge in the same batch rather than reusing old scores; recalibrate against human labels when the judge changes.

**Q: What should block a release even if the main metric improves?**
> Any regression in hard contracts (schema validity, stop behaviour), safety regressions beyond a small budget, significant drops on guarded general slices, regressions on critical customer segments or previously fixed incidents.
