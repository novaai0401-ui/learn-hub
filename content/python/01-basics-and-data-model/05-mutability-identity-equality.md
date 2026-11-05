---
title: Mutability, identity and equality
description: Mutable vs immutable types, is vs ==, aliasing, and why assignment never copies.
minutes: 14
objectives:
  - Classify built-in types as mutable or immutable
  - Explain the difference between `is` and `==`
  - Predict aliasing effects when passing objects to functions
---

## Explain it like I'm 10

Some Python values can change after they are made (lists, dicts) and some cannot (numbers, text, tuples). It also matters whether two names point at the same thing or at two things that merely look alike.

Picture two identical teddy bears from one shop. They look equal, but they are two bears. If you and your sister share one bear and she puts a hat on it, you see the hat too. "Equal" means looks the same; "is" means literally the same bear.

Tiny example: "a" and "c" point at one list [1, 2, 3]. Adding 4 through "c" shows in "a". "b" points at a separate [1, 2, 3], so it stays put. Building a grid by copying one row three times gives three names for one row, so writing in one writes in all.

Words to know:
- **Mutable / immutable**: can / cannot be changed in place.
- **Identity (is)**: the same object.
- **Equality (==)**: the same value.
- **Alias**: a second name for one object.
- **Rebinding**: moving a name to another object.
- **Hashable**: has a fixed fingerprint, so it can be a dict key.
- **Shallow / deep copy**: copy the outer box / everything inside too.

## Two kinds of objects

| Immutable | Mutable |
|---|---|
| `int`, `float`, `bool`, `complex` | `list`, `dict`, `set` |
| `str`, `bytes`, `tuple`, `frozenset` | `bytearray`, user classes by default |
| `range`, `None` | |

Immutable objects cannot change after creation; "modifying" them yields a new object. Only
immutable (hashable) objects can be dict keys or set members.

```python run
t = (1, 2, 3)
try:
    t[0] = 99
except TypeError as e:
    print("tuple:", e)

d = {}
d[(1, 2)] = "ok"           # tuple key works
try:
    d[[1, 2]] = "nope"     # list key fails
except TypeError as e:
    print("dict:", e)
```

## `is` compares identity, `==` compares value

`a is b` asks "are these the same object?" `a == b` asks "do they have equal value?" (via
`__eq__`). Two equal lists are usually two distinct objects.

```python run
a = [1, 2, 3]
b = [1, 2, 3]
c = a
print(a == b, a is b)    # equal value, different objects
print(a == c, a is c)    # same object
b.append(4)
print(a, b)              # a unaffected
c.append(4)
print(a)                 # a changed: c is an alias
```

## Rebinding vs mutating

`x = x + [4]` **rebinds** `x` to a new list. `x += [4]` or `x.append(4)` **mutates** the existing
list in place. Watch the aliases.

```python run
x = [1, 2, 3]
alias = x
x = x + [4]        # new list
print(alias, x)    # alias still points to the old one

y = [1, 2, 3]
alias = y
y += [4]           # in-place extend
print(alias, y)    # both see it

# tuples: += creates a new tuple (immutable)
t = (1, 2)
alias = t
t += (3,)
print(alias, t)
```

## Functions receive references

Python passes object references by value ("call by sharing"). Mutating a parameter is visible
to the caller; rebinding the parameter is not.

```python run
def mutate(lst):
    lst.append("mutated")

def rebind(lst):
    lst = lst + ["rebound"]   # new local list
    return lst

data = ["start"]
mutate(data)
print(data)
rebind(data)
print(data)                   # unchanged
print(rebind(data))
```

## Shallow copies share nested objects

```python run
import copy
matrix = [[0, 0], [0, 0]]
shallow = list(matrix)          # or matrix[:] or matrix.copy()
deep = copy.deepcopy(matrix)
shallow[0][0] = 1
print(matrix)                   # inner list shared!
print(deep)                     # independent

rows = [[0] * 2] * 2            # classic trap: 2 references to ONE inner list
rows[0][0] = 9
print(rows)
rows_ok = [[0] * 2 for _ in range(2)]
rows_ok[0][0] = 9
print(rows_ok)
```

## Exercise 1: predict aliasing

Without running first, decide what each print produces, then fill in `print` calls.

```python exercise id=alias
a = [1, 2]
b = a
a.append(3)
a = [0]
# TODO: print b, then print a
```

```text expect id=alias
[1, 2, 3]
[0]
```

```python solution id=alias
a = [1, 2]
b = a
a.append(3)
a = [0]
print(b)
print(a)
```

## Exercise 2: independent grid

Build a 3×3 grid of zeros where changing one cell changes only that cell. Then set `grid[1][1]`
to `5` and print each row.

```python exercise id=grid
grid = [[0] * 3] * 3   # TODO: fix so rows are independent
grid[1][1] = 5
for row in grid:
    print(row)
```

```text expect id=grid
[0, 0, 0]
[0, 5, 0]
[0, 0, 0]
```

```python solution id=grid
grid = [[0] * 3 for _ in range(3)]
grid[1][1] = 5
for row in grid:
    print(row)
```

## Exercise 3: equal but not identical

Create two tuples that are `==` but not `is`, and two names that are `is`. Print the four boolean
results in order: `t1 == t2`, `t1 is t2`, `t1 == t3`, `t1 is t3`.

```python exercise id=ident
t1 = (1, [2])
# TODO: t2 equal in value, distinct object; t3 the same object as t1
t2 = None
t3 = None
print(t1 == t2, t1 is t2, t1 == t3, t1 is t3)
```

```text expect id=ident
True False True True
```

```python solution id=ident
t1 = (1, [2])
t2 = (1, [2])
t3 = t1
print(t1 == t2, t1 is t2, t1 == t3, t1 is t3)
```

## Interview check

- **Is Python pass-by-value or pass-by-reference?**
  > Neither in the C++ sense. It passes object references by value ("call by sharing"): the callee can mutate a shared mutable object but cannot rebind the caller's name.
- **Difference between `is` and `==`?**
  > `is` checks identity (same object). `==` checks equality via `__eq__`. Use `is` only for singletons like `None`, `True`, `False`, or when identity is genuinely the question.
- **Why does `[[0] * 3] * 3` behave unexpectedly?**
  > The outer `* 3` repeats the *reference* to one inner list three times, so all rows alias the same list. Use a comprehension to create distinct inner lists.
- **What makes an object hashable, and why must dict keys be hashable?**
  > It must implement `__hash__` consistent with `__eq__`, and its hash must not change over its lifetime. Dicts locate keys by hash; a key that mutates would be lost in the wrong bucket. Mutable built-ins set `__hash__ = None`.
- **Does `x += y` always mutate `x`?**
  > No. It calls `__iadd__` if defined (lists mutate in place); otherwise it falls back to `x = x + y`, which creates a new object (tuples, strings, ints).
