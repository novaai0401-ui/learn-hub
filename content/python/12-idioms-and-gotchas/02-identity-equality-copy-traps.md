---
title: Identity, equality and copying traps
description: Small-int caching and interning, is with literals, True == 1 as dict keys, NaN, float equality, and deepcopy with cycles and custom hooks.
minutes: 12
objectives:
  - Explain why `is` sometimes "works" for ints and strings and why not to rely on it
  - Predict hash collisions between equal values of different types
  - Use copy/deepcopy correctly, including __copy__/__deepcopy__
---

## Explain it like I'm 10

Python can ask "are these equal?" or "are these the very same object?". The second sometimes seems to work for numbers and text, but only by luck. This lesson also covers values that collide as dict keys, the odd "not a number" value, and how copying really works.

Think of two library copies of one book: equal words, different physical books. The library happens to keep a single shared copy of very popular small books, so "same book?" sometimes says yes, but that is a library habit, not a rule.

Tiny example: two separately made 256s are one object; two 257s may not be. 1, 1.0 and True are equal with the same fingerprint, so {1: "int", True: "bool", 1.0: "float"} has one entry. "Not a number" is not equal even to itself. A deep copy protects a game board from later changes and keeps two shared player references pointing at one copied player.

Words to know:
- **Identity (is) / equality (==)**: same object / same value.
- **Small-int cache**: -5 to 256 are shared ready-made.
- **Interning**: one shared copy of some strings.
- **Hash**: a key's fingerprint.
- **NaN**: a float never equal to anything, even itself.
- **Shallow / deep copy**: outer container / everything inside.
- **Memo**: deepcopy's record of what it already copied.
- **__deepcopy__**: a class's custom deep-copy hook.

## `is` on ints and strings is an implementation detail

CPython caches ints in `[-5, 256]` and interns some strings, so `is` can appear to work. It
depends on how values were created, so it is never a correct equality test.

```python run
a = 256
b = int("256")
c = 257
d = int("257")
print(a is b, c is d, c == d)          # cached vs not cached
s1 = "hello"
s2 = "".join(["hel", "lo"])
print(s1 == s2, s1 is s2, s1 is __import__("sys").intern(s2))
print(None is None, [] is [])          # use `is` only for singletons: None, True/False, sentinels
```

## Equal values collide as dict keys

`True == 1 == 1.0` and they hash equal, so they are the **same key**.

```python run
d = {1: "int", True: "bool", 1.0: "float"}
print(d)                     # first key kept, last value wins
print({0, False, 0.0, -0.0}, len({1, True}))
print(hash(1) == hash(1.0) == hash(True))
```

## Floats and NaN

```python run
import math
print(0.1 + 0.2 == 0.3, math.isclose(0.1 + 0.2, 0.3))
nan = float("nan")
print(nan == nan, nan is nan, math.isnan(nan))
lst = [nan]
print(nan in lst)            # True: containers check identity before ==
print([float("nan")] == [float("nan")])   # False: different objects, unequal
```

## copy vs deepcopy, beyond the basics

Module 1 showed shallow copies sharing nested objects. Two more facts: `deepcopy` keeps a
**memo** so shared references and cycles are preserved, and classes can customize copying.

```python run
import copy

shared = [1]
data = {"a": shared, "b": shared}
dc = copy.deepcopy(data)
print(dc["a"] is dc["b"], dc["a"] is shared)    # sharing preserved, but new objects

node = {"name": "n"}
node["self"] = node                              # cycle
cn = copy.deepcopy(node)
print(cn["self"] is cn)

class Conn:
    def __init__(self, dsn):
        self.dsn, self.cache = dsn, {}
    def __deepcopy__(self, memo):                # don't duplicate connections; fresh cache
        new = Conn(self.dsn)
        memo[id(self)] = new
        return new

c = Conn("db://x"); c.cache["k"] = 1
c2 = copy.deepcopy(c)
print(c2.dsn, c2.cache, c2 is c)
print(copy.copy((1, 2)) is not None, copy.deepcopy((1, 2)) == (1, 2))   # immutables may be returned as-is
```

## Exercise 1: predict the dict

Print the final dict and the length of the set. Then rewrite `prices` so the three keys stay
distinct by using strings.

```python exercise id=keys
prices = {1: "one", 1.0: "one-float", True: "yes"}
s = {1, 1.0, True, "1"}
print(prices, len(s))
# TODO: distinct = ...
print(distinct)
```

```text expect id=keys
{1: 'yes'} 2
{'1': 'one', '1.0': 'one-float', 'True': 'yes'}
```

```python solution id=keys
prices = {1: "one", 1.0: "one-float", True: "yes"}
s = {1, 1.0, True, "1"}
print(prices, len(s))
distinct = {"1": "one", "1.0": "one-float", "True": "yes"}
print(distinct)
```

## Exercise 2: snapshot a game state

`state` has a nested board and a list of players. Create `snap = ...` so that later mutations of
`state` (shown below) don't affect it, while `snap["p1"] is snap["players"][0]` stays `True`
(shared references preserved).

```python exercise id=snapshot
import copy
p1 = {"name": "ann", "score": 0}
state = {"board": [[0, 0], [0, 0]], "players": [p1], "p1": p1}
snap = state  # TODO

state["board"][0][0] = 9
state["p1"]["score"] = 5
print(snap["board"], snap["p1"]["score"], snap["p1"] is snap["players"][0])
```

```text expect id=snapshot
[[0, 0], [0, 0]] 0 True
```

```python solution id=snapshot
import copy
p1 = {"name": "ann", "score": 0}
state = {"board": [[0, 0], [0, 0]], "players": [p1], "p1": p1}
snap = copy.deepcopy(state)

state["board"][0][0] = 9
state["p1"]["score"] = 5
print(snap["board"], snap["p1"]["score"], snap["p1"] is snap["players"][0])
```

## Interview check

- **Why does `a is b` return True for 256 but maybe False for 257?**
  > CPython preallocates small ints (-5..256); larger ints created at runtime are separate objects. Never compare values with `is`.
- **What is `{1: "a", True: "b"}`?**
  > `{1: 'b'}`: `True == 1` and they hash equal, so it's one key; the first key object is kept and the last value wins.
- **Why is `nan in [nan]` True when `nan == nan` is False?**
  > Container membership checks identity first (`x is y or x == y`).
- **How does deepcopy handle cycles?**
  > A memo dict maps `id(original)` to its copy, so each object is copied once and cycles/shared references are reproduced.
- **When would you implement `__deepcopy__`?**
  > When some attributes shouldn't be duplicated (connections, locks, caches) or need custom handling.
