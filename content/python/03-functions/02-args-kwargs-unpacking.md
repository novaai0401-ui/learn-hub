---
title: "*args, **kwargs and unpacking"
description: Variadic parameters, keyword-only and positional-only markers, and star-unpacking at call sites and in assignments.
minutes: 12
objectives:
  - Accept arbitrary positional and keyword arguments
  - Use the / and * markers to constrain how arguments are passed
  - Unpack iterables and mappings into calls and assignments
---

## Explain it like I'm 10

Sometimes you do not know how many things will be handed to a function. Python lets it scoop up "any number of extras" into one group, and lets you spread a group back out when calling. You can also demand that some arguments be given by name, or only by position.

Imagine a party where the host says "bring whatever presents you like". They all go in one basket (the single star). Gifts with name tags, like "from Sam: a kite", go in a labelled box (the double star). Tipping the basket onto the table is unpacking.

Tiny example: avg(1, 2, 4) collects three numbers and returns 2.33. A rectangle needs width and height; a star spreads the pair (3, 4) into both slots, giving 12. "first, then the rest" splits 1, 2, 3, 4 into 1 and [2, 3, 4].

Words to know:
- ***args**: extra positional arguments, as a tuple.
- ****kwargs**: extra named arguments, as a dict.
- **Positional argument**: passed by its place.
- **Keyword-only**: must be named; comes after a lone star.
- **Positional-only**: must be by place; comes before a slash.
- **Unpacking (* and **)**: spreading a group into separate pieces.
- **Forwarding**: passing all received arguments on to another function.

## *args collects positionals, **kwargs collects keywords

```python run
def show(*args, **kwargs):
    print("args:", args)          # a tuple
    print("kwargs:", kwargs)      # a dict

show(1, 2, 3)
show(1, name="x", flag=True)
show()
```

The names `args`/`kwargs` are convention; the stars do the work.

## Full parameter order

`def f(pos_only, /, normal, *args, kw_only, **kwargs)`

* Before `/`: positional-only (cannot be passed by keyword).
* After a bare `*` or `*args`: keyword-only.

```python run
def connect(host, /, port=5432, *, timeout=10, **options):
    return f"{host}:{port} timeout={timeout} options={sorted(options)}"

print(connect("db", 5433, timeout=3, ssl=True))
try:
    connect(host="db")
except TypeError as e:
    print("TypeError:", e)
try:
    connect("db", 5432, 5)
except TypeError as e:
    print("TypeError:", e)
```

Keyword-only parameters make call sites self-documenting (`sort(key=..., reverse=True)`).
Positional-only lets you rename parameters later without breaking callers.

## Unpacking at the call site

`*` spreads an iterable into positional arguments; `**` spreads a mapping into keyword arguments.

```python run
def area(w, h):
    return w * h

dims = (3, 4)
print(area(*dims))
opts = {"w": 2, "h": 5}
print(area(**opts))
print(max(*[1, 9, 3]))
print([*range(3), *"ab"])            # unpack into a list literal
print({**{"a": 1}, **{"b": 2, "a": 9}})   # later keys win
```

## Unpacking in assignments

```python run
first, *rest = [1, 2, 3, 4]
print(first, rest)
*init, last = "abcd"
print(init, last)
a, (b, c) = 1, (2, 3)
print(a, b, c)
a, b = b, a            # swap without a temp
print(a, b)
for key, *values in [("x", 1, 2), ("y", 3)]:
    print(key, values)
```

## Forwarding arguments (the wrapper pattern)

```python run
def log_call(func, *args, **kwargs):
    print(f"calling {func.__name__} with {args} {kwargs}")
    return func(*args, **kwargs)

print(log_call(pow, 2, 5))
print(log_call(int, "ff", base=16))
```

## Exercise 1: average of any number of values

Write `avg(*nums, precision=2)` that returns the mean rounded to `precision`, or `0.0` when
called with nothing. `precision` must be keyword-only.

```python exercise id=avg
def avg(*nums, precision=2):
    # TODO
    return 0.0

print(avg(1, 2, 4))
print(avg(1, 2, 4, precision=4))
print(avg())
```

```text expect id=avg
2.33
2.3333
0.0
```

```python solution id=avg
def avg(*nums, precision=2):
    if not nums:
        return 0.0
    return round(sum(nums) / len(nums), precision)

print(avg(1, 2, 4))
print(avg(1, 2, 4, precision=4))
print(avg())
```

## Exercise 2: merge configs

Write `build_config(**overrides)` that starts from `DEFAULTS` and applies overrides, returning a
new dict (do not mutate `DEFAULTS`). Print keys sorted.

```python exercise id=cfg
DEFAULTS = {"host": "localhost", "port": 8080, "debug": False}

def build_config(**overrides):
    # TODO
    return {}

cfg = build_config(port=9000, debug=True)
for k in sorted(cfg):
    print(k, cfg[k])
print(DEFAULTS["port"])
```

```text expect id=cfg
debug True
host localhost
port 9000
8080
```

```python solution id=cfg
DEFAULTS = {"host": "localhost", "port": 8080, "debug": False}

def build_config(**overrides):
    return {**DEFAULTS, **overrides}

cfg = build_config(port=9000, debug=True)
for k in sorted(cfg):
    print(k, cfg[k])
print(DEFAULTS["port"])
```

## Exercise 3: head and tail

Unpack `data` into `head` (first), `middle` (list of everything between) and `tail` (last).

```python exercise id=headtail
data = [10, 20, 30, 40, 50]
# TODO: head, middle, tail = ...
head = middle = tail = None
print(head, middle, tail)
```

```text expect id=headtail
10 [20, 30, 40] 50
```

```python solution id=headtail
data = [10, 20, 30, 40, 50]
head, *middle, tail = data
print(head, middle, tail)
```

## Interview check

- **What types are `args` and `kwargs` inside the function?**
  > `args` is a tuple of extra positional arguments; `kwargs` is a dict of extra keyword arguments.
- **What does a bare `*` in a parameter list do?**
  > Everything after it is keyword-only. It forces callers to name those arguments, which prevents positional mix-ups and allows reordering parameters later.
- **What does `/` do?**
  > Parameters before it are positional-only. Builtins like `len(obj, /)` use it; it also lets you accept `**kwargs` with names that collide with your positional parameters.
- **In `{**a, **b}`, which value wins on duplicate keys?**
  > The right-most one, `b`. Same for `dict(a, **b)` and `a | b` (3.9+).
- **How would you write a function that forwards all arguments to another function?**
  > `def wrapper(*args, **kwargs): return target(*args, **kwargs)`; this is the basis of decorators.
