---
title: Predictive test selection and flake triage
description: "ML over CI history: run the tests most likely to fail, and separate flakes from real failures."
minutes: 12
objectives:
  - Explain predictive test selection and its trade-off
  - Tell a flaky test from a regression
  - Say what evidence supports these techniques
---

## Explain it like I'm 10

Big projects have so many tests that running them all on every change is slow. Predictive test selection uses past results to run the tests most likely to fail first. Flake triage sorts tests that fail at random from tests that are truly broken.

It is like a teacher with little time to check homework. They look first at pupils who often make mistakes on this kind of question. And when a pupil's answer is wrong only some days on the same question, the teacher suspects a wobbly calculator, not the pupil.

Tiny example: you have time for 3 of 10 tests. History says tests A, D and G failed most often when these files changed, so run those. A test that passed then failed then passed on the same code is likely flaky.

Words to know:
- Test selection: choosing which tests to run.
- Predictive: using past data to estimate what will happen.
- CI history: the record of past test runs.
- Budget: the time or number of tests you can afford.
- Flaky test: a test that passes and fails without any code change.
- Triage: sorting failures into flaky or real.

> **Status: established at large companies** for test selection, through ML on CI history rather than LLMs. LLM-based flake repair is emerging.

## Predictive test selection

Large repositories cannot run every test on every change. Machalica et al. ("Predictive Test Selection", Facebook, ICSE-SEIP 2019) train a model on past change and test outcomes, then run the tests it ranks as likely to fail. They report roughly halving the infrastructure cost of testing changes while reporting over 95% of individual test failures and over 99.9% of faulty changes.

Know the difference from **test impact analysis**, which uses the dependency or coverage graph: a test is selected because it can reach the change. Predictive selection is statistical, so it can miss a failure on purpose. That is a trade-off and needs guarding:

* Always run critical and safety tests.
* Run the full suite later, on merge or nightly, as the backstop that catches misses.
* Measure the **miss rate** from that backstop, and retrain as the code changes.
* Label data carefully: a flaky failure in training history teaches the model noise.

```python run
HISTORY = [("billing.py", "test_invoice", True), ("billing.py", "test_invoice", True),
           ("billing.py", "test_login", False), ("auth.py", "test_login", True),
           ("auth.py", "test_invoice", False), ("billing.py", "test_invoice", False)]

def fail_rate(file, test):
    v = [f for a, b, f in HISTORY if a == file and b == test]
    return round(sum(v) / len(v), 3) if v else 0.0

for t in ("test_invoice", "test_login"):
    print(t, fail_rate("billing.py", t))
```

Real systems add features such as file and test distance, recency and author, but the idea is the same: use history to estimate P(test fails given this change).

## Exercise: select within a budget

```python exercise id=select
# tests: (name, p_fail, cost, critical). Take all critical tests first. Then go through the
# rest by p_fail/cost descending, adding each that still fits in the budget.
# Return the chosen names sorted.
def choose(tests, budget):
    return []  # TODO

tests = [("a", 0.3, 10, False), ("b", 0.01, 5, True), ("c", 0.2, 2, False), ("d", 0.05, 10, False)]
print(choose(tests, 20))
print(choose(tests, 5))
```
```python solution id=select
def choose(tests, budget):
    picked = [t for t in tests if t[3]]
    used = sum(t[2] for t in picked)
    for t in sorted((t for t in tests if not t[3]), key=lambda t: -t[1] / t[2]):
        if used + t[2] <= budget:
            picked.append(t)
            used += t[2]
    return sorted(t[0] for t in picked)

tests = [("a", 0.3, 10, False), ("b", 0.01, 5, True), ("c", 0.2, 2, False), ("d", 0.05, 10, False)]
print(choose(tests, 20))
print(choose(tests, 5))
```
```text expect id=select
['a', 'b', 'c']
['b']
```

## Flaky or broken?

A test is **flaky** when it passes and fails on the same code. So the definition gives the detector: rerun on one commit. A pass on one SHA and a fail on the next is not evidence of a flake, as it may be a real regression. Common root causes are timing, shared state and test order, and network or data.

Workflow: detect, quarantine with an owner and a deadline, fix the root cause. A quarantined test no longer protects anything, so track the count. An LLM can help by reading the failure logs and proposing a fix as a PR (12/03's second scenario), but "add a retry" is the fix to reject, for the reason in 01/01.

## Exercise: detect flakes

```python exercise id=flake
# runs: (test, sha, passed). Return sorted tests with both a pass and a fail on one sha.
def flaky(runs):
    return []  # TODO

runs = [("a", "s1", True), ("a", "s1", False), ("b", "s1", True), ("b", "s2", False), ("c", "s1", True)]
print(flaky(runs))
```
```python solution id=flake
def flaky(runs):
    seen = {}
    for t, s, ok in runs:
        seen.setdefault((t, s), set()).add(ok)
    return sorted({t for (t, _), v in seen.items() if len(v) == 2})

runs = [("a", "s1", True), ("a", "s1", False), ("b", "s1", True), ("b", "s2", False), ("c", "s1", True)]
print(flaky(runs))
```
```text expect id=flake
['a']
```

Test `b` is not flaky on this evidence: it changed between commits, so suspect a regression in s2.

## Interview check

**Q: What is predictive test selection?**
> A model trained on CI history that ranks tests by likelihood of failing for a change, so you run a subset. Facebook reported about half the infrastructure cost while catching over 99.9% of faulty changes.

**Q: How does it differ from test impact analysis?**
> Impact analysis uses dependencies to find tests that can reach the change. Predictive selection uses statistics, so it deliberately accepts some misses.

**Q: What keeps it safe?**
> Always-run critical tests, a full run later as a backstop, a measured miss rate, and retraining.

**Q: How do you prove a test is flaky?**
> It passes and fails on the same commit in the same environment. Differing results across commits suggest a regression instead.

**Q: Why not just retry flaky tests?**
> Retries hide the flake and can hide real intermittent bugs. Quarantine with an owner and fix the cause. Track retry-passes as a signal.
