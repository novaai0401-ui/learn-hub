---
title: Sets and frozensets
description: O(1) membership, set algebra, deduplication, and why printing a set needs sorting.
minutes: 10
objectives:
  - Use set operations (union, intersection, difference, symmetric difference)
  - Deduplicate while preserving order
  - Explain why sets are unordered and use frozenset as a dict key
---

## Explain it like I'm 10

A set is a bag where each thing appears once. It answers "is this in here?" very quickly, removes repeats, and compares groups: what they share, and what only one has.

Imagine two friends' sticker collections as sets. You can instantly see the stickers they both have, the ones only Alice has, and the combined collection. A second copy of a sticker changes nothing, because sets never hold doubles.

Tiny example: 3, 1, 2, 3, 1 becomes just 1, 2, 3. Alice knows bob, cy, dee and eve; Bob knows cy, eve and fay. Shared: cy and eve. Only Alice's: bob and dee. Sets have no fixed order, so sort before printing, and remember that empty curly brackets make an empty dict, not a set.

Words to know:
- **Set**: an unordered collection of unique items.
- **Membership test (in)**: is this item present?
- **Union (|)**: everything in either.
- **Intersection (&)**: only what is in both.
- **Difference (-)**: in the first but not the second.
- **Symmetric difference (^)**: in exactly one.
- **Deduplicate**: remove repeats.
- **frozenset**: an unchangeable set that can be a dict key.

## A set is a dict without values

Sets are hash tables of unique hashable elements: O(1) average `add`, `remove`, `in`. They are
**unordered**: iteration order depends on hashes and insertion history, so always `sorted()`
before printing or comparing output.

```python run
s = {3, 1, 2, 3, 1}
print(sorted(s), len(s))
s.add(10); s.discard(99)       # discard ignores missing; remove raises
s.remove(1)
try:
    s.remove(1)
except KeyError as e:
    print("KeyError:", e)
print(sorted(s), 2 in s)
print(set(), type({}).__name__)   # {} is an empty DICT, not a set
```

## Set algebra

```python run
a = {1, 2, 3, 4}
b = {3, 4, 5}
print(sorted(a | b))      # union
print(sorted(a & b))      # intersection
print(sorted(a - b))      # difference
print(sorted(a ^ b))      # symmetric difference
print({1, 2} <= a, a >= b, {1, 2}.isdisjoint({3}))
print(sorted(a.union([9, 10])))     # methods accept any iterable
```

## Fast membership

The reason to reach for a set in an algorithm: turning `x in big_list` (O(n)) into O(1).

```python run
allowed = {"GET", "POST"}
for method in ["GET", "PUT"]:
    print(method, method in allowed)

def has_duplicates(items):
    return len(set(items)) != len(items)
print(has_duplicates([1, 2, 3]), has_duplicates([1, 2, 2]))
```

## Deduplicate while keeping order

`list(set(x))` loses order. Use a dict (ordered since 3.7) or a seen-set loop.

```python run
items = ["b", "a", "b", "c", "a"]
print(list(dict.fromkeys(items)))

seen = set()
unique = []
for x in items:
    if x not in seen:
        seen.add(x)
        unique.append(x)
print(unique)
```

## frozenset: immutable, hashable set

```python run
fs = frozenset([1, 2])
try:
    fs.add(3)
except AttributeError as e:
    print("AttributeError:", e)
graph_edges = {frozenset({"a", "b"}): 5}     # undirected edge as a key
print(graph_edges[frozenset({"b", "a"})])
nested = {frozenset({1}), frozenset({2})}     # set of sets
print(len(nested))
```

## Exercise 1: common friends

Given two friend lists, print the sorted common friends, then the sorted friends unique to
`alice`.

```python exercise id=friends
alice = ["bob", "cy", "dee", "eve"]
bob = ["cy", "eve", "fay"]
# TODO
```

```text expect id=friends
['cy', 'eve']
['bob', 'dee']
```

```python solution id=friends
alice = ["bob", "cy", "dee", "eve"]
bob = ["cy", "eve", "fay"]
a, b = set(alice), set(bob)
print(sorted(a & b))
print(sorted(a - b))
```

## Exercise 2: first repeated element

Return the first element that appears a second time while scanning left to right, or `None`.
Must be O(n).

```python exercise id=firstrepeat
def first_repeat(items):
    # TODO
    return None

print(first_repeat([2, 5, 1, 2, 3, 5]))
print(first_repeat([1, 2, 3]))
print(first_repeat("abcb"))
```

```text expect id=firstrepeat
2
None
b
```

```python solution id=firstrepeat
def first_repeat(items):
    seen = set()
    for x in items:
        if x in seen:
            return x
        seen.add(x)
    return None

print(first_repeat([2, 5, 1, 2, 3, 5]))
print(first_repeat([1, 2, 3]))
print(first_repeat("abcb"))
```

## Interview check

- **Why is `x in a_set` O(1) but `x in a_list` O(n)?**
  > A set hashes `x` and jumps to its bucket; a list must compare against each element until it finds a match.
- **Why can't you put a list in a set?**
  > Set elements must be hashable; lists are mutable and define `__hash__ = None`. Use a tuple or frozenset.
- **Is `{}` an empty set?**
  > No, it is an empty dict. Use `set()`.
- **How do you remove duplicates from a list while keeping order?**
  > `list(dict.fromkeys(items))`, relying on dict insertion order; or a seen-set loop.
- **What does `a ^ b` do for sets?**
  > Symmetric difference: elements in exactly one of the two sets.
