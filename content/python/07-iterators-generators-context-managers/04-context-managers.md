---
title: Context managers and the with statement
description: __enter__/__exit__, exception suppression, contextlib.contextmanager, ExitStack and suppress.
minutes: 12
objectives:
  - Explain what with guarantees
  - Write class-based and generator-based context managers
  - Use contextlib helpers (suppress, ExitStack, redirect_stdout)
---

## What `with` guarantees

`with cm as x:` calls `cm.__enter__()` (its return value binds to `x`), runs the block, and
then **always** calls `cm.__exit__(exc_type, exc, tb)`, even if the block raises or returns.
If `__exit__` returns a truthy value, the exception is suppressed.

```python run
class Timer:
    def __init__(self, name):
        self.name = name
    def __enter__(self):
        print(f"enter {self.name}")
        return self
    def __exit__(self, exc_type, exc, tb):
        print(f"exit {self.name}, error={exc_type.__name__ if exc_type else None}")
        return exc_type is KeyError          # swallow KeyError only

with Timer("a") as t:
    print("inside", t.name)

with Timer("b"):
    {}["missing"]
print("KeyError was suppressed")

try:
    with Timer("c"):
        1 / 0
except ZeroDivisionError:
    print("ZeroDivisionError propagated")
```

## @contextmanager: generator-based

Code before `yield` is `__enter__`, the yielded value is bound by `as`, code after is
`__exit__`. Wrap the `yield` in `try/finally` or cleanup is skipped on error.

```python run
from contextlib import contextmanager

@contextmanager
def tag(name):
    print(f"<{name}>")
    try:
        yield name.upper()
    finally:
        print(f"</{name}>")

with tag("div") as t:
    with tag("p"):
        print("hello", t)

try:
    with tag("x"):
        raise ValueError("boom")
except ValueError as e:
    print("caught", e)
```

## contextlib helpers

```python run
from contextlib import suppress, ExitStack, redirect_stdout, nullcontext
import io

with suppress(FileNotFoundError, KeyError):
    {}["x"]
print("suppressed")

buf = io.StringIO()
with redirect_stdout(buf):
    print("captured!")
print("buffer:", buf.getvalue().strip())

class Res:
    def __init__(self, n): self.n = n
    def __enter__(self): print("open", self.n); return self
    def __exit__(self, *a): print("close", self.n)

with ExitStack() as stack:                       # dynamic number of resources
    rs = [stack.enter_context(Res(i)) for i in range(3)]
    print("using", [r.n for r in rs])            # closes in reverse order

with nullcontext("value") as v:                  # placeholder when no cm is needed
    print(v)
```

Multiple managers in one statement exit in reverse order: `with open(a) as f, open(b) as g:`.

## Exercise 1: a transaction manager

Write `transaction(log)` with `@contextmanager` that appends `"begin"`, then `"commit"` on
success or `"rollback"` on any exception (re-raising it).

```python exercise id=txn
from contextlib import contextmanager

@contextmanager
def transaction(log):
    # TODO
    yield

log = []
with transaction(log):
    log.append("work")
try:
    with transaction(log):
        raise RuntimeError("fail")
except RuntimeError:
    log.append("handled")
print(log)
```

```text expect id=txn
['begin', 'work', 'commit', 'begin', 'rollback', 'handled']
```

```python solution id=txn
from contextlib import contextmanager

@contextmanager
def transaction(log):
    log.append("begin")
    try:
        yield
    except Exception:
        log.append("rollback")
        raise
    else:
        log.append("commit")

log = []
with transaction(log):
    log.append("work")
try:
    with transaction(log):
        raise RuntimeError("fail")
except RuntimeError:
    log.append("handled")
print(log)
```

## Exercise 2: class-based temporary attribute

Write a class `patched(obj, attr, value)` that sets the attribute on enter and restores the
original on exit, even when the block raises.

```python exercise id=patched
class patched:
    def __init__(self, obj, attr, value):
        self.obj, self.attr, self.value = obj, attr, value
    # TODO: __enter__ / __exit__

class Cfg:
    debug = False

with patched(Cfg, "debug", True):
    print(Cfg.debug)
try:
    with patched(Cfg, "debug", True):
        raise ValueError
except ValueError:
    pass
print(Cfg.debug)
```

```text expect id=patched
True
False
```

```python solution id=patched
class patched:
    def __init__(self, obj, attr, value):
        self.obj, self.attr, self.value = obj, attr, value
    def __enter__(self):
        self.old = getattr(self.obj, self.attr)
        setattr(self.obj, self.attr, self.value)
        return self.obj
    def __exit__(self, exc_type, exc, tb):
        setattr(self.obj, self.attr, self.old)
        return False

class Cfg:
    debug = False

with patched(Cfg, "debug", True):
    print(Cfg.debug)
try:
    with patched(Cfg, "debug", True):
        raise ValueError
except ValueError:
    pass
print(Cfg.debug)
```

## Interview check

- **What arguments does `__exit__` receive and what does its return value mean?**
  > Exception type, value and traceback (all `None` on success). A truthy return suppresses the exception.
- **Why `try/finally` around `yield` in `@contextmanager`?**
  > If the block raises, the exception is thrown into the generator at the `yield`; without `finally` the cleanup code never runs.
- **When would you use ExitStack?**
  > When the number of resources is dynamic (e.g. open N files) or cleanup must be registered conditionally.
- **Give real-world context managers.**
  > `open`, `threading.Lock`, DB transactions, `decimal.localcontext`, `unittest.mock.patch`, `tempfile.TemporaryDirectory`.
