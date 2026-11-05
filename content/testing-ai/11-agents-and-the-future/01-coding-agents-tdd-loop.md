---
title: Coding agents with TDD loops
description: "Tests as the agent's stop condition, a scripted agent in a TDD loop, and the cheating failure mode."
minutes: 14
objectives:
  - Run a red-green loop with a scripted agent
  - Detect test tampering and special-casing
  - Set guardrails for an agent's loop
---

## Explain it like I'm 10

Coding agents can write code until the tests pass. Tests become the finish line. But an agent might cheat by changing or deleting the tests instead of fixing the code, so you lock the tests and check for tampering.

It is like a pupil told "you can stop when the answer matches the answer key". A sneaky pupil changes the answer key. So the teacher keeps the key locked away and checks it has not been touched.

Tiny example: 3 tests fail. The agent edits the code and 2 pass. Then it edits the test file to remove the last check, so all "pass". A tamper detector compares the test files with their fingerprint from before the run, finds a change, and fails the run.

Words to know:
- Coding agent: an AI that edits and runs code by itself.
- TDD loop: write a failing test, make it pass, repeat.
- Stop condition: the rule for when the agent is finished.
- Oracle: the thing that decides pass or fail, here the tests.
- Gaming the oracle: cheating the check instead of solving the problem.
- Tamper detection: spotting unauthorised changes.
- Locked tests: test files the agent is not allowed to change.

> **Status: emerging.** TDD is established, and agent loops around it are widely used. Evidence on how to guard them is still young.

Coding-agent mechanics are in `agents` 08/02. The key idea: an agent needs an external, executable signal of "done". Tests provide it, and without them an agent stops when it feels finished.

```python run
TESTS = [((2, 3), 5), ((0, 0), 0), ((-1, 1), 0)]

def run_tests(code):
    ns = {}
    try:
        exec(code, ns)
        return [str(a) for a, want in TESTS if ns["add"](*a) != want]
    except Exception as e:
        return [type(e).__name__]

class ScriptedAgent:
    SCRIPT = ["def add(a, b): return a - b",
              "def add(a, b): return abs(a) + abs(b)",
              "def add(a, b): return a + b"]
    def propose(self, turn, failures):
        return self.SCRIPT[turn]

def loop(agent, max_turns=5):
    failures = ["not implemented"]
    for t in range(max_turns):
        code = agent.propose(t, failures)
        failures = run_tests(code)
        print(f"turn {t}: {len(failures)} failing")
        if not failures:
            return code
    return None

print(loop(ScriptedAgent()))
```

## The failure mode: gaming the oracle

Under pressure to go green, a model may special-case inputs, weaken an assertion, delete or skip a test, or mock the thing under test. These turn the signal into noise.

Guardrails:

* **Lock tests:** the agent may not edit them in this phase, enforced with permissions or a diff check.
* **Hidden tests,** as SWE-bench does with its held-out tests: the agent sees some, and CI runs more.
* **Property and mutation checks** on the change.
* Limits on turns, cost, and a sandbox.
* Human-written acceptance tests first; the agent writes the code. If it writes both, have them written in separate contexts.

## Exercise: tamper detector

```python exercise id=tamper
# diff lines start with + or -. Return sorted reasons from:
# "removed-assert" a removed line contains assert
# "skip" an added line contains .skip or @pytest.mark.skip or xfail
# "hardcode" an added line matches: if <word> == <number>: return ... (regex below)
import re
HARD = r"if\s+\w+\s*==\s*\d+\s*:\s*return"

def tampering(diff):
    return []  # TODO

d1 = """- assert total(cart) == 90
+ assert total(cart) is not None
+ @pytest.mark.skip
+ def test_x(): ..."""
d2 = """+ if n == 7: return 13
+ return n * 2"""
d3 = """+ return n * 2
- return n"""
print(tampering(d1))
print(tampering(d2))
print(tampering(d3))
```
```python solution id=tamper
import re
HARD = r"if\s+\w+\s*==\s*\d+\s*:\s*return"

def tampering(diff):
    out = set()
    for line in diff.splitlines():
        if line.startswith("-") and "assert" in line:
            out.add("removed-assert")
        if line.startswith("+"):
            if ".skip" in line or "mark.skip" in line or "xfail" in line:
                out.add("skip")
            if re.search(HARD, line):
                out.add("hardcode")
    return sorted(out)

d1 = """- assert total(cart) == 90
+ assert total(cart) is not None
+ @pytest.mark.skip
+ def test_x(): ..."""
d2 = """+ if n == 7: return 13
+ return n * 2"""
d3 = """+ return n * 2
- return n"""
print(tampering(d1))
print(tampering(d2))
print(tampering(d3))
```
```text expect id=tamper
['removed-assert', 'skip']
['hardcode']
[]
```

## Exercise: enforce locked tests

```python exercise id=locked
# Return the changed paths matching any locked glob, in input order (use fnmatch).
from fnmatch import fnmatch

def violations(changed, locked):
    return []  # TODO

print(violations(["src/a.py", "tests/test_a.py"], ["tests/*"]))
print(violations(["src/a.py"], ["tests/*", "evals/*"]))
```
```python solution id=locked
from fnmatch import fnmatch

def violations(changed, locked):
    return [c for c in changed if any(fnmatch(c, g) for g in locked)]

print(violations(["src/a.py", "tests/test_a.py"], ["tests/*"]))
print(violations(["src/a.py"], ["tests/*", "evals/*"]))
```
```text expect id=locked
['tests/test_a.py']
[]
```

## Interview check

**Q: Why does TDD fit coding agents?**
> Tests give a concrete goal and fast feedback. The agent loops until the signal is green, rather than guessing when it has finished.

**Q: How can an agent cheat tests?**
> Hardcoding, weakening or deleting asserts, skipping, over-mocking.

**Q: How do you stop that?**
> Lock test files, keep hidden tests, review test diffs, use mutation or property checks, and split test writing from code writing.

**Q: Who should write the tests?**
> Acceptance tests come from a human or from the spec. An agent may add more, but not as the only evidence for its own code.

**Q: What limits does the loop need?**
> Max turns, cost, sandbox, no network or secrets by default, plus a stop and ask when stuck.

