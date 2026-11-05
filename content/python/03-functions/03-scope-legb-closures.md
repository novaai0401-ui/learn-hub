---
title: Scope (LEGB), global/nonlocal and closures
description: How Python resolves names, why assignment makes a variable local, and how closures capture variables.
minutes: 14
objectives:
  - Apply the LEGB rule to predict which binding a name refers to
  - Use nonlocal and global correctly and know why they are rare
  - Build closures and inspect the captured cells
---

## Explain it like I'm 10

When code uses a name, Python must work out which one you mean. It looks in a fixed order: the current function, then the function around it, then the whole file, then Python's built-ins. A closure is a function that remembers names from where it was made.

Think of finding a pencil: your own desk first, then your group's table, then the classroom cupboard, then the school supply room. You use the first pencil you find.

Tiny example: a counter maker sets count to 0 and builds an "add one" helper. Calling it gives 1, 2, 3, because it remembers its own count. A second counter starts again at 1.

Where the picture stops working: if a function assigns a name anywhere inside it, that name counts as "on my desk" for the whole function, even earlier lines. And a closure remembers the variable itself, not a frozen copy, so it sees later changes.

Words to know:
- **Scope**: where a name can be seen.
- **LEGB**: Local, Enclosing, Global, Built-in.
- **global / nonlocal**: "this name belongs to the file / to the function around me".
- **Closure**: a function carrying names from where it was made.
- **Cell**: the hidden box holding a remembered variable.
- **Late binding**: the value is read when the function runs.

## LEGB: Local → Enclosing → Global → Builtins

When Python sees a name, it searches the **L**ocal function scope, then **E**nclosing function
scopes, then the module **G**lobal scope, then **B**uiltins.

```python run
x = "global"

def outer():
    x = "enclosing"
    def inner():
        x = "local"
        print(x)
    inner()
    print(x)

outer()
print(x)
print(len)          # found in builtins
len = 5             # shadows the builtin in this module
print(len)
del len
print(len([1, 2]))  # builtin visible again
```

## Assignment makes a name local for the whole function

Scope is decided at compile time. If a function assigns to a name anywhere in its body, that name
is local **everywhere** in the function, even before the assignment.

```python run
counter = 0

def read_only():
    print(counter)      # fine: reads global

def broken():
    try:
        print(counter)  # UnboundLocalError: counter is local because of the line below
    except UnboundLocalError as e:
        print("UnboundLocalError:", e)
    counter = 1

read_only()
broken()
```

## global and nonlocal

`global` binds a name to the module scope; `nonlocal` binds to the nearest enclosing function
scope. Both are usually a smell; prefer returning values or using a class/closure.

```python run
total = 0
def add(n):
    global total
    total += n

add(5); add(7)
print(total)

def make_counter():
    count = 0
    def inc():
        nonlocal count
        count += 1
        return count
    return inc

c = make_counter()
print(c(), c(), c())
d = make_counter()      # independent state
print(d())
```

Note that **mutating** a mutable object does not need `nonlocal`; only **rebinding** does.

```python run
def make_acc():
    items = []
    def push(x):
        items.append(x)    # mutation, no nonlocal needed
        return items
    return push

p = make_acc()
p(1); print(p(2))
```

## Closures capture variables, not values

A closure keeps a reference to the enclosing **variable** (a cell). If the variable changes later,
the closure sees the new value. This is the late-binding gotcha.

```python run
def make_multipliers():
    return [lambda x: x * i for i in range(3)]

print([f(10) for f in make_multipliers()])      # [20, 20, 20] — all see final i

def make_multipliers_fixed():
    return [lambda x, i=i: x * i for i in range(3)]   # default captures value now

print([f(10) for f in make_multipliers_fixed()])

def outer():
    v = 1
    def show(): return v
    v = 2
    return show
print(outer()())                   # 2: reads v when called
```

You can inspect what a closure captured via `f.__closure__`.

```python run
def adder(n):
    def add(x):
        return x + n
    return add

add5 = adder(5)
print(add5(10))
print([c.cell_contents for c in add5.__closure__])
print(add5.__code__.co_freevars)
```

## Exercise 1: predict LEGB

Fill in the two prints so the output matches, without changing anything else.

```python exercise id=legb
name = "module"

def outer():
    name = "outer"
    def inner():
        print(name)       # which name?
    inner()

def rebinder():
    global name
    name = "changed"

outer()
rebinder()
# TODO: print the module-level name
```

```text expect id=legb
outer
changed
```

```python solution id=legb
name = "module"

def outer():
    name = "outer"
    def inner():
        print(name)
    inner()

def rebinder():
    global name
    name = "changed"

outer()
rebinder()
print(name)
```

## Exercise 2: running average closure

`make_averager()` returns a function that accepts a number and returns the running mean of all
numbers seen so far. Use `nonlocal`, not a list.

```python exercise id=averager
def make_averager():
    total = 0
    count = 0
    def avg(x):
        # TODO
        return 0
    return avg

a = make_averager()
print(a(10))
print(a(20))
print(a(0))
```

```text expect id=averager
10.0
15.0
10.0
```

```python solution id=averager
def make_averager():
    total = 0
    count = 0
    def avg(x):
        nonlocal total, count
        total += x
        count += 1
        return total / count
    return avg

a = make_averager()
print(a(10))
print(a(20))
print(a(0))
```

## Exercise 3: fix the late-binding loop

Make each function in `handlers` print its own index.

```python exercise id=latebind
handlers = []
for i in range(3):
    handlers.append(lambda: print(i))   # TODO: capture i per iteration
for h in handlers:
    h()
```

```text expect id=latebind
0
1
2
```

```python solution id=latebind
handlers = []
for i in range(3):
    handlers.append(lambda i=i: print(i))
for h in handlers:
    h()
```

## Interview check

- **What is the LEGB rule?**
  > Name resolution order: Local, Enclosing (nested function scopes), Global (module), Builtins. The first match wins.
- **Why does reading a global then assigning to it in a function raise `UnboundLocalError`?**
  > Scope is determined at compile time; any assignment makes the name local for the entire function body, so the earlier read refers to an unassigned local.
- **What is a closure?**
  > A function object that remembers variables from its enclosing scope even after that scope has finished executing. The variables live in cell objects referenced by `__closure__`.
- **Difference between `global` and `nonlocal`?**
  > `global` rebinds a module-level name; `nonlocal` rebinds a name in the nearest enclosing *function* scope (it cannot reach module scope).
- **Why do lambdas in a loop all see the last value?**
  > Closures capture the variable, not its value at creation time; by the time they run, the loop variable holds its final value. Bind it eagerly with a default argument or `functools.partial`.
