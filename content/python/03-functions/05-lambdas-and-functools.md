---
title: Lambdas, higher-order functions and functools
description: Anonymous functions, partial, reduce, lru_cache, singledispatch and cmp_to_key.
minutes: 12
objectives:
  - Know what a lambda can and cannot do
  - Use functools.partial, reduce and lru_cache idiomatically
  - Dispatch on type with singledispatch
---

## Explain it like I'm 10

A lambda is a tiny one-line function with no name, handy for a quick rule like "sort by the second item". The functools toolbox adds helpers: pre-filling inputs, folding a list into one answer, remembering past answers, and picking a version by the type you pass.

Think of a kitchen. A lambda is a sticky note with one instruction. Partial is a blender already set to "smoothie", so you only add fruit. Reduce is rolling a snowball over the snow bit by bit. A cache is a notebook of sums you have already done.

Tiny example: power with exp pre-filled as 2 becomes square, so square(5) is 25. Reducing 1, 2, 3, 4 with add goes 3, 6, 10. With a cache, the 80th Fibonacci number takes a blink.

Words to know:
- **lambda**: a nameless one-expression function.
- **Higher-order function**: takes or returns functions.
- **partial**: a new function with some arguments filled in.
- **reduce**: combines a list into one value step by step.
- **operator module**: named functions for symbols like +.
- **lru_cache / cache**: stores results of past calls.
- **singledispatch**: picks a version by the first argument's type.
- **cmp_to_key**: turns a compare function into a sort key.

## lambda: a single-expression function

A lambda is an anonymous function whose body is one expression; it has no statements, no
annotations, and `__name__ == "<lambda>"`. Use it for short keys and callbacks; name anything
longer with `def`.

```python run
square = lambda x: x * x          # PEP 8 says: use def for named functions
print(square(4), square.__name__)
pairs = [("b", 2), ("a", 3), ("c", 1)]
print(sorted(pairs, key=lambda p: p[1]))
print(list(map(lambda s: s.upper(), "abc")))
```

## functools.partial: freeze some arguments

```python run
from functools import partial

def power(base, exp):
    return base ** exp

square = partial(power, exp=2)
cube = partial(power, exp=3)
print(square(5), cube(2))
print(square.func.__name__, square.keywords)

int_from_hex = partial(int, base=16)
print(int_from_hex("ff"))
```

`partial` beats a lambda when you want introspection (`.func`, `.args`) and when you need
to bind the current loop value (no late binding).

## reduce: fold a sequence

```python run
from functools import reduce
import operator

print(reduce(operator.add, [1, 2, 3, 4]))          # ((1+2)+3)+4
print(reduce(operator.mul, range(1, 6)))           # 5!
print(reduce(lambda acc, x: acc + [x * 2], [1, 2, 3], []))
print(reduce(operator.add, [], 0))                 # initializer avoids TypeError on empty
```

Prefer `sum`, `max`, `any`, `"".join` where they exist; `reduce` is for everything else.

## operator module: named functions for operators

```python run
import operator
from operator import itemgetter, attrgetter

rows = [{"n": "x", "v": 3}, {"n": "y", "v": 1}]
print(sorted(rows, key=itemgetter("v")))
get_nv = itemgetter("n", "v")
print(get_nv(rows[0]))
print(operator.getitem([10, 20], 1), operator.neg(5))
```

## lru_cache / cache: memoisation in one line

```python run
from functools import lru_cache

@lru_cache(maxsize=None)
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print(fib(80))
print(fib.cache_info().hits, fib.cache_info().misses)
fib.cache_clear()
print(fib.cache_info().currsize)
```

Arguments must be hashable (no lists/dicts). The cache lives for the life of the process, so be
careful decorating methods: it holds references to `self`.

## singledispatch: overloading by first-argument type

```python run
from functools import singledispatch

@singledispatch
def describe(x):
    return f"object {x!r}"

@describe.register
def _(x: int):
    return f"int {x}"

@describe.register(list)
def _(x):
    return f"list of {len(x)}"

print(describe(3), describe([1, 2]), describe("s"))
```

## cmp_to_key: legacy comparators

```python run
from functools import cmp_to_key

def by_len_then_alpha(a, b):
    if len(a) != len(b):
        return len(a) - len(b)
    return (a > b) - (a < b)

print(sorted(["ccc", "a", "bb", "aa"], key=cmp_to_key(by_len_then_alpha)))
```

## Exercise 1: compose functions

Write `compose(*funcs)` returning a function that applies `funcs` right-to-left, like maths:
`compose(f, g)(x) == f(g(x))`. Use `reduce`.

```python exercise id=compose
from functools import reduce

def compose(*funcs):
    # TODO
    return lambda x: x

inc = lambda x: x + 1
dbl = lambda x: x * 2
print(compose(inc, dbl)(5))     # inc(dbl(5))
print(compose(dbl, inc)(5))     # dbl(inc(5))
print(compose()(7))
```

```text expect id=compose
11
12
7
```

```python solution id=compose
from functools import reduce

def compose(*funcs):
    return lambda x: reduce(lambda acc, f: f(acc), reversed(funcs), x)

inc = lambda x: x + 1
dbl = lambda x: x * 2
print(compose(inc, dbl)(5))
print(compose(dbl, inc)(5))
print(compose()(7))
```

## Exercise 2: memoised grid paths

Count lattice paths from the top-left to the bottom-right of an `r x c` grid moving only right or
down. Use `lru_cache` so `paths(16, 16)` is instant, then print the cache hit count.

```python exercise id=paths
from functools import lru_cache

@lru_cache(maxsize=None)
def paths(r, c):
    # TODO: 1 if r == 1 or c == 1 else paths(r-1, c) + paths(r, c-1)
    return 0

print(paths(3, 3))
print(paths(16, 16))
print(paths.cache_info().misses)
```

```text expect id=paths
6
155117520
255
```

```python solution id=paths
from functools import lru_cache

@lru_cache(maxsize=None)
def paths(r, c):
    if r == 1 or c == 1:
        return 1
    return paths(r - 1, c) + paths(r, c - 1)

print(paths(3, 3))
print(paths(16, 16))
print(paths.cache_info().misses)
```

## Interview check

- **Limitations of lambda?**
  > A single expression, no statements (no assignment, loops, `try`), no docstring, and tracebacks show `<lambda>`. Use `def` for anything non-trivial.
- **`partial` vs lambda?**
  > Both bind arguments. `partial` is introspectable (`.func`, `.args`, `.keywords`), picklable, and evaluates the bound values immediately, avoiding late-binding surprises in loops.
- **What are the requirements for `lru_cache` arguments?**
  > They must be hashable; the cache key is built from positional and keyword arguments. Unhashable arguments raise `TypeError`.
- **Risk of `lru_cache` on instance methods?**
  > The cache is per function, not per instance, and keys include `self`, so instances are kept alive (memory leak) and the cache is shared across instances.
- **What is `singledispatch`?**
  > A generic-function decorator that selects an implementation based on the type of the first argument, registered via `.register`; a cleaner alternative to `isinstance` chains.
