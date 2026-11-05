---
title: Classes and dunder methods
description: Instances vs class attributes, __init__, __repr__ vs __str__, __eq__/__hash__, and operator overloading.
minutes: 14
objectives:
  - Distinguish class attributes from instance attributes
  - Implement __repr__, __str__, __eq__ and __hash__ correctly
  - Overload operators and container protocols (__len__, __getitem__, __contains__)
---

## Explain it like I'm 10

A class is a blueprint for your own kind of thing, with its own data and actions. Each thing made from it is an instance. Special double-underscore methods let your things work with +, ==, len and printing.

Think of a star-shaped cookie cutter. The cutter is the class; each cookie is an instance. All share the shape, but each can have its own sprinkles. Special methods teach your cookies the house rules: "when asked how many, say this", "when two are added, do this".

Tiny example: Vec(1, 2) plus Vec(3, 4) gives Vec(4, 6), because you taught + how to add arrows. Vec(1, 2) == Vec(1, 2) is true because you taught == to compare the numbers. A Deck that knows its length and how to hand out card i can be looped over and searched for free.

Words to know:
- **Class / instance**: the blueprint / one object made from it.
- **Attribute**: data attached to an object or class.
- **Class vs instance attribute**: shared by all / owned by one.
- **__init__**: setup that runs when an instance is made.
- **Dunder method**: a method Python calls for built-in syntax.
- **__repr__ / __str__**: developer view / friendly view.
- **__eq__ / __hash__**: equality / the fingerprint for sets and dicts.
- **NotImplemented**: "I cannot handle this; try the other side".

## Classes are objects too

A class body runs once and its names become **class attributes**, shared by every instance.
Assigning through `self` creates an **instance attribute** that shadows the class one.

```python run
class Counter:
    created = 0              # class attribute, shared

    def __init__(self, name):
        self.name = name     # instance attribute
        Counter.created += 1

a, b = Counter("a"), Counter("b")
print(Counter.created, a.created)
a.created = 99               # shadows on a only
print(a.created, b.created, Counter.created)
print(sorted(vars(a)))       # instance __dict__
```

## The data model: dunder methods

Python syntax dispatches to "dunder" (double underscore) methods: `len(x)` calls `x.__len__()`,
`a + b` calls `a.__add__(b)`, `x[i]` calls `x.__getitem__(i)`.

| Syntax | Method |
|---|---|
| `repr(x)` / `str(x)` | `__repr__` / `__str__` |
| `a == b` | `__eq__` |
| `hash(x)` | `__hash__` |
| `a + b`, `a * b` | `__add__`, `__mul__` (and `__radd__` for reflected) |
| `len(x)`, `x[i]`, `v in x` | `__len__`, `__getitem__`, `__contains__` |
| `bool(x)` | `__bool__`, else `__len__` |

```python run
class Vec:
    def __init__(self, x, y):
        self.x, self.y = x, y
    def __repr__(self):
        return f"Vec({self.x}, {self.y})"     # unambiguous, for developers
    def __str__(self):
        return f"<{self.x}, {self.y}>"        # friendly, for users
    def __add__(self, other):
        if not isinstance(other, Vec):
            return NotImplemented             # let Python try other.__radd__
        return Vec(self.x + other.x, self.y + other.y)
    def __mul__(self, k):
        return Vec(self.x * k, self.y * k)
    __rmul__ = __mul__                        # 3 * v
    def __eq__(self, other):
        return isinstance(other, Vec) and (self.x, self.y) == (other.x, other.y)
    def __hash__(self):
        return hash((self.x, self.y))
    def __bool__(self):
        return bool(self.x or self.y)

v = Vec(1, 2)
print(v, repr(v), [v])          # containers use repr
print(v + Vec(3, 4), 3 * v, v * 2)
print(v == Vec(1, 2), len({v, Vec(1, 2)}), bool(Vec(0, 0)))
try:
    v + 1
except TypeError as e:
    print("TypeError:", e)
```

