---
title: "Dictionaries: hash tables with insertion order"
description: How dict lookup works, get/setdefault/pop/update, iteration views, merging and the hashability rule.
minutes: 14
objectives:
  - Explain hash-table lookup and why keys must be hashable
  - Use get, setdefault, pop, update, items, and the | operator
  - Rely on insertion order (3.7+) and know what breaks it
---

## Explain it like I'm 10

A dictionary stores pairs: a key and a value, like a word and its meaning. You look up by key, not position, and it stays fast with millions of entries.

Think of coat pegs with names above them. To find Ann's coat you do not check every peg; from her name you work out exactly which peg is hers. A dict does that with a fingerprint of the key, called a hash. It also remembers the order coats were hung.

Tiny example: ages holds ann 31 and bob 25. Asking for bob gives 25 at once; asking for zed with fallback -1 gives -1, not an error. Counting "the cat and the hat" ends with the: 2.

Where the picture stops working: two keys can land on the same peg, so Python double-checks the name. And 1, 1.0 and True are equal, so they count as one key.

Words to know:
- **Key / value**: what you look up / what is stored.
- **Hash**: a number from a key that says where to store it.
- **Hash table**: storage that uses hashes for fast lookup.
- **KeyError**: asking for a missing key.
- **get / setdefault / pop / update**: read with fallback, insert if missing, remove and return, add many.
- **Merge (|)**: combine dicts; the right side wins.
- **View**: a live window onto keys, values or items.

## Lookup by hash

A dict maps hashable keys to values via a hash table: `hash(key)` picks a slot, then `==`
confirms the key. Average O(1) for get/set/delete; worst case O(n) with pathological collisions.

```python run
ages = {"ann": 31, "bob": 25}
ages["cy"] = 40                 # insert
ages["ann"] = 32                # overwrite keeps the original position
print(ages)
print(ages["bob"], "bob" in ages, "zed" in ages)
try:
    ages["zed"]
except KeyError as e:
    print("KeyError:", e)
print(ages.get("zed"), ages.get("zed", -1))
```

Since 3.7, dicts preserve **insertion order** as a language guarantee. Deleting and re-inserting
a key moves it to the end.

## Keys must be hashable

```python run
d = {}
d[1] = "int"; d[1.0] = "float"      # 1 == 1.0 and hash(1) == hash(1.0): same key!
print(d)
d[True] = "bool"                    # True == 1 too
print(d)
d[("a", 1)] = "tuple ok"
d[frozenset({1, 2})] = "frozenset ok"
try:
    d[{1, 2}] = "set"
except TypeError as e:
    print("TypeError:", e)
```

## Useful methods

```python run
inv = {"apple": 3}
inv.setdefault("pear", 0)           # insert only if missing, return value
inv.setdefault("apple", 99)
print(inv)
print(inv.pop("pear"), inv.pop("missing", None))
inv.update({"fig": 2}, kiwi=1)
print(inv)
print(list(inv.keys()), list(inv.values()))
print(list(inv.items()))
k, v = inv.popitem()                # LIFO since 3.7
print(k, v)
```

## Counting and grouping idioms

```python run
words = "the cat and the hat and the bat".split()
counts = {}
for w in words:
    counts[w] = counts.get(w, 0) + 1
print(counts)

groups = {}
for w in words:
    groups.setdefault(len(w), []).append(w)
print(groups)
```

(`collections.Counter` and `defaultdict` make these one-liners; next lesson.)

## Merging

```python run
a = {"x": 1, "y": 2}
b = {"y": 20, "z": 30}
print(a | b)              # 3.9+: new dict, right wins
print({**a, **b})         # same, older syntax
a |= {"w": 0}             # in place
print(a)
```

## Views are live and set-like

```python run
d = {"a": 1, "b": 2}
keys = d.keys()
d["c"] = 3
print(list(keys))                 # view reflects the change
print(sorted(d.keys() & {"a", "c", "zzz"}))   # set operations on key views
print(sorted(d.keys() - {"a"}))
```

## Dict comprehension + sorted iteration

```python run
scores = {"bo": 70, "al": 90, "cy": 80}
print({k: v for k, v in scores.items() if v >= 80})
for name in sorted(scores, key=scores.get, reverse=True):
    print(name, scores[name])
print(max(scores, key=scores.get))
```

