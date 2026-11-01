---
title: Test oracles when AI writes code
description: "The oracle problem in AI-assisted development, independent oracles, property-based and differential testing."
minutes: 13
objectives:
  - Explain the oracle problem
  - Use property and differential oracles
  - Argue for oracle independence
---

## The oracle problem

An **oracle** decides whether behaviour is correct (Barr et al., "The Oracle Problem in Software Testing", 2015). When one model writes both code and tests, both come from the same reading of the task, so the same misunderstanding produces a green suite. **Independence** matters more than volume.

| Oracle | Independence | Example |
|---|---|---|
| Human acceptance tests | High | Written from the requirement |
| Formal spec, types | High | Contracts, schemas, proofs |
| Property-based | Medium to high | Sort output is ordered and a permutation |
| Differential | High if the reference is independent | New code versus old system |
| Metamorphic | Medium | Relations (07/03) |
| Test written by another model from the spec | Medium | Separate context |
| Same agent's tests | Low | Needs the rest |

```python run
import random

def my_sort(xs):                       # AI-written, drops duplicates
    return sorted(set(xs))

def same_agent_test():
    return my_sort([3, 1, 2]) == [1, 2, 3]

def property_check(f, trials=200, seed=0):
    rng = random.Random(seed)
    for _ in range(trials):
        xs = [rng.randint(0, 5) for _ in range(rng.randint(0, 6))]
        ys = f(list(xs))
        ordered = all(a <= b for a, b in zip(ys, ys[1:]))
        perm = sorted(xs) == sorted(ys)
        if not (ordered and perm):
            return f"counterexample {xs} -> {ys}"
    return "ok"

print("example test:", same_agent_test())
print("property:", property_check(my_sort))
print("differential:", all(my_sort(x) == sorted(x) for x in ([1, 2], [2, 2])))
```

The example test passes because the model never thought of duplicates. The property found it with no knowledge of the bug. Real tool: Hypothesis (`@given(st.lists(st.integers()))`) in Python, fast-check in JS.

```python
from hypothesis import given, strategies as st

@given(st.lists(st.integers()))
def test_sort(xs):
    ys = my_sort(xs)
    assert all(a <= b for a, b in zip(ys, ys[1:]))
    assert sorted(xs) == sorted(ys)
```

Differential testing fits migrations: replay production traffic on old and new and compare. Formal verification with AI-written proofs is an active research area, and worth watching.

The review bottleneck moves too: code arrives faster than people read it. Risk-based review, strong CI and small diffs are how teams keep up. Evidence on productivity is mixed: METR's 2025 randomised trial found experienced open-source developers took longer with AI tools on their own repositories, while others report speedups on some tasks. Be careful about general claims.

## Exercise: property for a dedupe

```python exercise id=prop
# Write check(f, cases): dedupe must keep first-seen order, have no duplicates, and lose
# no value. Return the first failing case, or None.
def check(f, cases):
    return "TODO"

good = lambda xs: list(dict.fromkeys(xs))
bad1 = lambda xs: sorted(set(xs))
bad2 = lambda xs: xs
cases = [[], [1], [2, 1], [1, 1, 2]]
print(check(good, cases))
print(check(bad1, cases))
print(check(bad2, cases))
```
```python solution id=prop
def check(f, cases):
    for xs in cases:
        ys = f(list(xs))
        first = [x for i, x in enumerate(xs) if x not in xs[:i]]
        if ys != first or len(set(ys)) != len(ys) or set(ys) != set(xs):
            return xs
    return None

good = lambda xs: list(dict.fromkeys(xs))
bad1 = lambda xs: sorted(set(xs))
bad2 = lambda xs: xs
cases = [[], [1], [2, 1], [1, 1, 2]]
print(check(good, cases))
print(check(bad1, cases))
print(check(bad2, cases))
```
```text expect id=prop
None
[2, 1]
[1, 1, 2]
```

## Interview check

**Q: What is the test oracle problem?**
> Deciding the correct result for an input is hard or costly. AI makes it sharper as we can generate code and tests with no independent truth.

**Q: Why is one agent writing code and tests a problem?**
> Shared misunderstanding: errors correlate, so tests confirm the same wrong reading.

**Q: What is a property-based test?**
> Generated inputs check general rules, finding cases nobody imagined. It needs a person to state a true property.

**Q: What is differential testing?**
> Compare two implementations on the same input. Good for rewrites, if the reference is independent.

**Q: Does AI make developers faster?**
> Evidence is mixed. Some controlled trials show gains on bounded tasks; METR's 2025 trial with experienced developers on familiar code showed a slowdown. It depends on task and context.