> **The `__eq__`/`__hash__` rule.** Defining `__eq__` without `__hash__` sets `__hash__ = None`,
> making instances unhashable. Equal objects must have equal hashes, and the hash must not
> change while the object lives in a set or dict, so only hash immutable state.

## Container protocols

Implement `__len__` and `__getitem__` and you get iteration, `in`, and slicing for free.

```python run
class Deck:
    def __init__(self):
        self._cards = [r + s for s in "SH" for r in "A23"]
    def __len__(self):
        return len(self._cards)
    def __getitem__(self, i):
        return self._cards[i]

d = Deck()
print(len(d), d[0], d[-1], d[1:3])
print("2H" in d, [c for c in d][:2])   # iteration falls back to __getitem__
```

## Exercise 1: a Money class

Implement `Money(amount, currency)` with `__repr__` returning `Money(10, 'USD')`, `__add__` that
raises `ValueError("currency mismatch")` for different currencies, and `__eq__`/`__hash__`.

```python exercise id=money
class Money:
    def __init__(self, amount, currency):
        self.amount, self.currency = amount, currency
    # TODO: __repr__, __add__, __eq__, __hash__

a = Money(10, "USD")
print(repr(a + Money(5, "USD")))
print(a == Money(10, "USD"), len({a, Money(10, "USD")}))
try:
    a + Money(1, "EUR")
except ValueError as e:
    print(e)
```

```text expect id=money
Money(15, 'USD')
True 1
currency mismatch
```

```python solution id=money
class Money:
    def __init__(self, amount, currency):
        self.amount, self.currency = amount, currency
    def __repr__(self):
        return f"Money({self.amount!r}, {self.currency!r})"
    def __add__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        if other.currency != self.currency:
            raise ValueError("currency mismatch")
        return Money(self.amount + other.amount, self.currency)
    def __eq__(self, other):
        return isinstance(other, Money) and (self.amount, self.currency) == (other.amount, other.currency)
    def __hash__(self):
        return hash((self.amount, self.currency))

a = Money(10, "USD")
print(repr(a + Money(5, "USD")))
print(a == Money(10, "USD"), len({a, Money(10, "USD")}))
try:
    a + Money(1, "EUR")
except ValueError as e:
    print(e)
```

## Exercise 2: a sized range-like container

`Evens(n)` represents `0, 2, 4, ...` below `n`. Implement `__len__`, `__getitem__` (raise
`IndexError` when out of range) and `__contains__` in O(1).

```python exercise id=evens
class Evens:
    def __init__(self, n):
        self.n = n
    # TODO

e = Evens(9)
print(len(e), e[0], e[3], list(e))
print(6 in e, 7 in e, 10 in e)
```

```text expect id=evens
5 0 6 [0, 2, 4, 6, 8]
True False False
```

```python solution id=evens
class Evens:
    def __init__(self, n):
        self.n = n
    def __len__(self):
        return (self.n + 1) // 2
    def __getitem__(self, i):
        if not 0 <= i < len(self):
            raise IndexError(i)
        return 2 * i
    def __contains__(self, v):
        return isinstance(v, int) and v % 2 == 0 and 0 <= v < self.n

e = Evens(9)
print(len(e), e[0], e[3], list(e))
print(6 in e, 7 in e, 10 in e)
```

## Interview check

- **`__repr__` vs `__str__`?**
  > `__repr__` is for developers and should be unambiguous (ideally eval-able); `__str__` is for end users. `print` uses `__str__`, falling back to `__repr__`; containers always show elements' `__repr__`.
- **What happens if you define `__eq__` but not `__hash__`?**
  > Python sets `__hash__` to `None`, so instances can't go in sets or be dict keys.
- **Why return `NotImplemented` instead of raising?**
  > It tells Python to try the reflected method on the other operand (`__radd__`) before raising `TypeError`, enabling interop with types you don't know about.
- **Why can mutating a class attribute surprise you?**
  > A mutable class attribute (e.g. a list) is shared by all instances; `self.items.append` mutates the shared one. Initialize per-instance state in `__init__`.
