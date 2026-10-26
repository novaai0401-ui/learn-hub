---
title: The iteration protocol
description: Iterables vs iterators, __iter__/__next__, StopIteration, and why iterators are single-pass.
minutes: 10
objectives:
  - Explain what a for loop does under the hood
  - Write a class-based iterator
  - Avoid the exhausted-iterator bug
---

## What `for` really does

```python
it = iter(iterable)          # calls iterable.__iter__()
while True:
    try:
        x = next(it)         # calls it.__next__()
    except StopIteration:
        break
    ...body...
```

* An **iterable** has `__iter__` returning an iterator (list, dict, str, file, range).
* An **iterator** has `__next__` and an `__iter__` that returns **itself**. It is single-pass.

```python run
nums = [10, 20, 30]
it = iter(nums)
print(next(it), next(it))
print(list(it))           # the rest
print(list(it))           # exhausted: []
print(next(it, "done"))   # default instead of StopIteration
print(iter(it) is it, iter(nums) is nums)
```

## The exhausted-iterator bug

`map`, `filter`, `zip`, generators and file objects are iterators. Consuming one twice silently
gives nothing the second time.

```python run
squares = map(lambda x: x * x, range(4))
print(sum(squares))
print(sum(squares))       # 0, already consumed
print(3 in iter([1, 2, 3, 4]), 9 in map(int, "123"))   # `in` consumes too
```

## A class-based iterator

Separate the **iterable** (re-iterable) from the **iterator** (holds position):

```python run
class Countdown:
    def __init__(self, start):
        self.start = start
    def __iter__(self):
        return CountdownIterator(self.start)   # fresh iterator each time

class CountdownIterator:
    def __init__(self, n):
        self.n = n
    def __iter__(self):
        return self
    def __next__(self):
        if self.n <= 0:
            raise StopIteration
        self.n -= 1
        return self.n + 1

c = Countdown(3)
print(list(c), list(c))     # re-iterable
```

## Exercise 1: a Take iterator

Write an iterator class `Take(iterable, n)` that yields at most `n` items from any iterable,
then stops.

```python exercise id=take
class Take:
    def __init__(self, iterable, n):
        pass  # TODO
    def __iter__(self):
        return self
    def __next__(self):
        raise StopIteration  # TODO

print(list(Take("abcdef", 3)))
print(list(Take([1, 2], 5)))
print(list(Take(iter(range(100)), 0)))
```

```text expect id=take
['a', 'b', 'c']
[1, 2]
[]
```

```python solution id=take
class Take:
    def __init__(self, iterable, n):
        self.it = iter(iterable)
        self.left = n
    def __iter__(self):
        return self
    def __next__(self):
        if self.left <= 0:
            raise StopIteration
        self.left -= 1
        return next(self.it)   # propagates StopIteration when the source ends

print(list(Take("abcdef", 3)))
print(list(Take([1, 2], 5)))
print(list(Take(iter(range(100)), 0)))
```

## Exercise 2: pairs with a single iterator

Use one iterator and `zip(it, it)` to group a flat list into pairs.

```python exercise id=pairs
flat = [1, 2, 3, 4, 5, 6]
# TODO: print list of pairs
```

```text expect id=pairs
[(1, 2), (3, 4), (5, 6)]
```

```python solution id=pairs
flat = [1, 2, 3, 4, 5, 6]
it = iter(flat)
print(list(zip(it, it)))
```

## Interview check

- **Iterable vs iterator?**
  > An iterable produces an iterator via `__iter__`; an iterator yields values via `__next__` and returns itself from `__iter__`. Lists are iterables, not iterators.
- **Why does iterating a generator twice give nothing the second time?**
  > Generators are iterators: single-pass, with state that is exhausted after the first loop.
- **How does a for loop know when to stop?**
  > `__next__` raises `StopIteration`, which the loop catches.
- **How does `zip(it, it)` chunk a sequence?**
  > Both arguments are the same iterator, so each tuple pulls two consecutive items.
