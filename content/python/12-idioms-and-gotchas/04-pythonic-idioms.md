---
title: Pythonic idioms reviewers look for
description: Unpacking, enumerate/zip(strict), any/all, dict.get and defaultdict, EAFP, sentinels, and when not to be clever.
minutes: 10
objectives:
  - Rewrite index-based loops idiomatically
  - Use sentinels and EAFP where they fit
  - Recognize over-clever one-liners in code review
---

## Explain it like I'm 10

"Pythonic" means writing code the way experienced Python programmers expect: short, clear, using built-in tools that already exist. Reviewers look for these habits, and warn against code too clever to read.

Think of giving directions. You could say "one step, one step, one step..." or just "walk to the end of the road". Idioms are the second kind: loop over items directly instead of counting positions, swap two values in one go, ask "is any true?" instead of setting a flag by hand.

Tiny example: print "1. ann: 90" and "2. bob: 72" by walking names and scores together with numbering from 1. Swap with a, b = b, a. Split 1, 2, 3, 4, 5 into first 1, middle [2, 3, 4] and last 5. A dict of pricing rules replaces a chain of ifs: member pays 72.0 for 80, staff 40.0.

Words to know:
- **Idiom**: the usual, natural way to write something.
- **enumerate**: positions alongside items.
- **zip(strict=True)**: pairs items; complains if lengths differ.
- **any / all**: at least one true / all true.
- **EAFP**: try it and handle failure.
- **Sentinel**: a unique "not provided" marker when None is a real value.
- **Strategy**: choosing behaviour by passing or looking up a function.
- **Registry**: a dict recording functions or classes by name.

## Before and after

| Instead of | Write |
|---|---|
| `for i in range(len(xs)): x = xs[i]` | `for i, x in enumerate(xs):` |
| `for i in range(len(a)): f(a[i], b[i])` | `for x, y in zip(a, b, strict=True):` |
| `tmp = a; a = b; b = tmp` | `a, b = b, a` |
| `if k in d: v = d[k] else: v = 0` | `v = d.get(k, 0)` |
| `found = False; for x...: if p(x): found = True` | `found = any(p(x) for x in xs)` |
| `if x == 1 or x == 2 or x == 3` | `if x in {1, 2, 3}` |
| `if len(xs) == 0` | `if not xs` |
| `first = xs[0]; rest = xs[1:]` | `first, *rest = xs` |
| `"" + a + ", " + b` | `f"{a}, {b}"` / `", ".join(parts)` |

```python run
scores = {"ann": 90, "bob": 72, "cy": 85}
best_name, best = max(scores.items(), key=lambda kv: kv[1])
print(best_name, best)

first, *middle, last = [1, 2, 3, 4, 5]
print(first, middle, last)

names, ages = ["a", "b"], [30, 40]
try:
    list(zip(names, ages + [50], strict=True))   # 3.10+: catch length mismatches
except ValueError as e:
    print("ValueError:", e)

print(all(v >= 70 for v in scores.values()), any(v > 95 for v in scores.values()))
print(next((n for n, v in scores.items() if v < 80), None))   # first match or default
```

## Sentinels

When `None` is a meaningful value, use a unique object to mean "not provided".

```python run
_MISSING = object()

def get_setting(cfg, key, default=_MISSING):
    if key in cfg:
        return cfg[key]
    if default is _MISSING:
        raise KeyError(key)
    return default

cfg = {"timeout": None}
print(get_setting(cfg, "timeout"), get_setting(cfg, "retries", None))
try:
    get_setting(cfg, "retries")
except KeyError as e:
    print("KeyError:", e)
```

## Don't be clever

Readability counts. Nested comprehensions three levels deep, `reduce` with lambdas, and
side effects inside comprehensions (`[print(x) for x in xs]`) are review red flags. A plain loop
with a good name is often the senior choice.

## Exercise 1: refactor to idiomatic Python

Rewrite `report` using `enumerate` (starting at 1), `zip` and an f-string. Output must stay the
same.

