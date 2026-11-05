---
title: The collections module
description: Counter, defaultdict, deque, namedtuple, OrderedDict and ChainMap, with when each one is the right tool.
minutes: 14
objectives:
  - Count and group with Counter and defaultdict
  - Use deque for O(1) queues and sliding windows
  - Define lightweight records with namedtuple
---

## Explain it like I'm 10

The collections module is a toolbox of containers that do common jobs better than plain lists and dicts: counting, grouping, queues, named records, ordered caches and layered settings.

Picture a classroom shelf. A tally counter clicks for each thing it sees (Counter). A sorting tray grows a new slot when needed (defaultdict). A tube of tennis balls opens at both ends (deque). A form has labelled boxes (namedtuple). A queue where whoever was used last moves to the back (OrderedDict). A stack of see-through sheets read top sheet first (ChainMap).

Tiny example: "mississippi" counts i 4, s 4, p 2, m 1. Grouping fruit by first letter puts apple and avocado under a. A deque with room for 3 that receives 0 to 5 keeps only 3, 4, 5.

Words to know:
- **Counter**: counts things; missing ones count as 0.
- **defaultdict**: makes a starting value for missing keys.
- **deque / maxlen**: a double-ended queue / its size limit.
- **namedtuple**: a tuple whose positions have names.
- **OrderedDict**: a dict with order tools like move_to_end.
- **LRU cache**: drops the least recently used item when full.
- **ChainMap**: searches several dicts as if they were one.

## Counter: a multiset

```python run
from collections import Counter

c = Counter("mississippi")
print(c.most_common(2))
print(c["s"], c["z"])            # missing keys are 0, no KeyError
c.update("ss")
print(c["s"])
print(sorted((Counter([1, 1, 2]) + Counter([2, 3])).items()))
print(sorted((Counter(a=3, b=1) - Counter(a=1, b=5)).items()))   # drops <= 0
print(sum(c.values()), sorted(c.elements())[:4])
```

`most_common` orders by count, ties in first-seen order.

## defaultdict: auto-create missing values

```python run
from collections import defaultdict

groups = defaultdict(list)
for word in ["apple", "avocado", "banana", "blueberry", "cherry"]:
    groups[word[0]].append(word)
for k in sorted(groups):
    print(k, groups[k])

counts = defaultdict(int)
for ch in "hello":
    counts[ch] += 1
print(dict(sorted(counts.items())))

graph = defaultdict(set)
graph["a"].add("b")
print("z" in graph)      # reading with [] would CREATE the key; `in` does not
graph["z"]
print("z" in graph)
```

> **Pitfall:** `defaultdict` creates keys on read via `[]`. Use `.get()` or `in` when you only
> want to check.

## deque: double-ended queue

A doubly linked list of blocks: O(1) `append`/`appendleft`/`pop`/`popleft`, O(n) indexing in
the middle. `maxlen` gives a bounded ring buffer.

```python run
from collections import deque

q = deque([1, 2, 3])
q.appendleft(0); q.append(4)
print(q, q.popleft(), q.pop())
q.rotate(1); print(q)

last3 = deque(maxlen=3)
for i in range(6):
    last3.append(i)
print(list(last3))          # oldest items fell off
```

## namedtuple: tuples with names

```python run
from collections import namedtuple

Point = namedtuple("Point", ["x", "y"])
p = Point(1, 2)
print(p, p.x, p[1], p == (1, 2))
x, y = p
print(p._asdict())
print(p._replace(y=9))      # new tuple, original unchanged
print(Point._fields)
```

Use `typing.NamedTuple` for the typed class syntax, or `@dataclass` when you need mutability or
methods.

## OrderedDict and ChainMap

Plain dicts are ordered since 3.7, so `OrderedDict` is for `move_to_end`, order-sensitive
equality, and LRU caches. `ChainMap` layers mappings for config lookup without copying.

