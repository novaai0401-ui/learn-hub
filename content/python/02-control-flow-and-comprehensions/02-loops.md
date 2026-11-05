---
title: for, while, break, continue and the loop else
description: Iterating over anything, range/enumerate/zip, and the rarely understood for/else clause.
minutes: 12
objectives:
  - Iterate with for over any iterable, with enumerate and zip
  - Use while with break/continue safely
  - Explain exactly when a loop's else clause runs
---

## Explain it like I'm 10

A loop repeats work without you rewriting it. A "for" loop handles each item in a collection; a "while" loop keeps going until a condition stops being true.

Think of handing out party bags. "For" is walking down the line giving each child a bag. "While" is "keep blowing up balloons until there are 10". "break" means stop now; "continue" means skip this child. A loop can also have an "else" that runs only if you reached the end without shouting stop.

Tiny example: search 3, 1, -2, 5 for a negative. At -2 you say "found it" and break. Searching 3, 1, 2 reaches the end with no break, so the else says "no negatives".

Words to know:
- **Iterable**: anything you can go through item by item.
- **Iterator**: the helper that hands out the next item.
- **range**: a counting sequence like 0 to 4, made on demand.
- **enumerate**: gives each item with its position.
- **zip**: walks several lists side by side.
- **while**: repeat while a condition is true.
- **break / continue**: stop the loop / skip to the next round.
- **Loop else**: runs only if no break happened.

## for iterates over iterables, not indices

A `for` loop asks the object for an iterator and pulls items until `StopIteration`. You rarely
need indices; when you do, use `enumerate`.

```python run
langs = ["python", "go", "rust"]
for lang in langs:
    print(lang.title())

for i, lang in enumerate(langs, start=1):
    print(i, lang)

for a, b in zip([1, 2, 3], ["x", "y", "z"]):
    print(a, b)

print(list(range(5)), list(range(2, 10, 3)), list(range(5, 0, -1)))
```

`zip` stops at the shortest input; pass `strict=True` (3.10+) to make length mismatches raise.

```python run
print(list(zip([1, 2, 3], "ab")))
try:
    list(zip([1, 2, 3], "ab", strict=True))
except ValueError as e:
    print("ValueError:", e)
```

## Dict iteration

```python run
stock = {"apple": 3, "pear": 0, "fig": 7}
for k in stock:              # keys
    print(k, end=" ")
print()
for k, v in stock.items():
    print(f"{k}={v}", end=" ")
print()
print(sorted(stock, key=stock.get, reverse=True))
```

> **Pitfall:** never add or remove dict keys while iterating over the dict; it raises
> `RuntimeError: dictionary changed size during iteration`. Iterate over `list(d)` instead.

## while, break, continue

```python run
n = 27
steps = 0
while n != 1:
    n = n // 2 if n % 2 == 0 else 3 * n + 1
    steps += 1
print("collatz steps:", steps)

for i in range(10):
    if i % 2:
        continue      # skip odds
    if i > 6:
        break         # stop entirely
    print(i, end=" ")
print()
```

## The loop `else` clause

`else` on a loop runs when the loop **finishes without hitting `break`**. Think of it as
"no break". It replaces the `found = False` flag pattern.

```python run
def first_negative(nums):
    for n in nums:
        if n < 0:
            print("found", n)
            break
    else:
        print("no negatives")

first_negative([3, 1, -2, 5])
first_negative([3, 1, 2])

# classic: primality test
def is_prime(n):
    if n < 2:
        return False
    for d in range(2, int(n ** 0.5) + 1):
        if n % d == 0:
            break
    else:
        return True
    return False

print([n for n in range(20) if is_prime(n)])
```

## Modifying a list while iterating

Removing items from a list you are iterating skips elements. Build a new list or iterate a copy.

```python run
nums = [1, 2, 3, 4, 5, 6]
for n in nums[:]:        # iterate over a copy
    if n % 2 == 0:
        nums.remove(n)
print(nums)

nums = [1, 2, 3, 4, 5, 6]
nums = [n for n in nums if n % 2]   # idiomatic
print(nums)
```

## Exercise 1: find with for/else

Return the index of the first word longer than `n` characters, or `-1` if none. Use `for`/`else`
rather than a flag variable.

```python exercise id=forelse
def first_longer(words, n):
    # TODO
    return -1

print(first_longer(["a", "bb", "cccc", "dd"], 2))
print(first_longer(["a", "bb"], 5))
```

```text expect id=forelse
2
-1
```

```python solution id=forelse
def first_longer(words, n):
    for i, w in enumerate(words):
        if len(w) > n:
            break
    else:
        return -1
    return i

print(first_longer(["a", "bb", "cccc", "dd"], 2))
print(first_longer(["a", "bb"], 5))
```

## Exercise 2: parallel iteration

Given names and scores, print `name: score` for each pair in order, then the name with the
highest score. Use `zip` and `max` with a key.

```python exercise id=zipmax
names = ["ann", "bob", "cy"]
scores = [82, 95, 78]
# TODO
```

```text expect id=zipmax
ann: 82
bob: 95
cy: 78
best: bob
```

```python solution id=zipmax
names = ["ann", "bob", "cy"]
scores = [82, 95, 78]
for name, score in zip(names, scores):
    print(f"{name}: {score}")
best = max(zip(names, scores), key=lambda p: p[1])
print("best:", best[0])
```

## Interview check

- **When does the `else` of a `for` loop run?**
  > When the loop exhausts its iterable without executing `break`. It also runs if the loop body never executes (empty iterable). A `return` inside the loop skips it.
- **How does `for` work under the hood?**
  > It calls `iter(obj)` to get an iterator, then repeatedly calls `next()` until `StopIteration` is raised. Any object with `__iter__` (or `__getitem__` with int indices) is iterable.
- **What does `zip` do with unequal lengths?**
  > It stops at the shortest. `zip(..., strict=True)` raises `ValueError` on mismatch; `itertools.zip_longest` pads with a fill value.
- **Why is removing from a list while iterating over it a bug?**
  > The iterator tracks an index; removing shifts later elements left, so the next element is skipped. Iterate a copy or build a new list.
- **Is `range` a list?**
  > No. It is a lazy immutable sequence that computes items on demand; `len`, indexing and `in` are O(1).
