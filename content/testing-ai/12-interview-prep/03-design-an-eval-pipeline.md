---
title: "Design: an eval pipeline"
description: "A worked system-design answer for a support assistant, from requirements to feedback loop, with a runnable pipeline."
minutes: 20
objectives:
  - Structure the design answer
  - Defend thresholds and costs
---

## Explain it like I'm 10

This lesson works through a design interview question: build the testing setup for a customer-support AI assistant. It goes step by step, from asking questions and defining quality, through datasets, judges and numbers, to how the design itself could fail. A second scenario uses AI to deal with a flaky browser test suite.

It is like planning a school fair. First ask who comes and what success means. Then plan the stalls, who checks each one, how you count visitors, and what you do if it rains.

Tiny example: quality means "correct policy, polite, no private data shared". You build 300 test conversations, check format with code, use a judge for politeness, and gate releases on a confidence interval. A gate decision might be: pass rate rose, but one must-pass safety case failed, so block.

Words to know:
- System design: planning the parts of a system and how they fit.
- Requirements: what the system must do.
- Pipeline: steps that run in order, each feeding the next.
- Judge: an AI model used to grade outputs.
- Gate: an automatic decision to allow or block a release.
- Feedback loop: feeding real failures back into the tests.
- Flaky suite: tests that fail at random.

*"Design the eval pipeline for a support agent with RAG and refund tools, 1M requests a month."*

## 1. Clarify

Failure costs (a wrong refund is money, a bad tone is annoyance), regulated data, label availability, release frequency.

## 2. Define quality

Error analysis on 100 traces gives top failures: wrong policy, invented numbers, unsafe tool use, poor escalation. Each gets a metric and owner.

## 3. Dataset

300 cases, stratified: intents, unanswerable, multi-turn, incidents. Separate suites: 50 must-pass, 200 red-team. Dev and held-out, versioned in Git.

## 4. Pipeline

| Stage | Runs | Gate |
|---|---|---|
| Unit, fake LLM | Commit | All pass |
| Smoke evals, 30 cases, cached | PR touching prompts | Must-pass |
| Full evals, red team | Nightly, model change | Non-inferior by 2 points, ASR no worse, budgets |
| Shadow | Pre-release | Agreement, write tools stubbed |
| Canary 1, 10, 50% | Release | Auto-rollback |
| Online | Always | 1% random plus targeted sample, drift, weekly human labels |

## 5. Judges

Binary, one per failure category, different model, 200 human labels with at least 50 failures, tracked TPR and TNR, corrected estimates.

## 6. Numbers

For a 300 case suite with 90%, the Wilson margin is about 3.5 points. Unpaired it cannot see small drops, so use paired compare and accept "inconclusive". Online cost: 10,000 sampled traces a month × 3 judges × judge cost.

## 7. Failures of the design

Contamination, judge drift, label staleness, cost growth, alert fatigue, privacy in traces. Mitigate each: refresh held-out, re-validate quarterly, ownership, sampling, redaction.

```python run
def pipeline(stage_results):
    for name, ok in stage_results:
        print(name, "pass" if ok else "STOP")
        if not ok:
            return f"blocked at {name}"
    return "released"

print(pipeline([("unit", True), ("must-pass", True), ("full", True), ("shadow", True), ("canary", True)]))
print(pipeline([("unit", True), ("must-pass", False), ("full", True)]))
```

## Second scenario: flaky Playwright suite with AI

*"Our 2,000-test suite is flaky and leadership wants AI to fix it."* Measure flake rate, find root causes (timing, data, order, selectors), fix locators to role-based, quarantine with owners. Use an agent to propose fixes as PRs, with a review policy, excluding assertions and critical flows. Success metrics: flake rate, escaped defects, review load.

## Exercise: gate decision

```python exercise id=design
# Return "block" if any must_pass is False or asr rose; "inconclusive" if the delta CI
# straddles -margin; else "ship" when lo > -margin, "block" when hi < -margin.
def decide(must_pass, asr_old, asr_new, lo, hi, margin=0.02):
    return ""  # TODO

print(decide([True], 0.1, 0.1, -0.01, 0.03))
print(decide([False], 0.1, 0.1, 0.01, 0.03))
print(decide([True], 0.1, 0.2, 0.01, 0.03))
print(decide([True], 0.1, 0.1, -0.05, 0.01))
print(decide([True], 0.1, 0.1, -0.09, -0.04))
```
```python solution id=design
def decide(must_pass, asr_old, asr_new, lo, hi, margin=0.02):
    if not all(must_pass) or asr_new > asr_old:
        return "block"
    if lo > -margin:
        return "ship"
    return "block" if hi < -margin else "inconclusive"

print(decide([True], 0.1, 0.1, -0.01, 0.03))
print(decide([False], 0.1, 0.1, 0.01, 0.03))
print(decide([True], 0.1, 0.2, 0.01, 0.03))
print(decide([True], 0.1, 0.1, -0.05, 0.01))
print(decide([True], 0.1, 0.1, -0.09, -0.04))
```
```text expect id=design
ship
block
block
inconclusive
block
```

## Interview check

**Q: First step in the design?**
> Define failure costs and error categories from real traces, before choosing any tool.

**Q: Why separate red-team from quality scores?**
> They answer different questions, and safety should not average with quality.

**Q: How do you keep evals affordable?**
> Tiered triggers, caching, cheap checks first, sampled online scoring.

**Q: What if the gate is inconclusive?**
> Add cases or repeats, or take it to a human reviewer with the row diff.

**Q: How do you stop the pipeline rotting?**
> Owners, dataset refresh, judge revalidation, and mutation-testing the evals with planted failures.

