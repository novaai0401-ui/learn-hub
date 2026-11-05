---
title: if / elif / else and structural pattern matching
description: Conditional statements, the conditional expression, and Python 3.10+ match/case.
minutes: 10
objectives:
  - Write if/elif/else chains and the ternary expression
  - Use match/case with literals, sequences, mappings and guards
  - Know when match is clearer than an if chain
---

## Explain it like I'm 10

Programs often choose: if it rains, take an umbrella; otherwise, sunglasses. Python has "if" for yes-or-no choices and "match" for looking at the shape of a value and picking an action.

An "if" chain is a teacher checking homework one question at a time: "maths? no. art? yes, it goes here", stopping at the first yes. "match" is a mail sorter who looks at the whole envelope ("small with a stamp goes here, parcel with two labels goes there") and can read the address off while sorting.

Tiny example: score 85. Ninety or more? No. Eighty or more? Yes, grade B, and later checks are skipped. With match, the command "go north" fits the pattern "go, then a direction", and Python hands you "north".

Words to know:
- **if / elif / else**: try conditions in order; run the first true one.
- **Indentation**: leading spaces that show which lines belong together.
- **Conditional expression**: a one-line choice, "a if test else b".
- **match / case**: compare a value against patterns.
- **Pattern**: a description of what a value looks like.
- **Capture**: a plain name in a pattern that grabs that part.
- **Guard**: an extra "if" on a case.
- **Wildcard (_)**: matches anything; the last resort.

## if / elif / else

Blocks are defined by indentation (4 spaces by PEP 8). `elif` chains stop at the first true branch.

```python run
def grade(score):
    if score >= 90:
        return "A"
    elif score >= 80:
        return "B"
    elif score >= 70:
        return "C"
    else:
        return "F"

for s in [95, 85, 72, 10]:
    print(s, grade(s))
```

## The conditional expression

`a if cond else b` is Python's ternary. Use it for simple value selection, not for side effects.

```python run
n = 7
parity = "odd" if n % 2 else "even"
print(parity)
items = []
print(f"{len(items)} item{'' if len(items) == 1 else 's'}")
```

## match / case (3.10+)

`match` performs **structural pattern matching**: it destructures the subject and binds names.
It is not a C `switch`; patterns can match shape, type and contents.

```python run
def describe(cmd):
    match cmd:
        case ["go", direction]:
            return f"moving {direction}"
        case ["pick", *items] if items:
            return f"picking {len(items)} item(s)"
        case {"action": "say", "text": text}:
            return f"says {text!r}"
        case int(n) | float(n) if n < 0:
            return "negative number"
        case int() | float():
            return "number"
        case None:
            return "nothing"
        case _:
            return "unknown"

for c in [["go", "north"], ["pick", "key", "lamp"], ["pick"],
          {"action": "say", "text": "hi"}, -3, 4.5, None, "???"]:
    print(describe(c))
```

Key rules:

* A bare name in a pattern (`direction`) is a **capture**, always matching. Dotted names
  (`Color.RED`) and literals are compared with `==`.
* `case _` is the wildcard. Without it an unmatched subject silently does nothing.
* Class patterns `Point(x=0, y=y)` match by `isinstance` and attribute lookup.
* Sequence patterns match lists and tuples, but **not** strings or bytes.

```python run
from dataclasses import dataclass

@dataclass
class Point:
    x: int
    y: int

def where(p):
    match p:
        case Point(x=0, y=0):
            return "origin"
        case Point(x=0):
            return "on y-axis"
        case Point(y=0):
            return "on x-axis"
        case Point():
            return "elsewhere"

print(where(Point(0, 0)), where(Point(0, 5)), where(Point(3, 0)), where(Point(1, 1)))
```

## Exercise 1: FizzBuzz with a chain

Print 1..15, replacing multiples of 3 with `Fizz`, 5 with `Buzz`, both with `FizzBuzz`. Order
your conditions carefully.

```python exercise id=fizzbuzz
for i in range(1, 16):
    # TODO
    print(i)
```

```text expect id=fizzbuzz
1
2
Fizz
4
Buzz
Fizz
7
8
Fizz
Buzz
11
Fizz
13
14
FizzBuzz
```

```python solution id=fizzbuzz
for i in range(1, 16):
    if i % 15 == 0:
        print("FizzBuzz")
    elif i % 3 == 0:
        print("Fizz")
    elif i % 5 == 0:
        print("Buzz")
    else:
        print(i)
```

## Exercise 2: HTTP event matcher

Use `match` to classify events: a tuple `("GET", path)` → `read <path>`, `("POST", path, body)`
→ `create <path> with <n> fields` where n is `len(body)`, anything else → `unsupported`.

```python exercise id=httpmatch
def handle(event):
    match event:
        # TODO: add cases
        case _:
            return "unsupported"

print(handle(("GET", "/users")))
print(handle(("POST", "/users", {"name": "a", "age": 1})))
print(handle(("DELETE", "/users/1")))
```

```text expect id=httpmatch
read /users
create /users with 2 fields
unsupported
```

```python solution id=httpmatch
def handle(event):
    match event:
        case ("GET", path):
            return f"read {path}"
        case ("POST", path, body):
            return f"create {path} with {len(body)} fields"
        case _:
            return "unsupported"

print(handle(("GET", "/users")))
print(handle(("POST", "/users", {"name": "a", "age": 1})))
print(handle(("DELETE", "/users/1")))
```

## Interview check

- **Is `match` just a switch statement?**
  > No. It is structural pattern matching: it destructures sequences, mappings and objects, binds variables, and supports guards and or-patterns. A literal-only `match` is roughly a switch, but that is the least interesting use.
- **What happens with `case x:` where `x` is a variable holding a value you want to compare against?**
  > It captures: `x` is rebound to the subject and the case always matches. To compare against a constant use a dotted name (`Const.X`) or a guard (`case v if v == x`).
- **Does Python have a ternary operator?**
  > Yes: `a if cond else b`. Note the order: value first, then condition.
- **Why avoid deep elif chains on type checks?**
  > They scale poorly and violate open/closed. Prefer polymorphism, a dispatch dict, or `match` with class patterns.
