---
title: Abstract base classes and protocols
description: Nominal interfaces with abc.ABC, structural typing with typing.Protocol, and duck typing.
minutes: 11
objectives:
  - Define abstract methods that subclasses must implement
  - Use collections.abc to get mixin methods for free
  - Contrast nominal (ABC) and structural (Protocol) typing
---

## Explain it like I'm 10

Sometimes you want to promise "any object used here can do these things". An abstract base class is a parent you must inherit from and fill in. A protocol just lists the abilities, and anything with them fits.

Think of a job advert. An abstract base class says "you must be a member of the Plumbers' Club, and members must know how to fix a pipe". A protocol says "anyone who can fix a pipe may apply". Plain duck typing is the everyday version: if it quacks like a duck, treat it as one.

Tiny example: a Shape blueprint requires an area. Square provides it, so Square(3) describes itself as having area 9.00. A shape that forgot area cannot even be created. A SupportsClose protocol fits any object with a close method, so an unrelated Conn class works.

Words to know:
- **Duck typing**: using an object by what it can do.
- **Abstract base class (ABC)**: a parent with required methods.
- **abstractmethod**: marks a method subclasses must provide.
- **Instantiation**: creating an object from a class.
- **collections.abc**: ready-made ABCs that give free methods.
- **Protocol**: required methods, matched by shape.
- **Nominal / structural**: fits by family / by abilities.
- **runtime_checkable**: lets isinstance check a protocol's methods exist.
- **Static type checker**: checks types without running code.

## Duck typing first

Python code usually asks "can it do X?" rather than "is it a Y?". Anything with a `.read()`
works where a file is expected. ABCs and protocols make that contract explicit.

## abc.ABC: enforce an interface

```python run
from abc import ABC, abstractmethod

class Shape(ABC):
    @abstractmethod
    def area(self): ...
    def describe(self):                  # concrete method using the abstract one
        return f"{type(self).__name__} with area {self.area():.2f}"

class Square(Shape):
    def __init__(self, s):
        self.s = s
    def area(self):
        return self.s ** 2

class Broken(Shape):
    pass

print(Square(3).describe())
try:
    Broken()
except TypeError as e:
    print("TypeError:", e)
```

The check happens at **instantiation**, not at class definition.

## collections.abc: implement a few, get many

Inherit from `collections.abc.Sequence` or `Mapping`, implement the abstract methods, and the
mixin methods (`__contains__`, `__iter__`, `index`, `count`, `keys`, `items`, `get`...) come free.

```python run
from collections.abc import Mapping, Iterable

class Config(Mapping):
    def __init__(self, data):
        self._d = dict(data)
    def __getitem__(self, k):
        return self._d[k.lower()]
    def __iter__(self):
        return iter(self._d)
    def __len__(self):
        return len(self._d)

c = Config({"host": "db", "port": 5432})
print(c["HOST"], "port" in c, c.get("missing", "-"), sorted(c.items()))
print(isinstance(c, Mapping), isinstance([1], Iterable), isinstance(5, Iterable))
```

## typing.Protocol: structural typing

A `Protocol` matches any class with the right methods, **no inheritance required**. Static
checkers (mypy, pyright) verify it; add `@runtime_checkable` to allow `isinstance` (which only
checks method presence, not signatures).

```python run
from typing import Protocol, runtime_checkable

@runtime_checkable
class SupportsClose(Protocol):
    def close(self) -> None: ...

class Conn:
    def close(self):
        print("conn closed")

class Nope:
    pass

def shutdown(*things: SupportsClose):
    for t in things:
        t.close()

shutdown(Conn())
print(isinstance(Conn(), SupportsClose), isinstance(Nope(), SupportsClose))
```

| | ABC | Protocol |
|---|---|---|
| Matching | Nominal: must subclass (or `register`) | Structural: has the methods |
| Enforced | At instantiation, runtime | By static type checker |
| Shared code | Yes, concrete methods | Usually not |
| Third-party classes | Need `register` | Work automatically |

## Exercise 1: abstract repository

Make `Repo` an ABC with abstract `get(key)` and a concrete `get_or(key, default)` that returns
the default on `KeyError`. Implement `DictRepo`, and show that instantiating `Repo` fails.

```python exercise id=repo
# TODO: Repo (ABC) and DictRepo

r = DictRepo({"a": 1})
print(r.get("a"), r.get_or("z", 0))
try:
    Repo()
    print("created")
except TypeError:
    print("abstract")
```

```text expect id=repo
1 0
abstract
```

```python solution id=repo
from abc import ABC, abstractmethod

class Repo(ABC):
    @abstractmethod
    def get(self, key): ...
    def get_or(self, key, default):
        try:
            return self.get(key)
        except KeyError:
            return default

class DictRepo(Repo):
    def __init__(self, d):
        self.d = d
    def get(self, key):
        return self.d[key]

r = DictRepo({"a": 1})
print(r.get("a"), r.get_or("z", 0))
try:
    Repo()
    print("created")
except TypeError:
    print("abstract")
```

## Exercise 2: a Sequence for free methods

Subclass `collections.abc.Sequence` to make `Squares(n)` (0, 1, 4, ...). Implement only
`__getitem__` and `__len__`; then `in`, `index`, `count` and `reversed` should work.

```python exercise id=squares
from collections.abc import Sequence

class Squares(Sequence):
    def __init__(self, n):
        self.n = n
    # TODO

s = Squares(5)
print(list(s), 9 in s, s.index(16), s.count(4), list(reversed(s)))
```

```text expect id=squares
[0, 1, 4, 9, 16] True 4 1 [16, 9, 4, 1, 0]
```

```python solution id=squares
from collections.abc import Sequence

class Squares(Sequence):
    def __init__(self, n):
        self.n = n
    def __getitem__(self, i):
        if not 0 <= i < self.n:
            raise IndexError(i)
        return i * i
    def __len__(self):
        return self.n

s = Squares(5)
print(list(s), 9 in s, s.index(16), s.count(4), list(reversed(s)))
```

## Interview check

- **When is an abstract method enforced?**
  > When you instantiate the class: `TypeError: Can't instantiate abstract class ...`. Defining the subclass is fine.
- **ABC vs Protocol?**
  > ABCs are nominal (explicit subclassing, runtime enforcement, can share code); Protocols are structural (any class with matching methods, checked statically). Protocols fit third-party types and loose coupling.
- **What does `isinstance` with a runtime_checkable Protocol check?**
  > Only that the attributes/methods exist, not their signatures or return types.
- **Why subclass `collections.abc.Mapping` instead of `dict`?**
  > Subclassing dict is fragile: `get`, `update` and others don't route through your `__getitem__`/`__setitem__`. The ABC builds mixins on your methods, so behavior is consistent.
