---
title: Sorting and key functions
description: sorted vs list.sort, key functions, multi-key and descending sorts, stability, and Timsort's guarantees.
minutes: 12
objectives:
  - Sort any iterable by arbitrary keys using key= and tuples
  - Exploit stability for multi-pass sorts
  - Explain why key= is preferred over cmp and what Timsort costs
---

## Explain it like I'm 10

Sorting puts things in order, smallest to biggest or A to Z. Python can sort almost anything, and you can say exactly what to sort by: length, score, name, or several at once.

Imagine lining your class up for a photo, by height or by birthday. Saying "sort by height" is the key function. Two children of equal height stay in the order they were already standing; that is a stable sort. So you can sort by name first, then by height, and same-height children end up in name order.

Tiny example: zoe 80, adam 95, mia 80, bo 70, sorted by score high to low then name, gives adam, mia, zoe, bo. Sorting file10, file2, file1 as text puts file10 before file2; a "natural" key that reads the digits as numbers fixes it.

Words to know:
- **sorted() / list.sort()**: a new sorted list / sort in place, returning None.
- **Key function**: turns each item into what gets compared.
- **Stable sort**: equal items keep their order.
- **Timsort**: Python's sorting method.
- **Tuple key**: sort by several things in priority order.
- **itemgetter / attrgetter**: ready-made keys that pick a field.
- **total_ordering**: fills in all comparisons from == and <.

## sorted() vs list.sort()

`sorted(iterable)` returns a new list from any iterable. `list.sort()` sorts in place, returns
`None`, and only exists on lists. Both are **stable** and use Timsort: O(n log n) worst case,
O(n) on already-sorted input.

```python run
data = [5, 2, 9, 1]
print(sorted(data), data)        # original untouched
data.sort(reverse=True)
print(data)
print(sorted("banana"))          # works on strings, sets, dict keys, generators
print(sorted({3: "c", 1: "a"}))  # dict -> sorted keys
```

## key= transforms each element once

The key function is called once per element (Schwartzian transform); the results are compared,
not the elements. This is why `key=` is faster than a comparison function.

```python run
words = ["banana", "Apple", "cherry", "date"]
print(sorted(words))                      # uppercase sorts first (ASCII)
print(sorted(words, key=str.lower))       # case-insensitive
print(sorted(words, key=len))             # stable: banana stays before cherry (both length 6)
print(sorted(words, key=lambda w: (len(w), w.lower())))
print(min(words, key=len), max(words, key=len))
```

## Multi-key and mixed-direction sorts

Use a tuple key. For descending numeric fields negate; for descending strings, sort twice using
stability (least significant key first).

```python run
people = [("ann", 30, "dev"), ("bob", 25, "ops"), ("cy", 30, "dev"), ("dee", 25, "dev")]
# age descending, then name ascending
print(sorted(people, key=lambda p: (-p[1], p[0])))
# role ascending, then name DESCENDING (string): two passes
tmp = sorted(people, key=lambda p: p[0], reverse=True)
print(sorted(tmp, key=lambda p: p[2]))
```

## itemgetter / attrgetter

```python run
from operator import itemgetter, attrgetter
rows = [{"name": "x", "score": 3}, {"name": "y", "score": 1}]
print(sorted(rows, key=itemgetter("score")))
print(sorted(rows, key=itemgetter("score", "name"), reverse=True))

class P:
    def __init__(self, n, a): self.n, self.a = n, a
    def __repr__(self): return f"P({self.n})"
print(sorted([P("b", 2), P("a", 1)], key=attrgetter("a")))
```

## Sorting with None and mixed types

Python 3 refuses to compare incomparable types. Handle `None` explicitly in the key.

```python run
try:
    sorted([3, "a"])
except TypeError as e:
    print("TypeError:", e)
vals = [3, None, 1, None, 2]
print(sorted(vals, key=lambda v: (v is None, v)))   # Nones last
```

## Custom objects: define ordering

Implement `__lt__` (and ideally the others via `functools.total_ordering`), or always pass a key.

```python run
from functools import total_ordering

@total_ordering
class Version:
    def __init__(self, s):
        self.parts = tuple(int(p) for p in s.split("."))
    def __eq__(self, other): return self.parts == other.parts
    def __lt__(self, other): return self.parts < other.parts
    def __repr__(self): return ".".join(map(str, self.parts))

print(sorted([Version("1.10.0"), Version("1.2.3"), Version("1.2.10")]))
print(Version("2.0") >= Version("1.9"))
```

## Exercise 1: leaderboard

Sort players by score descending, then by name ascending, and print `rank. name score`.

```python exercise id=leaderboard
players = [("zoe", 80), ("adam", 95), ("mia", 80), ("bo", 70)]
# TODO
```

```text expect id=leaderboard
1. adam 95
2. mia 80
3. zoe 80
4. bo 70
```

```python solution id=leaderboard
players = [("zoe", 80), ("adam", 95), ("mia", 80), ("bo", 70)]
for i, (name, score) in enumerate(sorted(players, key=lambda p: (-p[1], p[0])), 1):
    print(f"{i}. {name} {score}")
```

## Exercise 2: natural sort

Sort filenames so that `file2` comes before `file10`. Split each name into text and integer
chunks for the key (`re.split(r"(\d+)", s)`).

```python exercise id=natsort
import re

def natural_key(s):
    # TODO: return a list where digit runs are ints
    return s

files = ["file10.txt", "file2.txt", "file1.txt", "file20.txt"]
print(sorted(files))
print(sorted(files, key=natural_key))
```

```text expect id=natsort
['file1.txt', 'file10.txt', 'file2.txt', 'file20.txt']
['file1.txt', 'file2.txt', 'file10.txt', 'file20.txt']
```

```python solution id=natsort
import re

def natural_key(s):
    return [int(p) if p.isdigit() else p for p in re.split(r"(\d+)", s)]

files = ["file10.txt", "file2.txt", "file1.txt", "file20.txt"]
print(sorted(files))
print(sorted(files, key=natural_key))
```

## Interview check

- **What algorithm does Python use to sort, and what is its complexity?**
  > Timsort, a hybrid merge/insertion sort: O(n log n) worst case, O(n) for already-sorted or reverse-sorted runs, stable, O(n) extra memory.
- **Why `key=` instead of a comparison function?**
  > The key is computed once per element (n calls) rather than per comparison (n log n calls), and it is simpler to express. Legacy comparators can be adapted with `functools.cmp_to_key`.
- **How do you sort descending by one field and ascending by another?**
  > Tuple key with negation for numbers, or multiple stable passes from least to most significant key.
- **What does stability buy you?**
  > Equal elements keep their relative input order, making multi-pass sorts and "sort by secondary, then by primary" correct.
- **Why does `sorted([3, "a"])` fail in Python 3?**
  > Ordering comparisons between unrelated types raise `TypeError`; Python 2 had an arbitrary cross-type order which hid bugs.
