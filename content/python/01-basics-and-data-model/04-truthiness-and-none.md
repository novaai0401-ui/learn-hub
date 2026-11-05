---
title: Truthiness, None and boolean operators
description: Which values are falsy, how and/or short-circuit and return operands, and how to test for None.
minutes: 10
objectives:
  - List the falsy values and explain __bool__ / __len__
  - Predict what `and` / `or` return (not just True/False)
  - Use `is None` correctly and avoid the empty-collection trap
---

## Explain it like I'm 10

When code asks "if this, then that", it needs a yes or no. In Python almost any value can answer: empty things and zero count as no, things with something inside count as yes. The special value None means "nothing here at all".

Think of lunchboxes. An empty box says "no lunch"; a box with one crumb says yes. A box holding a note that says "0" still has something in it. None is having no lunchbox at all.

Tiny example: an empty name with "name or anonymous" gives "anonymous". But if a friend really scored 0, "score or 3" wrongly swaps their 0 for 3; asking "is the score None?" fixes it. "and" and "or" stop as soon as they know the answer, and hand back one of the actual values.

Words to know:
- **Truthy / falsy**: counts as yes / no in a test.
- **None**: the single "nothing here" value.
- **and / or**: combine tests and return one of the values.
- **Short-circuit**: skip the rest once the answer is known.
- **is**: "is this the very same object?"
- **__bool__ / __len__**: hooks a class uses to decide yes or no.
- **Chained comparison**: 18 <= age < 65 checks both sides.

## Falsy values

Every object has a truth value. Falsy: `False`, `None`, every numeric zero (`0`, `0.0`, `0j`),
every empty collection (`""`, `[]`, `()`, `{}`, `set()`, `range(0)`). Everything else is truthy,
including `"0"`, `" "`, `[None]` and every function or class.

```python run
for v in [0, 0.0, "", [], {}, None, "0", " ", [None], -1]:
    print(repr(v).ljust(8), bool(v))
```

A class decides its own truthiness via `__bool__`, falling back to `__len__`, falling back to
always-true.

```python run
class Cart:
    def __init__(self, items):
        self.items = items
    def __len__(self):
        return len(self.items)

print(bool(Cart([])), bool(Cart(["apple"])))
if not Cart([]):
    print("empty cart")
```

## and / or return operands, not booleans

`x and y` returns `x` if `x` is falsy, otherwise `y`. `x or y` returns `x` if truthy, otherwise
`y`. Evaluation short-circuits: the right side is not evaluated unless needed.

```python run
print(0 and "never", 3 and "yes")
print(0 or "default", "set" or "default")
print(None or [] or 0)        # last operand when all falsy
name = ""
print(name or "anonymous")    # classic default idiom
def loud():
    print("evaluated!")
    return True
print(False and loud())       # loud() never runs
print(True or loud())
```

> **Pitfall:** `value or default` treats `0`, `""` and `[]` as "missing". If zero is a valid
> value use `default if value is None else value`.

## None and identity

`None` is a singleton. Compare with `is`, never `==`, because a class can override `__eq__` to
return anything, and because `is` is faster and reads as intent.

```python run
x = None
print(x is None, x is not None)
def find(items, target):
    for i, v in enumerate(items):
        if v == target:
            return i
    # falls off the end -> implicitly returns None

print(find([1, 2, 3], 2))
print(find([1, 2, 3], 9))
idx = find([], 1)
if idx is None:
    print("not found")
```

## not, comparison chaining and `in`

```python run
print(not 0, not [1])
age = 25
print(18 <= age < 65)          # chained comparison
print(1 < 2 < 3 > 2)
print("a" in "cat", 3 in [1, 2, 3], "k" in {"k": 1})
```

## Exercise 1: safe default

`config.get("retries")` may legitimately be `0`. Write `retries_or_default` so that `0` is kept
and only a missing value (`None`) falls back to `3`.

```python exercise id=safedefault
def retries_or_default(value):
    # TODO: return 3 only when value is None
    return value or 3

print(retries_or_default(None))
print(retries_or_default(0))
print(retries_or_default(5))
```

```text expect id=safedefault
3
0
5
```

```python solution id=safedefault
def retries_or_default(value):
    return 3 if value is None else value

print(retries_or_default(None))
print(retries_or_default(0))
print(retries_or_default(5))
```

## Exercise 2: predict and/or

Fill in the printed results by reasoning about what `and` / `or` return.

```python exercise id=andor
a = [] or {} or "fallback"
b = "first" and "second"
c = 0 and 1 / 0          # must not raise
d = None or 0 or False
# TODO: print a, b, c, d each on its own line
```

```text expect id=andor
fallback
second
0
False
```

```python solution id=andor
a = [] or {} or "fallback"
b = "first" and "second"
c = 0 and 1 / 0
d = None or 0 or False
print(a)
print(b)
print(c)
print(d)
```

## Interview check

- **What does `x or y` return?**
  > `x` if `x` is truthy, otherwise `y`. It returns an operand, not necessarily a `bool`, and `y` is evaluated only if needed.
- **Why `is None` instead of `== None`?**
  > `None` is a singleton, so identity is the correct test. `==` dispatches to `__eq__`, which a class may override (NumPy arrays, for example, return arrays). PEP 8 mandates `is`.
- **How does Python decide the truthiness of a user-defined object?**
  > It calls `__bool__`; if absent, `__len__` (zero is false); if neither is defined, the object is always truthy.
- **What is the danger of `value or default`?**
  > It replaces every falsy value (`0`, `""`, `[]`, `False`), not just `None`. Use an explicit `is None` check when those are valid.
- **Does `1 < 2 < 3` compare `True < 3`?**
  > No. Chained comparisons mean `1 < 2 and 2 < 3`, with the middle operand evaluated once.
