---
title: f-strings and the format mini-language
description: Alignment, padding, precision, thousands separators, !r / !s conversions, the = debug specifier and __format__.
minutes: 10
objectives:
  - Format numbers and strings with width, alignment, precision and separators
  - Use !r, the = specifier and nested expressions in f-strings
  - Know what str.format and % formatting still offer
---

## Explain it like I'm 10

An f-string builds text with values dropped in, like filling the blanks on a form. You can also say how each value should look: decimal places, width, left or right alignment, commas in big numbers.

Think of a certificate: "Awarded to ____ for scoring ____ points." An f-string fills the blanks. The format codes tell the printer "two decimal places for the score, and centre the name".

Tiny example: name "widget", count 3, price 4.5 gives "widget: 3 x 4.5 = 13.5". Pi to two places is 3.14. 1234567.891 with commas and two places shows 1,234,567.89. Giving each column a width lines a receipt up neatly. Older styles, the format method and %, still appear in logging and saved templates.

Words to know:
- **f-string**: text starting with f; curly brackets hold values.
- **Format spec**: the code after a colon saying how a value looks.
- **Width / alignment**: space to fill / left, right or centre.
- **Precision**: digits after the decimal point.
- **!r**: the developer view, with quotes on text.
- **= specifier**: shows the expression and its value.
- **__format__**: a class's hook for its own format codes.
- **str.format and %**: older template styles.

## f-strings evaluate expressions

```python run
name, n, price = "widget", 3, 4.5
print(f"{name}: {n} x {price} = {n * price}")
print(f"{name!r} {name!s} {len(name)}")      # !r calls repr()
print(f"{n=}, {price * 2=}")                  # 3.8+: debug form
width = 10
print(f"[{name:>{width}}]")                   # nested expression as width
```

## The format spec: [[fill]align][sign][#][0][width][,][.precision][type]

```python run
pi = 3.14159265
print(f"{pi:.2f} {pi:10.3f}| {pi:<10.1f}| {pi:^10.1f}|")
print(f"{1234567.891:,.2f} {1234567:_}")      # thousands separators
print(f"{0.256:.1%} {1e6:.2e}")
print(f"{42:05d} {42:+d} {-42:+d} {42:x} {42:#x} {42:08b}")
print(f"{'left':<8}|{'right':>8}|{'mid':^8}|{'pad':*^9}|")
print(f"{255:#o} {3.0:g} {3.5:g} {1e-7:g}")
```

| type | meaning |
|---|---|
| `d` `b` `o` `x` `X` | integer bases |
| `f` `e` `g` `%` | float fixed / scientific / general / percent |
| `s` | string (default) |
| `,` `_` | grouping separators |

## Tables with alignment

```python run
rows = [("apple", 3, 0.5), ("watermelon", 1, 3.25)]
print(f"{'item':<12}{'qty':>4}{'price':>8}")
for item, qty, price in rows:
    print(f"{item:<12}{qty:>4}{price:>8.2f}")
```

## Dates and custom __format__

Format specs are forwarded to the object's `__format__`, which is how `datetime` accepts strftime
codes inside an f-string.

```python run
from datetime import date
d = date(2024, 3, 9)
print(f"{d:%Y-%m-%d} {d:%d %b %Y}")

class Money:
    def __init__(self, cents): self.cents = cents
    def __format__(self, spec):
        if spec == "short":
            return f"${self.cents / 100:.0f}"
        return f"${self.cents / 100:.2f}"

m = Money(123456)
print(f"{m} {m:short}")
```

## str.format and %-formatting

Still common in logging (`%s` is lazy) and templates stored as data.

```python run
tpl = "{0} is {1} years; {name} again"
print(tpl.format("Ann", 30, name="Ann"))
print("{:>6.1f}|{:<4}|".format(3.14159, "ab"))
print("%s scored %d (%.1f%%)" % ("Bo", 42, 87.456))
print("{a[0]} {b.real}".format(a=[9], b=3 + 4j))
```

## Exercise 1: aligned receipt

Print each line as item left-aligned in 10 columns, quantity right-aligned in 3, and total
(`qty*price`) right-aligned in 8 with 2 decimals; then a `TOTAL` line.

```python exercise id=receipt
items = [("pen", 12, 1.5), ("notebook", 2, 4.25), ("bag", 1, 19.0)]
# TODO
```

```text expect id=receipt
pen        12   18.00
notebook    2    8.50
bag         1   19.00
TOTAL          45.50
```

```python solution id=receipt
items = [("pen", 12, 1.5), ("notebook", 2, 4.25), ("bag", 1, 19.0)]
total = 0
for name, qty, price in items:
    line = qty * price
    total += line
    print(f"{name:<10}{qty:>3}{line:>8.2f}")
print(f"{'TOTAL':<10}{'':>3}{total:>8.2f}")
```

## Exercise 2: human-readable bytes

Format a byte count with binary units (KiB, MiB, GiB), one decimal place, e.g. `1.5 KiB`.
Bytes below 1024 print as `N B`.

```python exercise id=humanbytes
def human(n):
    # TODO
    return str(n)

for n in [512, 1536, 5_242_880, 3_221_225_472]:
    print(human(n))
```

```text expect id=humanbytes
512 B
1.5 KiB
5.0 MiB
3.0 GiB
```

```python solution id=humanbytes
def human(n):
    if n < 1024:
        return f"{n} B"
    for unit in ["KiB", "MiB", "GiB", "TiB"]:
        n /= 1024
        if n < 1024:
            return f"{n:.1f} {unit}"
    return f"{n:.1f} PiB"

for n in [512, 1536, 5_242_880, 3_221_225_472]:
    print(human(n))
```

## Interview check

- **How do f-strings differ from `str.format`?**
  > f-strings are evaluated at definition time as expressions, are faster, and support `=`. `str.format` works on templates stored as data and lets you reuse one template with different values.
- **What does `{x!r}` do?**
  > Applies `repr()` before formatting, so strings show their quotes and escapes; `!s` and `!a` call `str()` and `ascii()`.
- **How does `f"{d:%Y}"` work for a date?**
  > The spec string is passed to `d.__format__`, which `datetime` implements via `strftime`. Any class can define `__format__` to accept custom specs.
- **Why do logging calls use `%s` instead of f-strings?**
  > `logger.debug("x=%s", x)` defers formatting until the record is actually emitted, so disabled levels cost nothing; f-strings format eagerly.
- **How do you print a float with two decimals and thousands separators?**
  > `f"{value:,.2f}"`.