```python run
from collections import OrderedDict, ChainMap

od = OrderedDict(a=1, b=2, c=3)
od.move_to_end("a")
print(list(od))
print(OrderedDict(a=1, b=2) == OrderedDict(b=2, a=1))   # order matters
print(dict(a=1, b=2) == dict(b=2, a=1))                 # plain dicts: order ignored

defaults = {"theme": "light", "lang": "en"}
user = {"theme": "dark"}
cfg = ChainMap(user, defaults)
print(cfg["theme"], cfg["lang"])
cfg["lang"] = "fr"              # writes go to the first mapping
print(user)
```

## Exercise 1: top words

Print the 2 most common words with their counts, one per line as `word count`. Ties are broken
by first appearance (Counter's default).

```python exercise id=topwords
from collections import Counter
text = "a b c a b a d d d d"
# TODO
```

```text expect id=topwords
d 4
a 3
```

```python solution id=topwords
from collections import Counter
text = "a b c a b a d d d d"
for word, n in Counter(text.split()).most_common(2):
    print(word, n)
```

## Exercise 2: sliding-window maximum with deque

Return the max of each window of size `k` in O(n) using a deque of indices (monotonic queue).

```python exercise id=windowmax
from collections import deque

def window_max(nums, k):
    # TODO
    return []

print(window_max([1, 3, -1, -3, 5, 3, 6, 7], 3))
print(window_max([4, 2], 1))
```

```text expect id=windowmax
[3, 3, 5, 5, 6, 7]
[4, 2]
```

```python solution id=windowmax
from collections import deque

def window_max(nums, k):
    dq = deque()      # indices, values decreasing
    out = []
    for i, x in enumerate(nums):
        while dq and nums[dq[-1]] <= x:
            dq.pop()
        dq.append(i)
        if dq[0] <= i - k:
            dq.popleft()
        if i >= k - 1:
            out.append(nums[dq[0]])
    return out

print(window_max([1, 3, -1, -3, 5, 3, 6, 7], 3))
print(window_max([4, 2], 1))
```

## Exercise 3: LRU cache with OrderedDict

Implement `get`/`put` with capacity eviction. `get` of a missing key returns `-1`.

```python exercise id=lru
from collections import OrderedDict

class LRU:
    def __init__(self, capacity):
        self.cap = capacity
        self.d = OrderedDict()
    def get(self, key):
        # TODO: move to end on hit
        return -1
    def put(self, key, value):
        # TODO: insert/update, evict least recent when over capacity
        pass

c = LRU(2)
c.put(1, "a"); c.put(2, "b")
print(c.get(1))
c.put(3, "c")           # evicts 2
print(c.get(2), c.get(3), list(c.d))
```

```text expect id=lru
a
-1 c [1, 3]
```

```python solution id=lru
from collections import OrderedDict

class LRU:
    def __init__(self, capacity):
        self.cap = capacity
        self.d = OrderedDict()
    def get(self, key):
        if key not in self.d:
            return -1
        self.d.move_to_end(key)
        return self.d[key]
    def put(self, key, value):
        if key in self.d:
            self.d.move_to_end(key)
        self.d[key] = value
        if len(self.d) > self.cap:
            self.d.popitem(last=False)

c = LRU(2)
c.put(1, "a"); c.put(2, "b")
print(c.get(1))
c.put(3, "c")
print(c.get(2), c.get(3), list(c.d))
```

## Interview check

- **When would you use `deque` instead of `list`?**
  > For queues and anything needing fast operations at both ends; `list.pop(0)` is O(n), `deque.popleft()` is O(1). `maxlen` also gives a free ring buffer.
- **What is the trap with `defaultdict`?**
  > Reading a missing key with `[]` inserts the default, so an innocent lookup mutates the dict. Use `in` or `.get`.
- **Counter vs a dict of counts?**
  > `Counter` returns 0 for missing keys, has `most_common`, `elements`, and supports `+`, `-`, `&`, `|` as multiset operations.
- **Why does `OrderedDict` still exist?**
  > `move_to_end`, `popitem(last=False)` and order-sensitive equality; it is the standard building block for an LRU cache.
- **namedtuple vs dataclass?**
  > namedtuple is an immutable tuple with names (compact, hashable, unpackable, index-accessible). dataclass is a regular class: mutable by default, supports defaults and methods cleanly, and can be `frozen=True` for hashability.
