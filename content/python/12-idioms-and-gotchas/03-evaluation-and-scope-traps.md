---
title: Evaluation and scope traps
description: and/or return operands, chained comparisons, class-scope comprehensions, eager first iterable in generators, deleted except variables, and late binding in lambdas.
minutes: 11
objectives:
  - Predict what boolean operators and chained comparisons return
  - Explain class-body scope rules in comprehensions
  - Know when generator expressions evaluate eagerly
---

## Explain it like I'm 10

Some expressions do not behave as they read. "and" and "or" return one of the actual values. 1 < 2 < 3 checks both comparisons. Names in a class body are invisible to loops written inside it. Parts of a generator are looked up at different times.

Think of a recipe saying "use butter or margarine". The answer is not "yes"; it is the butter if you have it, otherwise the margarine. That is "or". For timing, think of a shopping list: you write the shop name now, but learn the prices later at the till. A generator grabs its first list straight away and everything else later.

Tiny example: 0 or "default" gives "default"; 3 and 4 gives 4. A generator over data, made before data becomes 7, 8, still uses 1, 2, 3. But a multiplier inside it is read later, so changing mult to 100 changes the results.

Words to know:
- **Short-circuit**: stop once the answer is known.
- **Operand**: a value an operator works on.
- **Chained comparison**: a < b < c means a < b and b < c.
- **Class scope**: names defined directly in a class body.
- **Comprehension scope**: a comprehension's private name area.
- **Eager / lazy**: worked out now / later.
- **except ... as err**: err is deleted after the block.
- **Late binding**: a lambda reads variables when it runs.

## and / or return operands, not booleans

```python run
print(0 or "default", "" or [] or None, 3 and 4, 0 and 1/0)   # short-circuit: 1/0 never runs
name = None
print((name or "anonymous").upper())
print(1 < 2 < 3, 3 > 2 == 2, 1 < 3 > 2)     # a < b < c is (a < b) and (b < c)
print((1 < 2) < 3, False == False in [False])
```

`False == False in [False]` is a chained comparison: `(False == False) and (False in [False])`.

## Class bodies are not enclosing scopes

Names defined in a class body aren't visible inside nested functions **or comprehensions**
(except the first iterable, which is evaluated in the class scope).

```python run
class Config:
    base = 10
    try:
        values = [base * i for i in range(3)]
    except NameError as e:
        error = str(e)
    ok = [x * 2 for x in [base]]          # first iterable is evaluated in class scope

print(Config.error, Config.ok)
```

## Generator expressions: first iterable is eager

```python run
data = [1, 2, 3]
gen = (x * 10 for x in data)   # `data` is looked up NOW
data = [7, 8]
print(list(gen))

mult = 1
gen2 = (x * mult for x in range(3))   # `mult` is looked up LATER, at iteration
mult = 100
print(list(gen2))
```

## The except variable is deleted

```python run
try:
    1 / 0
except ZeroDivisionError as err:
    saved = err                # keep a reference if you need it later
try:
    print(err)
except NameError as e:
    print("NameError:", e)
print(type(saved).__name__)
```

Python deletes `err` at the end of the `except` block to break a reference cycle
(traceback → frame → err).

## Late binding in lambdas, one more time

```python run
callbacks = {name: (lambda: name.upper()) for name in ["a", "b"]}
print(callbacks["a"]())                         # 'B': all share the final `name`
callbacks = {name: (lambda n=name: n.upper()) for name in ["a", "b"]}
print(callbacks["a"]())
```

## Exercise 1: predict the outputs

Replace each `None` in `answers` with the value the expression evaluates to (they are checked
by printing both).

```python exercise id=predict
exprs = ['[] or {}', '"a" and 0', '1 < 2 > 1', '(1 < 2) + (3 < 4)', 'not [] == []']
answers = [None, None, None, None, None]  # TODO
for e, a in zip(exprs, answers):
    print(e, "=>", repr(eval(e)), eval(e) == a and type(eval(e)) is type(a))
```

```text expect id=predict
[] or {} => {} True
"a" and 0 => 0 True
1 < 2 > 1 => True True
(1 < 2) + (3 < 4) => 2 True
not [] == [] => False True
```

```python solution id=predict
exprs = ['[] or {}', '"a" and 0', '1 < 2 > 1', '(1 < 2) + (3 < 4)', 'not [] == []']
answers = [{}, 0, True, 2, False]
for e, a in zip(exprs, answers):
    print(e, "=>", repr(eval(e)), eval(e) == a and type(eval(e)) is type(a))
```

## Exercise 2: fix the class-scope comprehension

`Units.table` should be `{1: 1000, 2: 2000, 3: 3000}` but raises `NameError`. Fix it without
moving `factor` out of the class (hint: make `factor` part of the first iterable, or compute
the table after the class).

```python exercise id=classscope
class Units:
    factor = 1000
    table = {n: n for n in range(1, 4)}  # TODO: should multiply by factor

print(Units.table)
```

```text expect id=classscope
{1: 1000, 2: 2000, 3: 3000}
```

```python solution id=classscope
class Units:
    factor = 1000
    table = {n: n * f for f in [factor] for n in range(1, 4)}

print(Units.table)
```

## Interview check

- **What does `x or default` return when `x` is `0`?**
  > `default`, because `0` is falsy. If 0 is a valid value, use `default if x is None else x`.
- **How does Python evaluate `a < b < c`?**
  > As `a < b and b < c`, evaluating `b` once and short-circuiting.
- **Why can't a comprehension in a class body see class attributes?**
  > Comprehensions have their own function-like scope, and class bodies don't act as enclosing scopes for nested scopes; only the first iterable is evaluated in the class scope.
- **Why does `err` vanish after an except block?**
  > Python implicitly `del`s it to break the cycle between the exception's traceback and the frame.
