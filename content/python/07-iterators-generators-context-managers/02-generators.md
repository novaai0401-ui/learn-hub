---
title: Generators and lazy pipelines
description: yield, generator expressions, yield from, send(), and building memory-efficient pipelines.
minutes: 13
objectives:
  - Write generator functions and generator expressions
  - Chain generators into lazy pipelines
  - Use yield from and understand send()
---

## Explain it like I'm 10

A generator is a function that hands out values one at a time instead of all at once. Each time you ask, it runs until it says "here is one" (yield), then pauses, remembering exactly where it was. This saves memory and even allows endless streams.

Think of a bedtime storyteller who tells one chapter, then puts a bookmark in and stops until tomorrow. They never write the whole book first. A pipeline of generators is an assembly line where each worker takes one item from the worker before, does a job, and passes it on.

Tiny example: a generator counting to 2 prints "start" only when first asked, gives 0, then 1, then prints "end". An endless natural-number generator can feed an even filter and a squarer; take the first 5 and get 4, 16, 36, 64, 100. Nothing more is ever worked out.

Words to know:
- **Generator function**: a function using yield.
- **yield**: hands out a value and pauses.
- **Generator expression**: a lazy loop in round brackets.
- **Lazy pipeline**: chained steps, one item at a time.
- **islice**: takes a slice of any iterator, even an endless one.
- **yield from**: passes along another generator's values.
- **send()**: hands a value back into a paused generator.
- **Coroutine**: a pausable function, the idea behind async.

## yield turns a function into a generator

Calling a generator function runs **nothing**; it returns a generator object. Each `next()` runs
until the next `yield`, then pauses with all locals intact.

```python run
def count_up(n):
    print("start")
    for i in range(n):
        yield i
    print("end")

g = count_up(2)
print("created")
print(next(g))
print(next(g))
print(next(g, "exhausted"))
```

## Lazy pipelines

Each stage pulls one item at a time from the previous one, so memory stays O(1) regardless of
input size. Infinite streams become possible.

```python run
def naturals():
    n = 1
    while True:
        yield n
        n += 1

evens = (n for n in naturals() if n % 2 == 0)       # generator expression
squares = (n * n for n in evens)
from itertools import islice
print(list(islice(squares, 5)))

lines = ["INFO ok", "ERROR db down", "INFO ok", "ERROR timeout"]
errors = (l.split(" ", 1)[1] for l in lines if l.startswith("ERROR"))
print(list(errors))
print(sum(x * x for x in range(1000)))     # no brackets needed as sole argument
```

## yield from

Delegates to a sub-iterator (and forwards `send`/`throw`, and captures its `return` value).

```python run
def flatten(items):
    for x in items:
        if isinstance(x, list):
            yield from flatten(x)
        else:
            yield x

print(list(flatten([1, [2, [3, 4]], 5, [[6]]])))

def inner():
    yield 1
    return "inner-result"
def outer():
    r = yield from inner()
    yield r
print(list(outer()))
```

## send(): two-way generators

`gen.send(v)` resumes the generator and makes the paused `yield` expression evaluate to `v`.
Prime it with `next()` first. This is the ancestor of `async`/`await` coroutines.

```python run
def running_avg():
    total = count = 0
    avg = None
    while True:
        x = yield avg
        total += x
        count += 1
        avg = total / count

ra = running_avg()
next(ra)                    # advance to first yield
print(ra.send(10), ra.send(20), ra.send(60))
```

## Exercise 1: fibonacci generator

Write an infinite `fib()` generator and print the first 10 values using `islice`.

```python exercise id=fib
from itertools import islice

def fib():
    # TODO
    yield 0

print(list(islice(fib(), 10)))
```

```text expect id=fib
[0, 1, 1, 2, 3, 5, 8, 13, 21, 34]
```

```python solution id=fib
from itertools import islice

def fib():
    a, b = 0, 1
    while True:
        yield a
        a, b = b, a + b

print(list(islice(fib(), 10)))
```

## Exercise 2: chunked

Write `chunked(iterable, size)` that yields lists of up to `size` items and works on any
iterable, including infinite ones (don't call `len`).

```python exercise id=chunked
def chunked(iterable, size):
    # TODO
    yield []

print(list(chunked(range(7), 3)))
print(list(chunked("abcd", 2)))
print(list(chunked([], 3)))
```

```text expect id=chunked
[[0, 1, 2], [3, 4, 5], [6]]
[['a', 'b'], ['c', 'd']]
[]
```

```python solution id=chunked
from itertools import islice

def chunked(iterable, size):
    it = iter(iterable)
    while chunk := list(islice(it, size)):
        yield chunk

print(list(chunked(range(7), 3)))
print(list(chunked("abcd", 2)))
print(list(chunked([], 3)))
```

## Exercise 3: lazy infinite primes

Write an infinite generator `primes()` that yields primes by trial division against the primes
found so far (stop at sqrt). Take the first 10 with `islice`, and the first prime above 100 with `next`.

```python exercise id=primes
from itertools import islice

def primes():
    # TODO: yield 2, 3, 5, ... forever
    yield from ()

print(list(islice(primes(), 10)))
print(next(p for p in primes() if p > 100))
```

```text expect id=primes
[2, 3, 5, 7, 11, 13, 17, 19, 23, 29]
101
```

```python solution id=primes
from itertools import count, islice

def primes():
    found = []
    for n in count(2):
        if all(n % p for p in found if p * p <= n):
            found.append(n)
            yield n

print(list(islice(primes(), 10)))
print(next(p for p in primes() if p > 100))
```

## Exercise 4: lazy log pipeline with top-N

Build a pipeline of generators: `parse` splits each line into `(level, path)`, `errors` keeps
only `ERROR` lines, then count paths and print the top 2 with `heapq.nlargest` (ties broken by path).

```python exercise id=logtopn
import heapq
from collections import Counter

LOG = """INFO /home
ERROR /api/users
ERROR /api/orders
INFO /api/users
ERROR /api/users
ERROR /login
ERROR /api/orders
ERROR /api/users""".splitlines()

def parse(lines):
    # TODO: yield (level, path)
    yield from ()

def errors(records):
    # TODO: yield path for ERROR records
    yield from ()

counts = Counter(errors(parse(LOG)))
print(heapq.nlargest(2, counts.items(), key=lambda kv: (kv[1], kv[0])))
```

```text expect id=logtopn
[('/api/users', 3), ('/api/orders', 2)]
```

```python solution id=logtopn
import heapq
from collections import Counter

LOG = """INFO /home
ERROR /api/users
ERROR /api/orders
INFO /api/users
ERROR /api/users
ERROR /login
ERROR /api/orders
ERROR /api/users""".splitlines()

def parse(lines):
    for line in lines:
        level, path = line.split(maxsplit=1)
        yield level, path

def errors(records):
    return (path for level, path in records if level == "ERROR")

counts = Counter(errors(parse(LOG)))
print(heapq.nlargest(2, counts.items(), key=lambda kv: (kv[1], kv[0])))
```

## Interview check

- **Generator vs list comprehension?**
  > A list comprehension builds all items in memory now; a generator expression produces them lazily, one at a time, and can be consumed only once.
- **What happens when you call a generator function?**
  > Nothing in its body runs; you get a generator object. Code runs on each `next()` until the next `yield`.
- **What does `yield from` add over a for loop?**
  > It forwards `send()` and `throw()` to the subgenerator and evaluates to the subgenerator's `return` value.
- **When would a generator be the wrong choice?**
  > When you need random access, `len`, multiple passes, or the data is small enough that a list is simpler and faster.
