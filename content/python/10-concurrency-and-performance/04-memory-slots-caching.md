---
title: Memory, __slots__, caching and laziness
description: Reference counting and gc, __slots__, generators vs lists, lru_cache/cache and cached_property.
minutes: 13
objectives:
  - Explain reference counting, cycles and the gc module
  - Reduce per-instance memory with __slots__
  - Cache results with functools and know the pitfalls
---

## Explain it like I'm 10

This lesson is about using memory wisely. Python frees things automatically once nothing uses them. You can save memory with fixed attribute slots or by producing items one at a time, and save time by remembering answers already worked out.

Think of a class whiteboard. Python keeps a tally of how many people still need each note, and wipes it when the tally hits zero. Two notes that only point at each other never reach zero, so a cleaner comes round now and then for those pairs. Slots are a form with exactly three boxes instead of a blank page. A cache is a sticky note of past answers.

Tiny example: squaring 0, 1 and 2 nine times over does the real work only 3 times. A list of 100,000 numbers is big; a generator of them is tiny. A Pixel with slots for x, y and color refuses a new "alpha".

Words to know:
- **Reference count**: how many things point at an object.
- **Garbage collector (gc)**: frees objects that only point at each other.
- **Reference cycle**: objects pointing at each other in a loop.
- **Weak reference**: a pointer that does not keep its object alive.
- **__slots__**: fixed attributes that save memory.
- **__dict__**: normal flexible attribute storage.
- **lru_cache / cache**: remember call results.
- **cached_property**: computed once per object.
- **Memory leak**: memory that keeps growing.

## Reference counting and the cycle collector

CPython frees an object the moment its reference count hits zero. Reference **cycles** (a ↔ b)
never reach zero, so a generational garbage collector (`gc`) periodically finds and frees them.

```python run
import sys, gc, weakref

class Node:
    def __init__(self, name):
        self.name, self.other = name, None
    def __del__(self):
        print("freed", self.name)

x = Node("x")
print(sys.getrefcount(x) - 1)     # minus the temporary argument reference
del x                             # refcount 0: freed immediately

a, b = Node("a"), Node("b")
a.other, b.other = b, a           # cycle
del a, b
print("after del: cycle still alive")
print("collected", gc.collect() >= 2)

class Cache:
    pass
obj = Cache()
r = weakref.ref(obj)              # doesn't keep obj alive
print(r() is obj); del obj; print(r())
```

## __slots__

Normal instances store attributes in a per-instance `__dict__`. `__slots__` replaces it with
fixed slots: less memory, slightly faster access, and no arbitrary new attributes.

```python run
import sys

class P:
    def __init__(self, x, y): self.x, self.y = x, y

class S:
    __slots__ = ("x", "y")
    def __init__(self, x, y): self.x, self.y = x, y

p, s = P(1, 2), S(1, 2)
print(hasattr(p, "__dict__"), hasattr(s, "__dict__"))
print(sys.getsizeof(p) + sys.getsizeof(p.__dict__) > sys.getsizeof(s))
try:
    s.z = 3
except AttributeError as e:
    print("AttributeError:", e)
```

Use slots for classes with millions of instances. Caveats: subclasses need their own
`__slots__` to keep the benefit; no `__weakref__` unless listed; `@dataclass(slots=True)` does it
for you.

## Generators vs lists for memory

```python run
import sys
nums_list = [i for i in range(100_000)]
nums_gen = (i for i in range(100_000))
print(sys.getsizeof(nums_list) > 100_000, sys.getsizeof(nums_gen) < 1_000)
print(sum(nums_gen) == sum(nums_list))
```

A generator holds only its frame; a list holds all elements. `range` is also lazy and O(1) memory.

## Caching

```python run
from functools import lru_cache, cache, cached_property

calls = 0
@lru_cache(maxsize=128)
def slow_square(n):
    global calls
    calls += 1
    return n * n

print([slow_square(i % 3) for i in range(9)], "calls:", calls)
print(slow_square.cache_info())

@cache                            # unbounded lru_cache(maxsize=None)
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)
print(fib(80))

class Report:
    def __init__(self, rows): self.rows = rows
    @cached_property              # computed once, then stored in the instance __dict__
    def total(self):
        print("computing total")
        return sum(self.rows)

r = Report([1, 2, 3])
print(r.total, r.total)
```

Pitfalls: arguments must be hashable; `lru_cache` on a method holds `self` alive (memory leak);
caching functions with side effects or time-dependent results gives stale data.

## Exercise 1: count unique paths with a cache

Count lattice paths from (0, 0) to (r, c) moving only right or down, using `@cache`. Print the
result for (2, 2), (3, 3) and (16, 16).

```python exercise id=paths
from functools import cache

def paths(r, c):
    # TODO
    return 0

print(paths(2, 2), paths(3, 3), paths(16, 16))
```

```text expect id=paths
6 20 601080390
```

```python solution id=paths
from functools import cache

@cache
def paths(r, c):
    if r == 0 or c == 0:
        return 1
    return paths(r - 1, c) + paths(r, c - 1)

print(paths(2, 2), paths(3, 3), paths(16, 16))
```

## Exercise 2: slots class

Write `Pixel` with `__slots__ = ("x", "y", "color")`, a `__repr__`, and show that adding an
attribute `alpha` raises `AttributeError`.

```python exercise id=pixel
class Pixel:
    # TODO
    pass

p = Pixel(1, 2, "red")
print(p)
try:
    p.alpha = 0.5
    print("added")
except AttributeError:
    print("no alpha")
print(hasattr(p, "__dict__"))
```

```text expect id=pixel
Pixel(1, 2, 'red')
no alpha
False
```

```python solution id=pixel
class Pixel:
    __slots__ = ("x", "y", "color")
    def __init__(self, x, y, color):
        self.x, self.y, self.color = x, y, color
    def __repr__(self):
        return f"Pixel({self.x}, {self.y}, {self.color!r})"

p = Pixel(1, 2, "red")
print(p)
try:
    p.alpha = 0.5
    print("added")
except AttributeError:
    print("no alpha")
print(hasattr(p, "__dict__"))
```

## Interview check

- **How does CPython manage memory?**
  > Reference counting frees objects immediately at zero; a generational cycle collector reclaims reference cycles. Small objects come from the pymalloc allocator.
- **What does `__slots__` do and when do you use it?**
  > Replaces the per-instance `__dict__` with fixed attribute slots, cutting memory and blocking new attributes. Use for many small objects.
- **What's the risk of `@lru_cache` on an instance method?**
  > The cache keys include `self`, keeping instances alive for the cache's lifetime. Prefer `cached_property` or a per-instance cache.
- **What's a weak reference good for?**
  > Caches and observer registries that shouldn't keep objects alive (`weakref.WeakValueDictionary`).
- **Generator vs list memory?**
  > A list materializes all n items (O(n)); a generator keeps only its suspended frame (O(1)) but is single-pass.
