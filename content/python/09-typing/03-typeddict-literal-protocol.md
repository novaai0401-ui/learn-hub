---
title: TypedDict, Literal, Final and Protocol
description: Typing JSON-shaped dicts, closed sets of values, constants, NewType, and structural interfaces.
minutes: 11
objectives:
  - Model dict-shaped data with TypedDict (Required/NotRequired)
  - Restrict values with Literal and constants with Final
  - Define Protocols for dependency injection
---

## Explain it like I'm 10

Four precise kinds of type note. TypedDict describes a dict with known keys. Literal limits a value to a few exact choices. Final marks a constant. NewType gives a separate name to the same kind of value so you cannot mix them up. Protocol describes required abilities.

Think of a trip permission slip with exact boxes: name, class, and an optional phone number (TypedDict). The lunch box allows only "packed" or "school" (Literal). The printed trip date cannot change (Final). A student number and a locker number are both numbers, but must never be swapped (NewType).

Tiny example: a User dict has id 1 and name "ann"; email is optional, so it can fall back to "n/a". A file mode must be "r", "w" or "a"; "x" is rejected. A Session needing "anything with now()" can use a fake clock fixed at 100, then moved to 130 to test expiry.

Words to know:
- **TypedDict**: a dict's keys and value types.
- **Required / NotRequired**: must / need not be present.
- **Literal**: exact allowed choices.
- **Final**: may not be reassigned.
- **NewType**: a distinct name, free at run time.
- **Protocol**: required methods, matched by shape.
- **Dependency injection**: passing in helpers so tests can swap fakes.
- **get_type_hints / get_args**: read hints / a type's choices at run time.

## TypedDict: types for JSON-shaped dicts

At runtime it's a plain `dict`; the checker knows the keys and their value types.

```python run
from typing import TypedDict, NotRequired

class User(TypedDict):
    id: int
    name: str
    email: NotRequired[str]

u: User = {"id": 1, "name": "ann"}
print(u, type(u).__name__)
print(sorted(User.__required_keys__), sorted(User.__optional_keys__))
print(u.get("email", "n/a"))
```

Use TypedDict for data you exchange as dicts (API payloads, config); use a dataclass when you
want an object with behavior.

## Literal and Final

```python run
from typing import Literal, Final, get_args

Mode = Literal["r", "w", "a"]
MAX_RETRIES: Final = 3            # checker forbids reassignment

def open_file(path: str, mode: Mode = "r") -> str:
    if mode not in get_args(Mode):  # runtime guard if input is untrusted
        raise ValueError(f"bad mode {mode!r}")
    return f"{path}:{mode}"

print(open_file("a.txt"), open_file("b.txt", "w"), get_args(Mode), MAX_RETRIES)
try:
    open_file("c", "x")             # a checker rejects this before runtime
except ValueError as e:
    print(e)
```

## NewType: distinct IDs at zero cost

```python run
from typing import NewType

UserId = NewType("UserId", int)
OrderId = NewType("OrderId", int)

def load_user(uid: UserId) -> str:
    return f"user {uid}"

uid = UserId(7)
print(load_user(uid), type(uid).__name__)   # just an int at runtime
# load_user(OrderId(7))  -> checker error: OrderId is not UserId
```

## Protocol for dependency injection

Depend on a small structural interface; tests pass a fake without inheritance or mocks.

```python run
from typing import Protocol

class Clock(Protocol):
    def now(self) -> int: ...

class FixedClock:
    def __init__(self, t: int) -> None:
        self.t = t
    def now(self) -> int:
        return self.t

class Session:
    def __init__(self, clock: Clock, ttl: int) -> None:
        self.clock, self.expires = clock, clock.now() + ttl
    def expired(self) -> bool:
        return self.clock.now() >= self.expires

c = FixedClock(100)
s = Session(c, ttl=30)
print(s.expired()); c.t = 130; print(s.expired())
```

## Exercise 1: validate a TypedDict payload

Write `validate(d)` that checks a dict against `Product` at runtime using `get_type_hints` and
`__required_keys__`: return a sorted list of problems like `missing price` or
`name: expected str`.

```python exercise id=validate
from typing import TypedDict, NotRequired, get_type_hints

class Product(TypedDict):
    name: str
    price: float
    tags: NotRequired[list]

def validate(d):
    # TODO
    return []

print(validate({"name": "pen", "price": 1.5}))
print(validate({"name": 3}))
print(validate({"name": "x", "price": 2.0, "tags": "a"}))
```

```text expect id=validate
[]
['missing price', 'name: expected str']
['tags: expected list']
```

```python solution id=validate
from typing import TypedDict, NotRequired, get_type_hints

class Product(TypedDict):
    name: str
    price: float
    tags: NotRequired[list]

def validate(d):
    problems = []
    hints = get_type_hints(Product)
    for key in Product.__required_keys__:
        if key not in d:
            problems.append(f"missing {key}")
    for key, value in d.items():
        t = hints.get(key)
        if isinstance(t, type) and not isinstance(value, t):
            problems.append(f"{key}: expected {t.__name__}")
    return sorted(problems)

print(validate({"name": "pen", "price": 1.5}))
print(validate({"name": 3}))
print(validate({"name": "x", "price": 2.0, "tags": "a"}))
```

## Exercise 2: Protocol-based notifier

Define a `Notifier` Protocol with `send(msg: str) -> None`, a `ListNotifier` fake that records
messages, and `alert_if_high(n, value, threshold)` that sends `"high: <value>"` when
`value > threshold`.

```python exercise id=notifier
from typing import Protocol
# TODO

fake = ListNotifier()
for v in [5, 12, 9, 20]:
    alert_if_high(fake, v, 10)
print(fake.sent)
```

```text expect id=notifier
['high: 12', 'high: 20']
```

```python solution id=notifier
from typing import Protocol

class Notifier(Protocol):
    def send(self, msg: str) -> None: ...

class ListNotifier:
    def __init__(self) -> None:
        self.sent: list[str] = []
    def send(self, msg: str) -> None:
        self.sent.append(msg)

def alert_if_high(n: Notifier, value: int, threshold: int) -> None:
    if value > threshold:
        n.send(f"high: {value}")

fake = ListNotifier()
for v in [5, 12, 9, 20]:
    alert_if_high(fake, v, 10)
print(fake.sent)
```

## Interview check

- **TypedDict vs dataclass?**
  > TypedDict types a plain dict (zero runtime cost, ideal for JSON); a dataclass creates a real class with attributes, methods and equality.
- **What does `Literal["r", "w"]` buy you?**
  > The checker rejects any other string, catching typos at type-check time; `get_args` lets you reuse the values at runtime.
- **What is NewType for?**
  > Distinguishing semantically different values of the same runtime type (UserId vs OrderId) with no runtime overhead.
- **Why do Protocols help testing?**
  > Code depends on a structural interface, so a simple fake class satisfies it without inheritance or monkeypatching.
