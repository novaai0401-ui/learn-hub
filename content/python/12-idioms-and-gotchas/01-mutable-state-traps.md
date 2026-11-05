---
title: Mutable state traps
description: Shared defaults in disguise, [[]] * n, tuple += list, mutating while iterating, and shared class attributes.
minutes: 12
objectives:
  - Recognize every disguise of the shared-mutable-object bug
  - Predict the bizarre tuple += behavior
  - Iterate safely while removing or adding items
---

## Explain it like I'm 10

Many confusing bugs share one cause: a single changeable object reachable from several places. Change it through one name and every other place sees the change, often unexpectedly. This lesson collects that bug's disguises.

Think of a class sharing one whiteboard instead of each child having a notebook: one child writes, and everyone's "notes" change. A default list in a function, a row copied three times, and a list stored on a class rather than on each object are all secretly one shared whiteboard.

Tiny example: a 3 by 3 grid made by repeating one row, then writing 1 in the first square, puts 1 at the start of every row. Two Teams sharing a class-level members list: add ann to one and the other has her too. Removing every 2 from 1, 2, 2, 3, 2, 4 while looping over it skips some. And += on a list inside a tuple raises an error yet still extends the list.

Words to know:
- **Mutable**: can be changed in place.
- **Shared reference**: several places pointing at one object.
- **Mutable default**: a default like [] made once and reused.
- **Sentinel**: a unique "nothing was given" value.
- **Class attribute**: stored on the class, shared by all instances.
- **Mutating while iterating**: changing a collection mid-loop.
- **Slice assignment (lst[:] = ...)**: replaces contents, keeps the same list.

Module 3 introduced mutable default arguments. Interviewers love variants of the same root
cause: **one mutable object reachable from several places**. This lesson is a gauntlet of them.

## Defaults, revisited: the None sentinel and its own trap

```python run
def add_tag(tag, tags=None):
    if tags is None:           # not `tags = tags or []`
        tags = []
    tags.append(tag)
    return tags

shared = []
print(add_tag("a"), add_tag("b"))
print(add_tag("c", shared), shared)       # caller's list is used, as intended

def add_tag_bad(tag, tags=None):
    tags = tags or []          # an EMPTY caller list is falsy, so it gets replaced!
    tags.append(tag)
    return tags
mine = []
add_tag_bad("x", mine)
print("caller list after `or` version:", mine)
```

When `None` is a legitimate value, use a private sentinel: `_MISSING = object()`.

## `[[]] * n` copies the reference

```python run
grid = [[0] * 3] * 3           # three references to ONE row
grid[0][0] = 1
print(grid)
grid = [[0] * 3 for _ in range(3)]
grid[0][0] = 1
print(grid)
d = dict.fromkeys(["a", "b"], [])   # same trap: one shared list value
d["a"].append(1)
print(d)
```

## The tuple += puzzle

```python run
t = (1, [2, 3])
try:
    t[1] += [4]
except TypeError as e:
    print("TypeError:", e)
print(t)        # ...but the list was extended anyway!
```

`t[1] += [4]` is `tmp = t[1]; tmp = tmp.__iadd__([4]); t[1] = tmp`. The in-place extend
succeeds, then the item assignment on the tuple fails. Use `t[1].extend([4])` instead.

## Mutating while iterating

```python run
nums = [1, 2, 2, 3, 2, 4]
for n in nums:                 # skips elements: indices shift under the iterator
    if n == 2:
        nums.remove(n)
print("buggy:", nums)

nums = [1, 2, 2, 3, 2, 4]
nums = [n for n in nums if n != 2]     # build a new list
print("fixed:", nums)

d = {"a": 1, "b": 2, "c": 3}
try:
    for k in d:
        if d[k] % 2:
            del d[k]
except RuntimeError as e:
    print("RuntimeError:", e)
d = {"a": 1, "b": 2, "c": 3}
for k in list(d):              # iterate over a snapshot of the keys
    if d[k] % 2:
        del d[k]
print(d)
```

## Shared class attributes

```python run
class Team:
    members = []               # class attribute: shared by every Team!
    def add(self, m):
        self.members.append(m)

a, b = Team(), Team()
a.add("ann")
print(b.members, a.members is b.members)
```

## Exercise 1: fix the inventory

`Inventory` leaks items between instances and `restock` uses a mutable default. Fix both so
the output matches.

```python exercise id=inventory
class Inventory:
    items = {}
    def restock(self, name, qty, log=[]):
        self.items[name] = self.items.get(name, 0) + qty
        log.append(name)
        return log

a, b = Inventory(), Inventory()
print(a.restock("pen", 3))
print(b.restock("ink", 1))
print(a.items, b.items)
```

```text expect id=inventory
['pen']
['ink']
{'pen': 3} {'ink': 1}
```

```python solution id=inventory
class Inventory:
    def __init__(self):
        self.items = {}
    def restock(self, name, qty, log=None):
        if log is None:
            log = []
        self.items[name] = self.items.get(name, 0) + qty
        log.append(name)
        return log

a, b = Inventory(), Inventory()
print(a.restock("pen", 3))
print(b.restock("ink", 1))
print(a.items, b.items)
```

## Exercise 2: remove while iterating

Remove every negative number from `nums` **in place** (the same list object must be modified,
because `alias` refers to it). Don't use `remove` inside a `for` over the list.

```python exercise id=inplace
nums = [3, -1, -2, 4, -5, 6]
alias = nums
# TODO
print(nums, alias is nums)
```

```text expect id=inplace
[3, 4, 6] True
```

```python solution id=inplace
nums = [3, -1, -2, 4, -5, 6]
alias = nums
nums[:] = [n for n in nums if n >= 0]   # slice assignment mutates in place
print(nums, alias is nums)
```

## Interview check

- **Why is `tags = tags or []` a subtle bug?**
  > A caller-provided empty list is falsy and gets replaced with a new list, so the caller's object is never mutated. Test `is None` explicitly.
- **What does `t = (1, [2]); t[1] += [3]` do?**
  > Raises `TypeError` because tuples don't support item assignment, but the list was already extended in place, so `t` is `(1, [2, 3])`.
- **Why does removing from a list while iterating skip items?**
  > The iterator advances by index; removing shifts later items left, so the next element is skipped. Build a new list or iterate over a copy.
- **How do you replace a list's contents in place?**
  > Slice assignment: `lst[:] = new_items`. Every alias sees the change.
