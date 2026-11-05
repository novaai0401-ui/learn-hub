---
title: Generics, TypeVar and overloads
description: Generic functions and classes, PEP 695 syntax, bounds and constraints, variance, and @overload.
minutes: 12
objectives:
  - Write generic functions and classes that preserve types
  - Choose between bound and constrained TypeVars
  - Explain variance (why list[int] isn't list[float])
---

## Explain it like I'm 10

Generics let one piece of code work with many types while remembering which type it is handling. Put whole numbers into a generic box and the checker knows whole numbers come out, not just "something".

Think of a vending-machine slot that can hold crisps, chocolate or juice, one kind at a time. A smart machine remembers "this slot holds juice", so it never promises crisps from it. A type variable, often called T, is that "whatever this slot holds" label.

Tiny example: first([1, 2]) is known to give a whole number and first("ab") text, from one function. A Stack[int] tells the checker only ints may go in (Python itself does not stop you). biggest(3, 7) gives 7 and works for anything comparable. Puzzle: a list of ints is not accepted where a list of floats is wanted, because the receiver could add 1.5 and spoil it; a read-only sequence is fine.

Words to know:
- **Generic**: works across types while tracking which one.
- **TypeVar (T)**: a placeholder for one consistent type.
- **Generic class**: a class with a placeholder, like Stack[int].
- **Bound**: limits T to a type and its subtypes.
- **Constrained TypeVar**: exactly one of a few listed types.
- **Variance**: whether a box of a narrow type counts as a box of a wider type.
- **Invariant / covariant / contravariant**: never / yes when read-only / reversed for inputs.
- **@overload**: lists call shapes and return types.
- **ParamSpec**: lets decorators keep parameter lists.

## Why generics

`def first(xs: list) -> object` loses information. A **type variable** links input and output.

```python run
from typing import TypeVar, Sequence

T = TypeVar("T")

def first(xs: Sequence[T]) -> T:
    return xs[0]

print(first([1, 2]), first("ab"))       # checker infers int, then str
print(T, T.__name__)
```

Python 3.12 (PEP 695) adds inline syntax with no `TypeVar` boilerplate. It is equivalent; this
course uses `TypeVar` so code also runs on 3.11.

```python
def last[U](xs: Sequence[U]) -> U: ...
class Box[V]: ...
type Pair[K] = tuple[K, K]          # type alias statement
```

## Generic classes

```python run
from typing import Generic, TypeVar

T = TypeVar("T")

class Stack(Generic[T]):
    def __init__(self) -> None:
        self._items: list[T] = []
    def push(self, item: T) -> None:
        self._items.append(item)
    def pop(self) -> T:
        return self._items.pop()
    def __len__(self) -> int:
        return len(self._items)

s: Stack[int] = Stack()
s.push(1); s.push(2)
print(s.pop(), len(s))
```

## Bounds and constraints

* `TypeVar("N", bound=Comparable)`: any subtype of the bound.
* `TypeVar("S", str, bytes)`: exactly one of the listed types (no mixing).

```python run
from typing import TypeVar, Protocol, Any

class SupportsLT(Protocol):
    def __lt__(self, other: Any, /) -> bool: ...

C = TypeVar("C", bound=SupportsLT)

def biggest(a: C, b: C) -> C:
    return b if a < b else a

S = TypeVar("S", str, bytes)
def double(x: S) -> S:
    return x + x

print(biggest(3, 7), biggest("pear", "apple"), double("ab"), double(b"x"))
```

## Variance

* `list[int]` is **not** a `list[float]`: lists are mutable (**invariant**); someone could append a float.
* `Sequence[int]` **is** a `Sequence[float]`: read-only containers are **covariant**.
* `Callable[[float], None]` is a `Callable[[int], None]`: parameters are **contravariant**.

That's another reason to type parameters with `Sequence`/`Mapping`.

## @overload

When the return type depends on argument types, describe each case; only the final
implementation runs.

```python run
from typing import overload

@overload
def parse(x: str) -> int: ...
@overload
def parse(x: list[str]) -> list[int]: ...
def parse(x):
    return [int(i) for i in x] if isinstance(x, list) else int(x)

print(parse("5"), parse(["1", "2"]))
```

## ParamSpec: typing decorators

A decorator typed as `Callable[..., R]` loses the wrapped function's parameters. `ParamSpec`
(3.10) captures them so the checker still validates calls; `Concatenate` adds or removes
leading parameters.

```python run
import functools
from typing import Callable, ParamSpec, TypeVar, Concatenate

P = ParamSpec("P")
R = TypeVar("R")

def logged(fn: Callable[P, R]) -> Callable[P, R]:
    @functools.wraps(fn)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        print("calling", fn.__name__, args, kwargs)
        return fn(*args, **kwargs)
    return wrapper

def with_user(fn: Callable[Concatenate[str, P], R]) -> Callable[P, R]:
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        return fn("ana", *args, **kwargs)        # injects the first argument
    return wrapper

@logged
def add(a: int, b: int = 0) -> int:
    return a + b

@with_user
def greet(user: str, punct: str) -> str:
    return f"hi {user}{punct}"

print(add(2, b=3), greet("!"))
# mypy would reject add("x") and greet() here; with Callable[..., R] it could not.
```

Python 3.12 adds the shorter `def logged[**P, R](fn: Callable[P, R]) -> Callable[P, R]` syntax.
## Exercise 1: generic group_by

Write `group_by(items, key)` typed with two type variables (item `T`, key `K`) returning
`dict[K, list[T]]`, preserving first-seen key order.

```python exercise id=groupby
from collections.abc import Callable, Iterable

def group_by(items, key):
    # TODO: add type hints and implement
    return {}

print(group_by(["apple", "avocado", "bean", "beet", "corn"], lambda s: s[0]))
print(group_by(range(7), lambda n: n % 3))
```

```text expect id=groupby
{'a': ['apple', 'avocado'], 'b': ['bean', 'beet'], 'c': ['corn']}
{0: [0, 3, 6], 1: [1, 4], 2: [2, 5]}
```

```python solution id=groupby
from collections.abc import Callable, Iterable

from typing import TypeVar

T = TypeVar("T")
K = TypeVar("K")

def group_by(items: Iterable[T], key: Callable[[T], K]) -> dict[K, list[T]]:
    out: dict[K, list[T]] = {}
    for item in items:
        out.setdefault(key(item), []).append(item)
    return out

print(group_by(["apple", "avocado", "bean", "beet", "corn"], lambda s: s[0]))
print(group_by(range(7), lambda n: n % 3))
```

## Exercise 2: a generic Result

Create a generic `Result[T]` dataclass holding `value: T | None` and `error: str | None`, with
classmethods `ok(v)` and `fail(msg)` and a method `unwrap_or(default)`.

```python exercise id=result
from dataclasses import dataclass

# TODO: Result

def divide(a: int, b: int) -> "Result[float]":
    return Result.fail("div by zero") if b == 0 else Result.ok(a / b)

print(divide(6, 3).unwrap_or(-1.0), divide(1, 0).unwrap_or(-1.0), divide(1, 0).error)
```

```text expect id=result
2.0 -1.0 div by zero
```

```python solution id=result
from dataclasses import dataclass
from typing import Generic, TypeVar

T = TypeVar("T")

@dataclass(frozen=True)
class Result(Generic[T]):
    value: T | None = None
    error: str | None = None

    @classmethod
    def ok(cls, v: T) -> "Result[T]":
        return cls(value=v)

    @classmethod
    def fail(cls, msg: str) -> "Result[T]":
        return cls(error=msg)

    def unwrap_or(self, default: T) -> T:
        return default if self.error is not None else self.value  # type: ignore[return-value]

def divide(a: int, b: int) -> "Result[float]":
    return Result.fail("div by zero") if b == 0 else Result.ok(a / b)

print(divide(6, 3).unwrap_or(-1.0), divide(1, 0).unwrap_or(-1.0), divide(1, 0).error)
```

## Interview check

- **What problem does TypeVar solve?**
  > It links types across parameters and return values, so `first(list[int])` is known to return `int`, not `object`.
- **bound vs constrained TypeVar?**
  > `bound=X` accepts any subtype of X and preserves it; constraints `(str, bytes)` mean exactly one of those types per call.
- **Why is `list[int]` not assignable to `list[float]`?**
  > Mutable containers are invariant: a function taking `list[float]` could append `1.5`, corrupting the caller's `list[int]`. Use `Sequence[float]`, which is covariant.
- **What does `@overload` do at runtime?**
  > Nothing useful; the overload stubs are replaced by the final implementation. It only informs the type checker.
