---
title: Decorators
description: Functions that wrap functions, functools.wraps, decorators with arguments, stacking, and class-based decorators.
minutes: 15
objectives:
  - Explain the @ syntax as plain function application
  - Write a decorator that preserves metadata with functools.wraps
  - Build parameterised decorators and understand stacking order
---

## @ is just syntax sugar

```python
@deco
def f(): ...
# is exactly
def f(): ...
f = deco(f)
```

A decorator is any callable that takes a function and returns something (usually a new function).

```python run
def shout(func):
    def wrapper(*args, **kwargs):
        result = func(*args, **kwargs)
        return result.upper() + "!"
    return wrapper

@shout
def greet(name):
    return f"hello {name}"

print(greet("ada"))
print(greet.__name__)       # 'wrapper' — metadata lost
```

## functools.wraps preserves identity

Without `wraps`, the decorated function's `__name__`, `__doc__`, `__module__` and signature are
those of the wrapper. That breaks logging, pickling, and introspection-based tools.

```python run
import functools

def shout(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        return func(*args, **kwargs).upper() + "!"
    return wrapper

@shout
def greet(name):
    """Say hello."""
    return f"hello {name}"

print(greet("ada"), greet.__name__, greet.__doc__)
print(greet.__wrapped__("ada"))     # wraps also exposes the original
```

## A practical decorator: call counting and timing shape

```python run
import functools

def count_calls(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        wrapper.calls += 1
        return func(*args, **kwargs)
    wrapper.calls = 0
    return wrapper

@count_calls
def square(n):
    return n * n

for i in range(4):
    square(i)
print(square.calls)
```

## Decorators with arguments: a factory

`@retry(3)` means `retry(3)` runs first and must **return a decorator**. Three nested levels.

```python run
import functools

def repeat(times):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            results = []
            for _ in range(times):
                results.append(func(*args, **kwargs))
            return results
        return wrapper
    return decorator

@repeat(3)
def ping():
    return "pong"

print(ping())
```

## Stacking order

Decorators apply bottom-up (closest to the `def` first), so the top one is the outermost wrapper
and runs first at call time.

```python run
def tag(name):
    def deco(func):
        def wrapper():
            return f"<{name}>{func()}</{name}>"
        return wrapper
    return deco

@tag("b")
@tag("i")
def text():
    return "hi"

print(text())      # <b><i>hi</i></b>
```

## Class-based decorators and decorating methods

Any object with `__call__` can decorate. Classes also work as decorator *targets*: a decorator
can register or modify a class.

```python run
import functools

class Memo:
    def __init__(self, func):
        self.func = func
        self.cache = {}
        functools.update_wrapper(self, func)
    def __call__(self, *args):
        if args not in self.cache:
            self.cache[args] = self.func(*args)
        return self.cache[args]

@Memo
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print(fib(30), len(fib.cache))

REGISTRY = {}
def register(cls):
    REGISTRY[cls.__name__] = cls
    return cls

@register
class Handler: pass
print(sorted(REGISTRY))
```

## Exercise 1: a logging decorator

Write `logged` so that calling a decorated function prints `-> name(args)` before and
`<- name returned value` after, and preserves `__name__`.

```python exercise id=logged
import functools

def logged(func):
    # TODO
    return func

@logged
def add(a, b):
    return a + b

print(add(2, 3))
print(add.__name__)
```

```text expect id=logged
-> add((2, 3))
<- add returned 5
5
add
```

```python solution id=logged
import functools

def logged(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        print(f"-> {func.__name__}({args})")
        result = func(*args, **kwargs)
        print(f"<- {func.__name__} returned {result}")
        return result
    return wrapper

@logged
def add(a, b):
    return a + b

print(add(2, 3))
print(add.__name__)
```

## Exercise 2: validate with a parameterised decorator

Write `ensure_positive(*param_names)`: the decorated function raises `ValueError("<name> must be
positive")` if any named keyword argument is `<= 0`. Assume callers pass those parameters by
keyword.

```python exercise id=ensure
import functools

def ensure_positive(*param_names):
    # TODO
    def decorator(func):
        return func
    return decorator

@ensure_positive("width", "height")
def area(width, height):
    return width * height

print(area(width=2, height=3))
try:
    area(width=2, height=-1)
except ValueError as e:
    print(e)
```

```text expect id=ensure
6
height must be positive
```

```python solution id=ensure
import functools

def ensure_positive(*param_names):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for name in param_names:
                if name in kwargs and kwargs[name] <= 0:
                    raise ValueError(f"{name} must be positive")
            return func(*args, **kwargs)
        return wrapper
    return decorator

@ensure_positive("width", "height")
def area(width, height):
    return width * height

print(area(width=2, height=3))
try:
    area(width=2, height=-1)
except ValueError as e:
    print(e)
```

## Interview check

- **What is a decorator?**
  > A callable that takes a function (or class) and returns a replacement, applied with `@`. `@d def f` is `f = d(f)`. It separates cross-cutting concerns (logging, caching, auth) from business logic.
- **Why use `functools.wraps`?**
  > It copies `__name__`, `__doc__`, `__module__`, `__qualname__`, `__dict__` and sets `__wrapped__` so the decorated function still looks like the original to debuggers, docs tools and tests.
- **How does `@decorator(arg)` differ from `@decorator`?**
  > `decorator(arg)` is called first and must return the actual decorator; so you need a factory with one extra nesting level.
- **In what order do stacked decorators run?**
  > Applied bottom-up at definition time; at call time the top-most wrapper executes first and the original function last.
- **How would you cache a function's results?**
  > `functools.lru_cache` / `functools.cache`; arguments must be hashable. For a class you can also implement `__call__` holding a dict cache.