```python exercise id=refactor
def report(names, scores):
    lines = []
    for i in range(len(names)):
        lines.append(str(i + 1) + ". " + names[i] + ": " + str(scores[i]))
    return lines  # TODO: rewrite idiomatically

for line in report(["ann", "bob"], [90, 72]):
    print(line)
```

```text expect id=refactor
1. ann: 90
2. bob: 72
```

```python solution id=refactor
def report(names, scores):
    return [f"{i}. {n}: {s}" for i, (n, s) in enumerate(zip(names, scores, strict=True), start=1)]

for line in report(["ann", "bob"], [90, 72]):
    print(line)
```

## Exercise 2: first duplicate word, idiomatically

Return the first word (case-insensitive) that appears twice in `text`, or `None`, using a set
and `next` with a generator. Hint: `seen.add(w)` returns `None`.

```python exercise id=firstdup
def first_dup(text):
    # TODO
    return None

print(first_dup("The cat and the hat"))
print(first_dup("no repeats here"))
```

```text expect id=firstdup
the
None
```

```python solution id=firstdup
def first_dup(text):
    seen = set()
    return next((w for w in text.lower().split() if w in seen or seen.add(w)), None)

print(first_dup("The cat and the hat"))
print(first_dup("no repeats here"))
```

(That one-liner is a known trick; in production a 5-line loop is clearer.)

## Patterns, the Python way

Many GoF patterns shrink to language features:

* **Singleton**: a module-level instance. Modules are executed once and cached in `sys.modules`,
  so `from app.config import settings` returns the same object everywhere.
* **Strategy**: pass a function, or pick one from a dict, instead of a class hierarchy.
* **Registry / plugin**: a decorator that records functions in a dict (or `__init_subclass__`).
* **Factory**: a classmethod alternate constructor, or the class itself as a callable.

```python run
HANDLERS = {}

def handles(kind):
    def register(fn):
        HANDLERS[kind] = fn
        return fn                  # return it unchanged so it is still callable directly
    return register

@handles("email")
def send_email(msg):
    return f"email: {msg}"

@handles("sms")
def send_sms(msg):
    return f"sms: {msg[:10]}"

def notify(kind, msg):
    try:
        return HANDLERS[kind](msg)
    except KeyError:
        raise ValueError(f"no handler for {kind}") from None

print(sorted(HANDLERS), notify("sms", "your code is 123456"))
```

## Exercise 3: strategy dict for pricing

Replace the if/elif chain with a dict of strategies. `price(kind, amount)` must give the same
results and raise `ValueError("unknown")` for unknown kinds.

```python exercise id=strategy
def price(kind, amount):
    if kind == "regular":
        return amount
    elif kind == "member":
        return round(amount * 0.9, 2)
    elif kind == "staff":
        return round(amount * 0.5, 2)
    raise ValueError("unknown")   # TODO: rewrite with a STRATEGIES dict

for k in ["regular", "member", "staff"]:
    print(k, price(k, 80))
try:
    price("vip", 1)
except ValueError as e:
    print(e)
```

```text expect id=strategy
regular 80
member 72.0
staff 40.0
unknown
```

```python solution id=strategy
STRATEGIES = {
    "regular": lambda a: a,
    "member": lambda a: round(a * 0.9, 2),
    "staff": lambda a: round(a * 0.5, 2),
}

def price(kind, amount):
    strategy = STRATEGIES.get(kind)
    if strategy is None:
        raise ValueError("unknown")
    return strategy(amount)

for k in ["regular", "member", "staff"]:
    print(k, price(k, 80))
try:
    price("vip", 1)
except ValueError as e:
    print(e)
```
## Interview check

- **Why prefer `enumerate` over `range(len(x))`?**
  > It's clearer, works on any iterable (not just sequences), and avoids indexing errors.
- **What does `zip(strict=True)` add?**
  > It raises `ValueError` if the iterables have different lengths instead of silently truncating.
- **When use a sentinel object instead of None?**
  > When `None` is a valid user value, so you need a distinct "argument not supplied" marker.
- **Is a one-liner always more Pythonic?**
  > No. "Readability counts": prefer clear loops over dense comprehensions with side effects or nested lambdas.
