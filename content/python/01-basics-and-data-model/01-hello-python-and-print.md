---
title: Hello, Python and print()
description: How Python runs your code, what print() really does, and the variable model.
minutes: 8
objectives:
  - Run a Python program and read its output
  - Use print() with sep, end and multiple arguments
  - Understand that variables are names bound to objects
---

## Python runs top to bottom

Python is an interpreted, dynamically typed language. The interpreter compiles your source into
bytecode and executes it statement by statement. There is no `main` function requirement: the
first line runs first.

```python run
print("Hello, Python")
x = 40
x = x + 2
print("x is", x)
```

## print() is a function with keyword arguments

`print` takes any number of positional arguments, converts each with `str()`, joins them with
`sep` (default a space) and finishes with `end` (default a newline).

```python run
print("a", "b", "c")
print("a", "b", "c", sep="-")
print("no newline", end=" | ")
print("same line")
print(1, 2.5, True, None)
```

> **Pitfall:** `print` returns `None`. `x = print("hi")` leaves `x` as `None`, which surprises
> people coming from languages where output functions return the string.

## Variables are names, not boxes

In Python a variable is a **name bound to an object**. Assignment never copies the object; it
makes another name point at the same thing. We will see why this matters in the mutability lesson.

```python run
a = [1, 2, 3]
b = a          # b is another name for the same list
b.append(4)
print(a)       # [1, 2, 3, 4]
print(a is b)  # True: same object
```

## Exercise: format a receipt line

Print three lines exactly as shown in the expected output. Use `sep` and `end` rather than
building strings by hand.

```python exercise id=receipt
item = "coffee"
qty = 2
price = 3.5
# TODO: print "coffee x 2" on one line
# TODO: print "total:" and 7.0 separated by a single space
# TODO: print "thanks" followed by "!" with no space, using end
```

```text expect id=receipt
coffee x 2
total: 7.0
thanks!
```

```python solution id=receipt
item = "coffee"
qty = 2
price = 3.5
print(item, "x", qty)
print("total:", qty * price)
print("thanks", end="!\n")
```

## Interview check

- **Is Python compiled or interpreted?**
  > Both, in a sense: CPython compiles source to bytecode (`.pyc`) and then interprets that bytecode on a virtual machine. There is no ahead-of-time native compilation in the default implementation.
- **What does `print` return?**
  > `None`. It is called for its side effect of writing to `sys.stdout`.
- **What is the difference between `print("a", "b")` and `print("a" + "b")`?**
  > The first passes two arguments and joins them with `sep` (a space): `a b`. The second concatenates first and prints one argument: `ab`.
- **Is a Python variable a container for a value?**
  > No. It is a name bound to an object in memory. Rebinding the name does not change the object; mutating the object is visible through every name bound to it.
