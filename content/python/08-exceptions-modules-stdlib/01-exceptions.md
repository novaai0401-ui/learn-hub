---
title: Exceptions done right
description: try/except/else/finally, the exception hierarchy, custom exceptions, chaining with from, and ExceptionGroup.
minutes: 14
objectives:
  - Order except clauses and use else/finally correctly
  - Define a custom exception hierarchy
  - Chain exceptions with raise ... from and read __cause__/__context__
---

## Explain it like I'm 10

An exception is Python saying "something went wrong and I cannot carry on normally". Your code can catch it, deal with it and keep going. You can also invent your own clearly named kinds of problem.

Think of a school fire-drill plan. "Try" is the normal lesson. "Except" is the plan for a specific alarm: fire alarm, go to the field. "Else" happens only if the lesson finished with no alarm. "Finally" happens either way, like switching off the lights.

Tiny example: turning "42" into a number works, so else prints "parsed 42". Turning "x" into a number fails, so except handles it. Both times finally runs. Dividing by zero can be reported as "div by zero" instead of crashing, and a new error can say "I was caused by that one".

Words to know:
- **raise**: signal a problem.
- **try / except**: run code and catch chosen problems.
- **else / finally**: runs if nothing failed / always runs.
- **Exception hierarchy**: the family tree of error types.
- **Custom exception**: your own named error class.
- **Chaining (raise ... from)**: links a new error to its cause.
- **ExceptionGroup / except***: several errors bundled together / caught by type.
- **EAFP**: try it and handle failure, instead of checking first.

## The full try statement

```python run
def parse(s):
    try:
        n = int(s)
    except ValueError as e:
        print("  except:", e)
        return None
    else:                    # only if no exception; keeps the try body minimal
        print("  else: parsed", n)
        return n
    finally:                 # always, even after return
        print("  finally")

for s in ["42", "x"]:
    print(s, "->", parse(s))
```

> `finally` runs even when `try` returns. A `return` inside `finally` overrides the pending
> return **and swallows any exception**, so never return from `finally`.

## The hierarchy and clause order

`BaseException` → `Exception` → (`ValueError`, `LookupError` → `KeyError`/`IndexError`,
`ArithmeticError` → `ZeroDivisionError`, `OSError` → `FileNotFoundError` ...). `KeyboardInterrupt`
and `SystemExit` derive from `BaseException` directly, so `except Exception` doesn't catch them.

The **first matching** clause wins: put specific exceptions before general ones.

```python run
def risky(k):
    return {"a": [1]}[k][5]

for k in ["a", "b"]:
    try:
        risky(k)
    except (KeyError, IndexError) as e:
        print(type(e).__name__, isinstance(e, LookupError))

print(KeyError.__mro__[:3])
print(issubclass(KeyboardInterrupt, Exception))
```

## Custom exceptions

Create a base for your library so callers can catch everything you raise in one clause.

```python run
class AppError(Exception):
    """Base for this app."""

class NotFound(AppError):
    def __init__(self, kind, key):
        super().__init__(f"{kind} {key!r} not found")
        self.kind, self.key = kind, key

try:
    raise NotFound("user", 42)
except AppError as e:
    print(type(e).__name__, "|", e, "|", e.key)
```

## Chaining: from, __cause__ and __context__

* `raise New() from err` sets `__cause__` ("The above exception was the direct cause...").
* Raising inside an `except` without `from` sets `__context__` implicitly ("During handling...").
* `raise New() from None` hides the original.

```python run
class ConfigError(Exception):
    pass

def load(cfg):
    try:
        return int(cfg["port"])
    except (KeyError, ValueError) as e:
        raise ConfigError("bad port") from e

try:
    load({"port": "abc"})
except ConfigError as e:
    print(e, "<-", type(e.__cause__).__name__, e.__cause__)

try:
    try:
        1 / 0
    except ZeroDivisionError:
        raise RuntimeError("cleanup failed")
except RuntimeError as e:
    print(type(e.__context__).__name__, e.__suppress_context__)
```

## ExceptionGroup and except* (3.11+)

Concurrent code (e.g. `asyncio.TaskGroup`) can fail in several ways at once.

```python run
try:
    raise ExceptionGroup("batch", [ValueError("v1"), TypeError("t1"), ValueError("v2")])
except* ValueError as eg:
    print("values:", [str(e) for e in eg.exceptions])
except* TypeError as eg:
    print("types:", [str(e) for e in eg.exceptions])
```

## EAFP vs LBYL

Python favors **EAFP** ("easier to ask forgiveness than permission"): try it and catch the
failure, instead of checking first (LBYL), which is also race-prone (file removed between
`exists()` and `open()`).

## Exercise 1: safe division report

Write `safe_div(a, b)` returning the quotient, `"div by zero"` for `ZeroDivisionError`, and
`"bad types"` for `TypeError`. Use `else` to round the result to 2 places.

```python exercise id=safediv
def safe_div(a, b):
    # TODO
    return None

print(safe_div(10, 3), safe_div(1, 0), safe_div("a", 2))
```

```text expect id=safediv
3.33 div by zero bad types
```

```python solution id=safediv
def safe_div(a, b):
    try:
        q = a / b
    except ZeroDivisionError:
        return "div by zero"
    except TypeError:
        return "bad types"
    else:
        return round(q, 2)

print(safe_div(10, 3), safe_div(1, 0), safe_div("a", 2))
```

## Exercise 2: wrap and chain

Define `ValidationError(field)` whose message is `invalid <field>`. `parse_age(d)` must raise it
`from` the underlying `KeyError`/`ValueError`. Print the message and the cause's type name.

```python exercise id=chain
# TODO: ValidationError, parse_age

for d in [{"age": "7"}, {"age": "x"}, {}]:
    try:
        print(parse_age(d))
    except ValidationError as e:
        print(e, type(e.__cause__).__name__)
```

```text expect id=chain
7
invalid age ValueError
invalid age KeyError
```

```python solution id=chain
class ValidationError(Exception):
    def __init__(self, field):
        super().__init__(f"invalid {field}")
        self.field = field

def parse_age(d):
    try:
        return int(d["age"])
    except (KeyError, ValueError) as e:
        raise ValidationError("age") from e

for d in [{"age": "7"}, {"age": "x"}, {}]:
    try:
        print(parse_age(d))
    except ValidationError as e:
        print(e, type(e.__cause__).__name__)
```

## Interview check

- **What's the point of `else` in try?**
  > It runs only if no exception occurred, so you keep the `try` body minimal and don't accidentally catch exceptions raised by follow-up code.
- **Why is bare `except:` bad?**
  > It catches `BaseException`, including `KeyboardInterrupt` and `SystemExit`, and hides bugs. Catch specific exceptions, or at most `Exception`, and log/re-raise.
- **`raise X from e` vs plain `raise X` inside except?**
  > `from e` sets `__cause__` marking explicit causation; plain raise sets `__context__` implicitly. `from None` suppresses the context in tracebacks.
- **What happens if `finally` contains `return`?**
  > It overrides any return value and silently discards an in-flight exception.
- **Why create an exception base class for a library?**
  > Callers can catch all library errors with one clause while still distinguishing specific subclasses.
