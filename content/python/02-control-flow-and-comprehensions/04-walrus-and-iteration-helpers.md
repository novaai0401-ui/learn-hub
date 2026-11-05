---
title: The walrus operator and iteration helpers
description: Assignment expressions, sorted/reversed/enumerate/zip/map/filter, and any/all.
minutes: 10
objectives:
  - Use := to avoid repeated computation in conditions and comprehensions
  - Apply map, filter, sorted, reversed idiomatically
  - Know when the builtin beats the hand-rolled loop
---

## Explain it like I'm 10

Two kinds of helpers here. The "walrus" (:= looks like a walrus face on its side) names a value in the middle of a check, so you work it out once and reuse it. The rest are built-ins for sorting, flipping and checking whole collections without writing loops.

Imagine weighing a parcel. Without the walrus you weigh it to see if it is heavy, then weigh it again for the label. With it you weigh once, write the number on a sticky note, and use the note for both jobs.

Tiny example: double 1, 5, 9, 12 and keep results above 8; the walrus doubles once: 10, 18, 24. Sorting ann 31, bob 25, cy 31 by age puts bob first, and ann stays before cy because ties keep their order.

Words to know:
- **Assignment expression (:=)**: names a value inside an expression.
- **map / filter**: apply a function to every item / keep items that pass.
- **sorted / reversed**: a sorted new list / walk backwards.
- **Key function**: tells sort, min or max what to compare.
- **Stable sort**: ties keep their original order.
- **Lazy**: works items out only when asked.
- **next with a default**: first match, or a fallback.

## Assignment expressions (`:=`)

PEP 572 lets you bind a name **inside** an expression. The classic use is reading a value once
and testing it, or reusing an expensive result inside a comprehension.

```python run
import re

text = "order 42 shipped"
if (m := re.search(r"\d+", text)):
    print("number:", m.group())

data = [1, 5, 9, 12]
# compute f(x) once per item, use it in both the filter and the result
print([y for x in data if (y := x * 2) > 8])

chunks = iter(["ab", "cd", ""])
while (chunk := next(chunks)) != "":
    print("got", chunk)
```

Rules: it is an expression, so parentheses are often needed at statement level; it cannot be
used for attribute or index targets; the variable leaks into the enclosing scope (even from a
comprehension, intentionally).

## map / filter vs comprehensions

`map` and `filter` return lazy iterators. They shine when you already have a function; a
comprehension is clearer when you would write a lambda.

```python run
nums = ["1", "22", "333"]
print(list(map(int, nums)))              # good: existing function
print([int(n) for n in nums])            # equivalent
print(list(filter(None, [0, 1, "", "a"])))   # filter(None) drops falsy
print(list(map(pow, [2, 3], [3, 2])))    # multiple iterables
```

## sorted, reversed, min/max with key

```python run
people = [("ann", 31), ("bob", 25), ("cy", 31)]
print(sorted(people, key=lambda p: p[1]))               # stable: ann before cy
print(sorted(people, key=lambda p: (-p[1], p[0])))      # multi-key
print(max(people, key=lambda p: p[1]))                  # first max wins
print(list(reversed([1, 2, 3])))
print(sorted("hello"))                                  # any iterable -> list
```

## any / all with generators: short-circuiting checks

```python run
nums = [2, 4, 6, 7]
print(all(n % 2 == 0 for n in nums))
print(any(n > 6 for n in nums))
print(next((n for n in nums if n > 5), None))   # first match or default
```

## Exercise 1: first long line with walrus

Iterate through `lines`; print the first stripped line whose length exceeds 5, using `:=` so
`.strip()` is called only once per line.

```python exercise id=walrus
lines = ["  hi  ", "  python rocks  ", "  bye  "]
for line in lines:
    # TODO: use (stripped := line.strip())
    pass
```

```text expect id=walrus
python rocks
```

```python solution id=walrus
lines = ["  hi  ", "  python rocks  ", "  bye  "]
for line in lines:
    if len(stripped := line.strip()) > 5:
        print(stripped)
        break
```

## Exercise 2: top-k by key

Print the two highest-scoring players as `name score`, ties broken alphabetically.

```python exercise id=topk
scores = {"zed": 90, "amy": 95, "bo": 90, "cat": 70}
# TODO
```

```text expect id=topk
amy 95
bo 90
```

```python solution id=topk
scores = {"zed": 90, "amy": 95, "bo": 90, "cat": 70}
top = sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))[:2]
for name, score in top:
    print(name, score)
```

## Interview check

- **What problem does the walrus operator solve?**
  > It lets you assign and test in one expression, avoiding either duplicated calls (`if f(x): y = f(x)`) or an extra statement before the condition, and it allows reusing a computed value inside a comprehension's filter.
- **Are `map` and `filter` eager?**
  > No, they return lazy iterators in Python 3; wrap in `list()` to materialise. In Python 2 they returned lists.
- **Is Python's sort stable, and why does it matter?**
  > Yes (Timsort). Stability lets you sort by a secondary key first and a primary key second, or rely on original order for ties.
- **How do you sort descending by one key and ascending by another?**
  > Use a tuple key with negation for numeric fields: `key=lambda p: (-p.score, p.name)`. For non-numeric descending fields, sort twice (least significant first) relying on stability.
