---
title: assert and doctest
description: When assert is appropriate, why -O strips it, and executable examples in docstrings with doctest.
minutes: 10
objectives:
  - Use assert for invariants, not for input validation
  - Write doctests and run them programmatically
  - Know doctest's limits (ordering, whitespace, floats)
---

## Explain it like I'm 10

Tests are small checks that code does what you expect. An assert is a quick "this must be true here" check while developing. A doctest is an example written in a function's description that Python can run to confirm it still gives the shown answer.

Think of a recipe card with a photo of the finished cake. The photo is the doctest: if your cake does not match, something changed. An assert is the cook muttering "the oven should be hot by now" and stopping if not. A shop would never rely on that mutter to check customers' money, because it can be switched off.

Tiny example: mean([1, 2, 3]) gives 2.0; an empty list trips the assert with "mean of empty list". A doctest shows slugify("Hello, World!") giving 'hello-world', and running the doctests reports attempted=3 failed=0. Watch out: putting the test and message in brackets makes a pair, which always counts as true.

Words to know:
- **Test**: code that checks other code.
- **assert / AssertionError**: stop if false / the error it raises.
- **-O flag**: optimised mode, which removes asserts.
- **Docstring**: a function's description text.
- **doctest**: docstring examples run as tests.
- **ELLIPSIS / NORMALIZE_WHITESPACE**: allow "..." wildcards / flexible spacing.
- **Invariant**: something always true at a point.

## assert

`assert cond, msg` raises `AssertionError(msg)` when `cond` is falsy. It's a **debugging aid**:
`python -O` removes all asserts, so never use them to validate user input or enforce security.

```python run
def mean(xs):
    assert len(xs) > 0, "mean of empty list"
    return sum(xs) / len(xs)

print(mean([1, 2, 3]))
try:
    mean([])
except AssertionError as e:
    print("AssertionError:", e)

# Classic bug: asserting a tuple is always true
#   assert (x == 1, "never fails!")    -> SyntaxWarning, and it never fails
x = 0
print("a non-empty tuple is truthy:", bool((x == 1, "msg")))
```

## doctest: examples that are tests

A docstring line starting with `>>>` is executed and its output compared with the following
lines. Great for documenting small pure functions.

```python run
import doctest

def slugify(text):
    """Turn a title into a URL slug.

    >>> slugify("Hello, World!")
    'hello-world'
    >>> slugify("  many   spaces ")
    'many-spaces'
    >>> slugify("")
    ''
    """
    import re
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")

def run_doctests(*funcs):
    finder, runner = doctest.DocTestFinder(), doctest.DocTestRunner()
    for f in funcs:
        for test in finder.find(f, globs={f.__name__: f}):
            runner.run(test)
    r = runner.summarize(verbose=False)
    print(f"attempted={r.attempted} failed={r.failed}")

run_doctests(slugify)
```

In a real project: `python -m doctest mymodule.py -v` or `pytest --doctest-modules`.

### Doctest gotchas

* Output must match **exactly** (repr, whitespace). Use `# doctest: +NORMALIZE_WHITESPACE` or
  `+ELLIPSIS` (`...` wildcard) when needed.
* Sets and dicts of unknown order, floats and memory addresses break tests: print `sorted(...)`,
  round floats.
* Exceptions: show `Traceback (most recent call last):` then `...` then the last line.

```python run
import doctest

def divide(a, b):
    """
    >>> divide(1, 3)            # doctest: +ELLIPSIS
    0.333...
    >>> divide(1, 0)
    Traceback (most recent call last):
        ...
    ZeroDivisionError: division by zero
    >>> sorted({3, 1, 2})
    [1, 2, 3]
    """
    return a / b

runner = doctest.DocTestRunner()
for t in doctest.DocTestFinder().find(divide, globs={"divide": divide}):
    runner.run(t)
print(runner.summarize(verbose=False))
```

## Exercise 1: make the doctests pass

The docstring for `initials` is correct; fix the implementation so all 3 examples pass.

```python exercise id=initials
import doctest

def initials(name):
    """
    >>> initials("ada lovelace")
    'A.L.'
    >>> initials("Guido van Rossum")
    'G.V.R.'
    >>> initials("")
    ''
    """
    return name  # TODO

runner = doctest.DocTestRunner()
for t in doctest.DocTestFinder().find(initials, globs={"initials": initials}):
    runner.run(t, out=lambda s: None)
r = runner.summarize(verbose=False)
print(f"attempted={r.attempted} failed={r.failed}")
```

```text expect id=initials
attempted=3 failed=0
```

```python solution id=initials
import doctest

def initials(name):
    """
    >>> initials("ada lovelace")
    'A.L.'
    >>> initials("Guido van Rossum")
    'G.V.R.'
    >>> initials("")
    ''
    """
    return "".join(w[0].upper() + "." for w in name.split())

runner = doctest.DocTestRunner()
for t in doctest.DocTestFinder().find(initials, globs={"initials": initials}):
    runner.run(t, out=lambda s: None)
r = runner.summarize(verbose=False)
print(f"attempted={r.attempted} failed={r.failed}")
```

## Exercise 2: write the doctests

Write a docstring for `clamp(x, lo, hi)` with **four** examples (below, inside, above, and a
`ValueError` when `lo > hi`), implement it, and run the doctests.

```python exercise id=clamp
import doctest

def clamp(x, lo, hi):
    """TODO: four doctest examples"""
    return x

runner = doctest.DocTestRunner()
for t in doctest.DocTestFinder().find(clamp, globs={"clamp": clamp}):
    runner.run(t, out=lambda s: None)
r = runner.summarize(verbose=False)
print(f"attempted={r.attempted} failed={r.failed}")
```

```text expect id=clamp
attempted=4 failed=0
```

```python solution id=clamp
import doctest

def clamp(x, lo, hi):
    """
    >>> clamp(-5, 0, 10)
    0
    >>> clamp(5, 0, 10)
    5
    >>> clamp(50, 0, 10)
    10
    >>> clamp(1, 10, 0)
    Traceback (most recent call last):
        ...
    ValueError: lo must be <= hi
    """
    if lo > hi:
        raise ValueError("lo must be <= hi")
    return max(lo, min(x, hi))

runner = doctest.DocTestRunner()
for t in doctest.DocTestFinder().find(clamp, globs={"clamp": clamp}):
    runner.run(t, out=lambda s: None)
r = runner.summarize(verbose=False)
print(f"attempted={r.attempted} failed={r.failed}")
```

## Interview check

- **Why shouldn't you validate input with assert?**
  > Running with `-O` strips asserts, so the check disappears in optimized deployments. Raise `ValueError`/`TypeError` explicitly.
- **What's wrong with `assert (x > 0, "msg")`?**
  > It asserts a non-empty tuple, which is always truthy, so it never fails. Python emits a SyntaxWarning.
- **When are doctests a good fit?**
  > Small, pure functions where examples double as documentation. For complex setup, fixtures or mocking, use unittest/pytest.
- **How do you make doctests robust to non-deterministic output?**
  > Print sorted collections, round floats, use `+ELLIPSIS` / `+NORMALIZE_WHITESPACE`, avoid ids and timestamps.
