---
title: List, dict and set comprehensions
description: Build collections declaratively, filter and nest correctly, and know when a comprehension is the wrong tool.
minutes: 12
objectives:
  - Write list, dict and set comprehensions with conditions
  - Read nested comprehensions in the right order
  - Choose between a comprehension, a generator expression and a plain loop
---

## Explain it like I'm 10

A comprehension builds a new list, dict or set from an old one in a single line. Instead of adding items one by one, you describe the result: "the square of every even number from 0 to 5".

Think of a cookie cutter on a conveyor belt. Dough rolls past (the "for"), a checker throws out burnt pieces (the "if"), and the cutter shapes each good one (the expression at the front). Out comes a new tray.

Tiny example: from 0 to 5 keep the evens (0, 2, 4) and square them: 0, 4, 16. Pair words with lengths to get "apple: 5". First letters of apple, avocado and banana as a set give just a and b. Round brackets make a lazy version that makes each item only when asked.

Words to know:
- **Comprehension**: a one-line recipe for a collection.
- **List / dict / set**: ordered row / key-value table / bag with no repeats.
- **Filter**: an "if" after the "for" that keeps some items.
- **Nested comprehension**: two "for" parts, read left to right.
- **Scope**: where a name exists.
- **Generator expression**: a lazy comprehension in round brackets.
- **any / all**: "at least one true?" / "all true?"

## From loop to comprehension

A comprehension is an expression that builds a collection. The `for` and `if` clauses read in the
same order as the equivalent nested loop.

```python run
squares = []
for n in range(6):
    if n % 2 == 0:
        squares.append(n * n)
print(squares)

print([n * n for n in range(6) if n % 2 == 0])     # same thing
print([("even" if n % 2 == 0 else "odd") for n in range(4)])   # if/else goes BEFORE for
```

The `if` **after** the `for` filters; an `if/else` **before** the `for` maps.

## Dict and set comprehensions

```python run
words = ["apple", "banana", "cherry", "avocado"]
lengths = {w: len(w) for w in words}
print(lengths)
by_first = {w[0] for w in words}            # set: duplicates collapse
print(sorted(by_first))
inverted = {v: k for k, v in {"a": 1, "b": 2}.items()}
print(inverted)
```

## Nesting: outer loop first

`[x for row in matrix for x in row]` reads like `for row in matrix: for x in row: yield x`.

```python run
matrix = [[1, 2, 3], [4, 5, 6]]
flat = [x for row in matrix for x in row]
print(flat)
transposed = [[row[i] for row in matrix] for i in range(3)]
print(transposed)
pairs = [(a, b) for a in range(3) for b in range(3) if a < b]
print(pairs)
```

## Scope: the loop variable does not leak

Comprehensions have their own scope (unlike Python 2 list comprehensions).

```python run
x = "outer"
squares = [x * x for x in range(3)]
print(x)          # still "outer"
```

## Generator expressions: lazy, memory-light

Parentheses instead of brackets give a generator: items are produced on demand. Pass one
directly to `sum`, `any`, `all`, `max`, `",".join`.

```python run
total = sum(n * n for n in range(1_000_000))
print(total)
print(any(n > 5 for n in [1, 3, 7]))
print(all(n > 0 for n in []))      # vacuous truth
gen = (c.upper() for c in "abc")
print(next(gen), next(gen), list(gen))
```

## When not to use a comprehension

* It has side effects (printing, appending elsewhere): use a loop.
* It needs more than two `for` clauses or complex conditions: readability wins.
* You only iterate once and the list would be huge: use a generator expression.

## Exercise 1: word index

Build a dict mapping each word to its length, but only for words with at least 4 characters,
keyed in **uppercase**.

```python exercise id=wordidx
words = ["to", "code", "is", "human", "debug", "fun"]
# TODO: result = {...}
result = {}
print(result)
```

```text expect id=wordidx
{'CODE': 4, 'HUMAN': 5, 'DEBUG': 5}
```

```python solution id=wordidx
words = ["to", "code", "is", "human", "debug", "fun"]
result = {w.upper(): len(w) for w in words if len(w) >= 4}
print(result)
```

## Exercise 2: flatten and filter

Flatten `nested` into a single sorted list of unique even numbers.

```python exercise id=flatten
nested = [[4, 1, 2], [2, 8], [3, 4, 6]]
# TODO: evens = sorted list of unique even numbers from all sublists
evens = []
print(evens)
```

```text expect id=flatten
[2, 4, 6, 8]
```

```python solution id=flatten
nested = [[4, 1, 2], [2, 8], [3, 4, 6]]
evens = sorted({x for row in nested for x in row if x % 2 == 0})
print(evens)
```

## Exercise 3: matrix multiply with comprehensions

Compute the product of two 2×2 matrices using nested comprehensions and `sum`/`zip`.

```python exercise id=matmul
A = [[1, 2], [3, 4]]
B = [[5, 6], [7, 8]]
# TODO: C[i][j] = sum(A[i][k] * B[k][j] for k)
C = []
print(C)
```

```text expect id=matmul
[[19, 22], [43, 50]]
```

```python solution id=matmul
A = [[1, 2], [3, 4]]
B = [[5, 6], [7, 8]]
C = [[sum(a * b for a, b in zip(row, col)) for col in zip(*B)] for row in A]
print(C)
```

## Interview check

- **What is the difference between `[f(x) for x in it]` and `(f(x) for x in it)`?**
  > The first eagerly builds a list in memory. The second is a generator expression: lazy, single-pass, O(1) memory, and it can be consumed by `sum`, `any`, `max` without creating the list.
- **In a nested comprehension, which `for` is the outer loop?**
  > The first one written. `[x for row in m for x in row]` is `for row in m: for x in row`.
- **Does the comprehension variable leak into the enclosing scope?**
  > Not in Python 3; comprehensions run in their own implicit function scope. (Python 2 list comprehensions leaked.)
- **Where does the `if/else` go in a comprehension?**
  > A filtering `if` goes after the `for`. A mapping `if/else` is a conditional expression and goes before the `for`: `[a if c else b for x in it]`.
- **Why is `all(...)` on an empty iterable `True`?**
  > Vacuous truth: there is no element that fails the predicate. `any([])` is `False` for the symmetric reason.
