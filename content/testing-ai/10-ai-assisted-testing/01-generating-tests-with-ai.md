---
title: Generating tests with AI and reviewing them
description: "What AI-generated tests get wrong, a review checklist, and an automated filter pipeline."
minutes: 13
objectives:
  - Name the failure modes of generated tests
  - Review a generated test
  - Build a filter such as TestGen-LLM's
---

> **Status: established** with human review. Fully unreviewed generation is not.

## Established: useful, with review

Models write tests quickly, especially for boilerplate and edge-case lists. The risks are specific:

| Failure | Example |
|---|---|
| Characterisation of bugs | The test asserts what the code does, including its bug |
| Tautology | Reimplements the logic in the assertion |
| Weak asserts | `assert result is not None` |
| Over-mocking | Tests the mocks |
| Coverage theatre | Lines run, nothing is checked |
| Hallucinated APIs | Imports that do not exist |
| Implementation coupling | Breaks on any refactor |

The first is the main one: **a test generated from the code inherits the code's beliefs.** Generate from the spec, not the implementation, when you can.

```python run
def discount(price, pct):
    return price - price * pct / 10          # BUG: should be / 100

# Generated from reading the code: pins the bug.
def test_from_code():
    assert discount(100, 10) == 0

# Generated from the spec "10% off 100 is 90".
def test_from_spec():
    assert discount(100, 10) == 90

for t in (test_from_code, test_from_spec):
    try:
        t()
        print(t.__name__, "passed")
    except AssertionError:
        print(t.__name__, "FAILED: found the bug")
```

## An automated filter

Meta's TestGen-LLM (Alshahwan et al., FSE 2024) reports a useful design: keep a generated test only if it **builds, passes, passes repeatedly (not flaky), and adds coverage**. The filter gives guarantees that the LLM does not. Humans then review the survivors. The funnel shows why the filter matters: in the Reels and Stories evaluation 75% of candidates built, 57% passed reliably and 25% raised coverage. In test-a-thons it improved 11.5% of the classes it ran on, and engineers accepted 73% of its recommendations. One company, so strong evidence for the design, not a general rate.

Review checklist:

1. Does the test fail if the behaviour breaks? Mutate a line, or break it by hand.
2. Does the assertion come from the spec?
3. Does it name a behaviour?
4. Is it independent of order, time and network?
5. Would it survive a refactor?

## Exercise: survivor filter

```python exercise id=filter
# Each candidate: dict with builds (bool), runs (list of bools), new_lines (int).
# Keep names of those that build, pass every run, and add at least one new line.
def survivors(cands):
    return []  # TODO

c = [{"name": "a", "builds": True, "runs": [True] * 5, "new_lines": 3},
     {"name": "b", "builds": False, "runs": [], "new_lines": 9},
     {"name": "c", "builds": True, "runs": [True, False, True], "new_lines": 2},
     {"name": "d", "builds": True, "runs": [True] * 5, "new_lines": 0}]
print(survivors(c))
```
```python solution id=filter
def survivors(cands):
    return [c["name"] for c in cands
            if c["builds"] and c["runs"] and all(c["runs"]) and c["new_lines"] > 0]

c = [{"name": "a", "builds": True, "runs": [True] * 5, "new_lines": 3},
     {"name": "b", "builds": False, "runs": [], "new_lines": 9},
     {"name": "c", "builds": True, "runs": [True, False, True], "new_lines": 2},
     {"name": "d", "builds": True, "runs": [True] * 5, "new_lines": 0}]
print(survivors(c))
```
```text expect id=filter
['a']
```

## Interview check

**Q: What is the main risk of AI-generated tests?**
> They encode what the code does, not what it should do, so bugs become green tests.

**Q: How do you review a generated test?**
> Check that the assertion comes from a spec, break the code to see it fail, look for weak asserts and over-mocking.

**Q: How did Meta filter generated tests?**
> Must build, pass, pass repeatedly, and add coverage. Survivors go to engineers for review.

**Q: Is coverage a good target for AI tests?**
> A weak one. Coverage shows lines ran, not that results were checked. Mutation score is a stronger measure.

**Q: Where do AI tests help most?**
> Boilerplate, input matrices, legacy characterisation before refactoring (labelled as such), and suggesting cases people missed.

