---
title: __getattr__, __getattribute__ and monkey patching
description: Attribute access hooks, the recursion trap in __getattribute__, lazy proxies, monkey patching and its risks, and reading bytecode with dis.
minutes: 15
objectives:
  - Distinguish __getattr__ from __getattribute__ and avoid infinite recursion
  - Build a lazy proxy with __getattr__
  - Explain monkey patching, when it is acceptable, and inspect code with dis
---

## Explain it like I'm 10

This lesson covers stepping in when someone looks up an attribute, and swapping parts of code while a program runs (monkey patching): handy in tests, risky if you forget to put things back.

Think of a library desk. One librarian checks every single request (__getattribute__). Another only helps when a book is not on the shelf (__getattr__). Monkey patching is secretly swapping a book on the shelf: everyone gets the swap until you swap it back.

Tiny example: a lazy proxy delays creating an expensive connection until someone first uses it, then prints "creating target". Replacing Client.fetch with a version returning "patched" changes every client everywhere until restored.

Where the picture stops working: if the every-request librarian asks the desk about itself, it loops forever, so it must use the plain built-in lookup instead.

Words to know:
- **__getattribute__**: runs on every attribute lookup.
- **__getattr__**: runs only when normal lookup fails.
- **Recursion**: a function calling itself, here by accident.
- **Proxy**: a stand-in passing requests to a real object.
- **Lazy**: does work only when first needed.
- **Monkey patching**: replacing attributes at run time.
- **mock.patch**: patches in tests and restores automatically.
- **Bytecode / dis**: Python's low-level instructions / a viewer for them.

## Two hooks, very different

* `__getattribute__(self, name)` runs on **every** attribute access.
* `__getattr__(self, name)` runs only when normal lookup **fails** (after data descriptors,
  instance dict and class attributes).

Inside `__getattribute__`, `self.anything` calls `__getattribute__` again: infinite recursion.
Always delegate with `object.__getattribute__(self, name)` or `super().__getattribute__(name)`.

```python run
class Loud:
    def __init__(self):
        self.x = 1
    def __getattribute__(self, name):
        if not name.startswith("__"):
            print("get", name)
        return object.__getattribute__(self, name)   # NOT self.__dict__[name]
    def __getattr__(self, name):
        return f"default for {name}"

o = Loud()
print(o.x)
print(o.missing)
```

## A lazy proxy

```python run
class LazyProxy:
    def __init__(self, factory):
        object.__setattr__(self, "_factory", factory)
        object.__setattr__(self, "_obj", None)
    def __getattr__(self, name):              # only for attributes the proxy lacks
        if self._obj is None:
            print("creating target")
            object.__setattr__(self, "_obj", self._factory())
        return getattr(self._obj, name)

conn = LazyProxy(lambda: {"host": "db", "port": 5432})
print("proxy ready")
print(conn.get("host"), conn.get("port"))
```

Module-level `__getattr__` (PEP 562) applies the same idea to modules: lazy imports and
deprecation warnings for removed names.

## Monkey patching

**Monkey patching** is replacing attributes of a module, class or object at runtime.

```python run
import json

class Client:
    def fetch(self):
        return "real network call"

original = Client.fetch
Client.fetch = lambda self: "patched"       # every instance, everywhere
print(Client().fetch())
Client.fetch = original                      # always restore
print(Client().fetch())

orig_dumps = json.dumps
json.dumps = lambda obj, **kw: "<redacted>"
print(json.dumps({"a": 1}))
json.dumps = orig_dumps
print(json.dumps({"a": 1}))
```

Risks: global and invisible to readers, breaks when the patched code changes, order-dependent,
and leaks between tests if not restored. Acceptable uses: tests (`unittest.mock.patch` restores
for you, and you patch **where the name is looked up**), gevent-style compatibility shims, and
hot fixes for third-party bugs with a pinned version and a comment. Note `from json import dumps`
copies the reference, so patching `json.dumps` later does not affect it.

## Peeking at bytecode with dis

CPython compiles source to bytecode run by a stack-based VM. `dis` shows it. Opcode names change
between versions, so read for shape, not exact names.

```python run
import dis

def f(obj):
    return obj.x + 1

ops = {ins.opname for ins in dis.get_instructions(f)}
print("LOAD_ATTR" in ops, "LOAD_FAST" in ops)
```

`obj.x` compiles to one `LOAD_ATTR`, which calls `type(obj).__getattribute__`, which implements
the lookup order from the descriptors lesson.

## Exercise 1: attribute-counting proxy

`Counting` wraps an object. Using `__getattr__`, forward attribute access to the wrapped object
and count accesses per name in `self.counts`.

```python exercise id=counting
class Counting:
    def __init__(self, target):
        self.target = target
        self.counts = {}
    # TODO: __getattr__

c = Counting([3, 1, 2])
c.append(5)
c.append(4)
print(c.count(1), c.index(2))
print(sorted(c.counts.items()), c.target)
```

```text expect id=counting
1 2
[('append', 2), ('count', 1), ('index', 1)] [3, 1, 2, 5, 4]
```

```python solution id=counting
class Counting:
    def __init__(self, target):
        self.target = target
        self.counts = {}
    def __getattr__(self, name):
        self.counts[name] = self.counts.get(name, 0) + 1
        return getattr(self.target, name)

c = Counting([3, 1, 2])
c.append(5)
c.append(4)
print(c.count(1), c.index(2))
print(sorted(c.counts.items()), c.target)
```

## Exercise 2: a safe patch helper

Write a context manager `patched(obj, name, value)` that replaces an attribute and always restores
it, even when the block raises.

```python exercise id=patched
from contextlib import contextmanager

class Clock:
    def now(self):
        return "real time"

# TODO: patched

with patched(Clock, "now", lambda self: "frozen"):
    print(Clock().now())
try:
    with patched(Clock, "now", lambda self: "frozen"):
        raise RuntimeError("boom")
except RuntimeError:
    pass
print(Clock().now())
```

```text expect id=patched
frozen
real time
```

```python solution id=patched
from contextlib import contextmanager

class Clock:
    def now(self):
        return "real time"

@contextmanager
def patched(obj, name, value):
    old = getattr(obj, name)
    setattr(obj, name, value)
    try:
        yield
    finally:
        setattr(obj, name, old)

with patched(Clock, "now", lambda self: "frozen"):
    print(Clock().now())
try:
    with patched(Clock, "now", lambda self: "frozen"):
        raise RuntimeError("boom")
except RuntimeError:
    pass
print(Clock().now())
```

## Interview check

- **`__getattr__` vs `__getattribute__`?**
  > `__getattribute__` intercepts every lookup; `__getattr__` is the fallback only when normal lookup raises `AttributeError`. Prefer `__getattr__` for proxies and defaults.
- **How do you avoid recursion in `__getattribute__`?**
  > Never access `self.x` inside it; call `object.__getattribute__(self, name)` or `super().__getattribute__(name)`. Same for `__setattr__` with `object.__setattr__`.
- **What is monkey patching and its risks?**
  > Rebinding attributes of modules/classes at runtime. Risks: global side effects, hidden coupling to internals, fragile on upgrades, test leakage. Use scoped patching (`mock.patch`) and restore.
- **Why might patching `module.func` not affect your code?**
  > Code that did `from module import func` holds its own reference. Patch the name where it is looked up (`mymodule.func`).
- **What is CPython bytecode and how do you inspect it?**
  > Source is compiled to bytecode (cached in `__pycache__/*.pyc`) and run by an evaluation loop; `dis.dis(fn)` shows it. Useful for showing `x += 1` is several instructions, so not atomic.
