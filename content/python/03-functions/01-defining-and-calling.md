---
title: Defining functions, defaults and return values
description: def, positional vs keyword arguments, default values, docstrings and multiple return values.
minutes: 10
objectives:
  - Define functions with positional, keyword and default parameters
  - Return multiple values with tuples and unpack them
  - Explain that functions are first-class objects
---

## Explain it like I'm 10

A function is a named mini-recipe you write once and use many times. You hand it ingredients, it does its job, and it can hand back a result.

Think of a juice machine. Fruit goes in, you press the button, juice comes out. Some settings have a default, like "medium cup", unless you ask for large. You can give settings in order or by name: "cup: large".

Tiny example: greet("Ada") gives "Hello, Ada!" and greet("Ada", "Hi") gives "Hi, Ada!". A function can return two things at once: the smallest and biggest of 3, 9, 1 are 1 and 9. One surprise: a default is made once, when the recipe is written, so a default empty basket keeps items from the last call.

Words to know:
- **def**: starts a function definition.
- **Parameter / argument**: the slot / the value put in it.
- **Keyword argument**: passed by name, like greeting="Hi".
- **Default value**: used when you leave an argument out.
- **return**: hands a result back.
- **Tuple**: a fixed group of values.
- **Unpacking**: splitting a group into separate names.
- **Docstring**: a description inside a function.
- **First-class**: functions are values you can store and pass.

## Anatomy of a function

```python run
def greet(name, greeting="Hello", punctuation="!"):
    """Return a greeting. Docstrings become __doc__."""
    return f"{greeting}, {name}{punctuation}"

print(greet("Ada"))
print(greet("Ada", "Hi"))
print(greet("Ada", punctuation="?"))
print(greet(greeting="Yo", name="Bob"))
print(greet.__doc__)
print(greet.__name__)
```

Positional arguments must come before keyword arguments at the call site. Parameters with defaults
must come after those without.

## Functions are objects

A function is a value: assign it, store it in a dict, pass it to another function.

```python run
def add(a, b): return a + b
def mul(a, b): return a * b

ops = {"+": add, "*": mul}
print(ops["+"](2, 3), ops["*"](2, 3))

def apply(f, x, y):
    return f(x, y)
print(apply(mul, 4, 5))
print(type(add).__name__)
```

## Multiple return values are one tuple

```python run
def min_max(nums):
    return min(nums), max(nums)   # builds a tuple

result = min_max([3, 9, 1])
print(result, type(result).__name__)
lo, hi = min_max([3, 9, 1])       # unpacking
print(lo, hi)

def nothing():
    pass
print(nothing())                  # implicit None
```

## Default values are evaluated once

Defaults are computed when `def` runs, not per call. This is the famous mutable-default trap;
the fix is a `None` sentinel. (We revisit it in Idioms & gotchas.)

```python run
def bad(item, bucket=[]):
    bucket.append(item)
    return bucket

print(bad(1))
print(bad(2))          # [1, 2] — same list!

def good(item, bucket=None):
    if bucket is None:
        bucket = []
    bucket.append(item)
    return bucket

print(good(1))
print(good(2))
```

## Exercise 1: keyword-friendly formatter

Write `describe(name, age, city="unknown")` that returns `"<name> (<age>) from <city>"`.

```python exercise id=describe
def describe(name, age, city="unknown"):
    # TODO
    return ""

print(describe("Ann", 30))
print(describe(age=41, name="Bob", city="Oslo"))
```

```text expect id=describe
Ann (30) from unknown
Bob (41) from Oslo
```

```python solution id=describe
def describe(name, age, city="unknown"):
    return f"{name} ({age}) from {city}"

print(describe("Ann", 30))
print(describe(age=41, name="Bob", city="Oslo"))
```

## Exercise 2: stats tuple

Return `(count, total, mean)` for a list of numbers; mean should be `0.0` for an empty list.
Unpack the result when printing.

```python exercise id=stats
def stats(nums):
    # TODO
    return (0, 0, 0.0)

c, t, m = stats([2, 4, 9])
print(c, t, m)
c, t, m = stats([])
print(c, t, m)
```

```text expect id=stats
3 15 5.0
0 0 0.0
```

```python solution id=stats
def stats(nums):
    count = len(nums)
    total = sum(nums)
    mean = total / count if count else 0.0
    return count, total, mean

c, t, m = stats([2, 4, 9])
print(c, t, m)
c, t, m = stats([])
print(c, t, m)
```

## Interview check

- **What does a function without a `return` statement return?**
  > `None`, implicitly. So does a bare `return`.
- **When are default argument values evaluated?**
  > Once, at function definition time. Hence a mutable default like `[]` is shared across calls; use `None` and create the object inside the function.
- **How does Python return multiple values?**
  > It returns a single tuple; the caller unpacks it. `return a, b` is `return (a, b)`.
- **What does "functions are first-class" mean?**
  > Functions are ordinary objects: they can be assigned to variables, stored in collections, passed as arguments and returned from other functions. This enables decorators, callbacks and higher-order functions.
