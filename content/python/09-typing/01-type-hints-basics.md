---
title: Type hints fundamentals
description: Annotating functions and variables, Optional/union syntax, collections, Callable, Any vs object, and how hints behave at runtime.
minutes: 12
objectives:
  - Annotate functions with builtin generics and X | None
  - Understand that hints are not enforced at runtime
  - Use cast, TYPE_CHECKING and get_type_hints
---

## Explain it like I'm 10

Type hints are notes in your code saying what kind of value goes where: "this is text", "this returns a whole number". Python ignores them while running; separate checking tools read them and warn you about mistakes beforehand.

Think of labels on kitchen jars: sugar, salt, flour. Labels cannot stop someone pouring salt into the sugar jar, but a careful helper reading them would spot it before you bake. Hints are the labels; a type checker is the helper.

Tiny example: greet is labelled "name is text, times is a whole number, returns text". greet("ann", 2) gives "hi ann, hi ann". greet(42) still runs, because Python ignores labels at run time, but a checker would complain. A function labelled "text or nothing" may return None for an empty list.

Words to know:
- **Type hint (annotation)**: a note on what type a value should be.
- **Static type checker**: a tool like mypy that checks without running.
- **X | None**: an X or nothing; also Optional.
- **Union**: one of several types.
- **Callable**: something you can call.
- **Sequence / Iterable / Mapping**: broad collection shapes.
- **Any / object**: no checking / anything, but check before use.
- **Narrowing**: a test like isinstance that pins the exact type.
- **cast / TYPE_CHECKING**: "trust me" / imports only for the checker.

## Hints are metadata, not checks

CPython stores annotations but never enforces them. A static checker (mypy, pyright) reads them.

```python run
def greet(name: str, times: int = 1) -> str:
    return ", ".join([f"hi {name}"] * times)

print(greet("ann", 2))
print(greet(42))                     # runs fine; a type checker would flag it
print(greet.__annotations__)
```

## Modern syntax (3.9+/3.10+)

| Old (`typing`) | Modern |
|---|---|
| `List[int]`, `Dict[str, int]` | `list[int]`, `dict[str, int]` |
| `Optional[str]` | `str \| None` |
| `Union[int, str]` | `int \| str` |
| `Tuple[int, ...]` | `tuple[int, ...]` (variable length) |

```python run
from collections.abc import Callable, Iterable, Mapping, Sequence

def first_or_none(items: Sequence[str]) -> str | None:
    return items[0] if items else None

def apply(fn: Callable[[int, int], int], pairs: Iterable[tuple[int, int]]) -> list[int]:
    return [fn(a, b) for a, b in pairs]

def total(prices: Mapping[str, float]) -> float:
    return sum(prices.values())

print(first_or_none([]), first_or_none(["x"]))
print(apply(lambda a, b: a * b, [(2, 3), (4, 5)]))
print(total({"a": 1.5, "b": 2.0}))
```

> **Accept abstract, return concrete.** Parameters typed as `Iterable`/`Sequence`/`Mapping`
> accept more callers; return `list`/`dict` so callers know what they get.

## Any vs object

* `Any` turns off checking: everything is allowed on it and it is assignable to anything.
* `object` is the safe top type: you can pass anything in, but can do almost nothing with it
  without narrowing (`isinstance`).

## Narrowing

Checkers understand `isinstance`, `is None` checks, and early returns.

```python run
def length(x: int | str | None) -> int:
    if x is None:
        return 0
    if isinstance(x, str):
        return len(x)          # x: str here
    return x                   # x: int here

print(length(None), length("abc"), length(7))
```

## Runtime tools

```python run
from typing import TYPE_CHECKING, cast, get_type_hints

if TYPE_CHECKING:                 # False at runtime; avoids import cycles for hint-only imports
    from decimal import Decimal

def price(x: "Decimal") -> str:   # string (forward) reference
    return str(x)

def to_int(raw: object) -> int:
    return cast(int, raw)         # tells the checker; does nothing at runtime

print(to_int("not an int"))
print(get_type_hints(to_int))
```

## Exercise 1: annotate and validate

Write `parse_scores(raw: dict[str, str]) -> dict[str, int]` that converts values with `int`,
skipping (not including) entries that fail. Then print the annotations' return type name.

```python exercise id=scores
# TODO: def parse_scores...

print(parse_scores({"ann": "90", "bob": "x", "cy": "75"}))
print(parse_scores.__annotations__["return"])
```

```text expect id=scores
{'ann': 90, 'cy': 75}
dict[str, int]
```

```python solution id=scores
def parse_scores(raw: dict[str, str]) -> dict[str, int]:
    out: dict[str, int] = {}
    for k, v in raw.items():
        try:
            out[k] = int(v)
        except ValueError:
            continue
    return out

print(parse_scores({"ann": "90", "bob": "x", "cy": "75"}))
print(parse_scores.__annotations__["return"])
```

## Exercise 2: a tiny runtime checker

Write a decorator `checked` that uses `inspect.signature(fn).bind(...)` and `get_type_hints` to
raise `TypeError("<param> must be <type name>")` when an argument isn't an instance of a plain
class annotation.

```python exercise id=checked
import inspect
from typing import get_type_hints

def checked(fn):
    # TODO
    return fn

@checked
def repeat(s: str, n: int) -> str:
    return s * n

print(repeat("ab", 2))
try:
    repeat("ab", "2")
except TypeError as e:
    print(e)
```

```text expect id=checked
abab
n must be int
```

```python solution id=checked
import functools
import inspect
from typing import get_type_hints

def checked(fn):
    hints = get_type_hints(fn)
    sig = inspect.signature(fn)
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        bound = sig.bind(*args, **kwargs)
        for name, value in bound.arguments.items():
            t = hints.get(name)
            if isinstance(t, type) and not isinstance(value, t):
                raise TypeError(f"{name} must be {t.__name__}")
        return fn(*args, **kwargs)
    return wrapper

@checked
def repeat(s: str, n: int) -> str:
    return s * n

print(repeat("ab", 2))
try:
    repeat("ab", "2")
except TypeError as e:
    print(e)
```

## Interview check

- **Does Python enforce type hints?**
  > No. They're stored in `__annotations__` and used by static checkers, IDEs, and libraries like pydantic or dataclasses that choose to read them.
- **`Any` vs `object`?**
  > `Any` disables checking in both directions; `object` accepts anything but requires narrowing before use, so it's type-safe.
- **Why type parameters as `Iterable` rather than `list`?**
  > It accepts tuples, sets, generators; the function only promises to iterate. Be liberal in what you accept.
- **What is `TYPE_CHECKING` for?**
  > Imports needed only for annotations, avoiding runtime cost and circular imports; reference them with string annotations.