## Exercise 1: invert a dict with duplicates

Invert `by_name` (name → team) into team → sorted list of names.

```python exercise id=invert
by_name = {"ann": "red", "bob": "blue", "cy": "red", "dee": "blue", "eve": "green"}
# TODO: teams = {team: [names...]}
teams = {}
for team in sorted(teams):
    print(team, teams[team])
```

```text expect id=invert
blue ['bob', 'dee']
green ['eve']
red ['ann', 'cy']
```

```python solution id=invert
by_name = {"ann": "red", "bob": "blue", "cy": "red", "dee": "blue", "eve": "green"}
teams = {}
for name, team in by_name.items():
    teams.setdefault(team, []).append(name)
for team in sorted(teams):
    print(team, sorted(teams[team]))
```

## Exercise 2: nested lookup with a default

Write `deep_get(d, path, default=None)` where `path` is a dotted string, e.g. `"a.b.c"`. Return
`default` if any level is missing or not a dict.

```python exercise id=deepget
def deep_get(d, path, default=None):
    # TODO
    return default

cfg = {"db": {"host": "x", "pool": {"size": 5}}}
print(deep_get(cfg, "db.pool.size"))
print(deep_get(cfg, "db.port", 5432))
print(deep_get(cfg, "db.host.name", "n/a"))
```

```text expect id=deepget
5
5432
n/a
```

```python solution id=deepget
def deep_get(d, path, default=None):
    cur = d
    for part in path.split("."):
        if not isinstance(cur, dict) or part not in cur:
            return default
        cur = cur[part]
    return cur

cfg = {"db": {"host": "x", "pool": {"size": 5}}}
print(deep_get(cfg, "db.pool.size"))
print(deep_get(cfg, "db.port", 5432))
print(deep_get(cfg, "db.host.name", "n/a"))
```

## Exercise 3: deep-merge two dicts

Write `deep_merge(a, b)` that returns a new dict: nested dicts merge recursively, any other value
in `b` wins. Neither input may be mutated.

```python exercise id=deepmerge
def deep_merge(a, b):
    # TODO
    return dict(a)

base = {"db": {"host": "localhost", "port": 5432}, "debug": False, "tags": ["a"]}
override = {"db": {"port": 6543, "user": "app"}, "debug": True, "tags": ["b"]}
merged = deep_merge(base, override)
print(merged)
print(base["db"])
```

```text expect id=deepmerge
{'db': {'host': 'localhost', 'port': 6543, 'user': 'app'}, 'debug': True, 'tags': ['b']}
{'host': 'localhost', 'port': 5432}
```

```python solution id=deepmerge
def deep_merge(a, b):
    out = dict(a)
    for key, value in b.items():
        if isinstance(out.get(key), dict) and isinstance(value, dict):
            out[key] = deep_merge(out[key], value)
        else:
            out[key] = value
    return out

base = {"db": {"host": "localhost", "port": 5432}, "debug": False, "tags": ["a"]}
override = {"db": {"port": 6543, "user": "app"}, "debug": True, "tags": ["b"]}
merged = deep_merge(base, override)
print(merged)
print(base["db"])
```

## Interview check

- **How does a dict find a key?**
  > It hashes the key to choose a slot in an open-addressing table, then compares candidates with `==`. Average O(1); collisions are resolved by probing. CPython keeps a compact entries array plus a sparse index array, which is why insertion order is preserved cheaply.
- **Why can `1`, `1.0` and `True` collide as keys?**
  > They compare equal and are required to hash equal, so they are the same key. The first inserted key object is kept; later assignments only update the value.
- **Is dict ordering guaranteed?**
  > Yes, insertion order is guaranteed since Python 3.7 (an implementation detail in 3.6). `OrderedDict` remains for `move_to_end` and order-sensitive equality.
- **`d.get(k, [])` vs `d.setdefault(k, [])`?**
  > `get` returns the default without inserting it; `setdefault` inserts the default when the key is missing and returns the stored value, so mutations persist.
- **What happens if a key object is mutated after insertion?**
  > Its hash changes, so lookups go to the wrong slot and the entry becomes unreachable. That is why mutable types are unhashable by design.
