---
title: "Numbers: int, float and arithmetic"
description: Arbitrary-precision ints, IEEE floats, the division operators and the Decimal/Fraction escape hatches.
minutes: 12
objectives:
  - Distinguish int, float, complex, bool
  - Use /, //, %, ** and divmod correctly, including with negatives
  - Explain float representation error and when to use Decimal
---

## Explain it like I'm 10

Computers store whole numbers (like 7) and decimal numbers (like 7.5) in different ways, and each has its own surprises. Knowing them stops your sums from going quietly wrong.

Whole numbers are like counting marbles: you can always add one more, however many you have. Decimals are like a ruler with tiny tick marks: some lengths fall between ticks, so the computer rounds to the nearest one.

Tiny example: share 7 sweets between 2 friends. Each gets 3 and 1 is left over, and Python can give you both parts at once. But adding 0.1 and 0.2 lands a hair away from 0.3, so asking "exactly 0.3?" says no.

Where the picture stops working: the computer's ticks are halves, quarters and eighths (binary), not tenths, which is why 0.1 is never exactly on a tick.

Words to know:
- **int**: a whole number that can grow as big as needed.
- **float**: a decimal number, stored approximately.
- **bool**: True or False, which act like 1 and 0.
- **Floor division (//)**: divide and round down.
- **Modulo (%)**: the leftover after dividing.
- **divmod**: gives both at once.
- **Decimal / Fraction**: exact decimals (good for money) / exact fractions.
- **Rounding to even**: exact halves round to the even neighbour.

## Integers never overflow

Python `int` has arbitrary precision. `2 ** 100` is just a bigger integer, not an overflow or a
float. `bool` is a subclass of `int` (`True == 1`).

```python run
print(2 ** 100)
print(type(2 ** 100).__name__)
print(True + True)          # bools are ints
print(isinstance(True, int))
print(10 / 4, 10 // 4, 10 % 4)   # true division always returns float
print(divmod(17, 5))
```

## Floor division and modulo with negatives

Python's `//` rounds **toward negative infinity** and `%` always has the sign of the divisor.
This differs from C/Java/JavaScript, where truncation is toward zero.

```python run
print(-7 // 2)    # -4, not -3
print(-7 % 2)     # 1, not -1
print(7 // -2)    # -4
print(7 % -2)     # -1
# invariant: a == (a // b) * b + a % b
a, b = -7, 2
print(a == (a // b) * b + a % b)
```

## Floats are binary fractions

`float` is an IEEE-754 double. `0.1` cannot be represented exactly, so sums drift.

```python run
print(0.1 + 0.2)
print(0.1 + 0.2 == 0.3)
import math
print(math.isclose(0.1 + 0.2, 0.3))
print(round(2.675, 2))          # 2.67, because 2.675 is stored slightly below
print(round(0.5), round(1.5), round(2.5))  # banker's rounding: to even
```

For money, use `decimal.Decimal` built from **strings**; for exact ratios, `fractions.Fraction`.

```python run
from decimal import Decimal
from fractions import Fraction
print(Decimal("0.1") + Decimal("0.2"))
print(Decimal(0.1))                 # the float's true value leaks in
print(Fraction(1, 3) + Fraction(1, 6))
```

## Useful numeric builtins

```python run
print(abs(-3), max(1, 9, 4), min([3, 1, 2]), sum([1, 2, 3]))
print(int("42"), float("1.5"), int(3.99), int(-3.99))   # int() truncates toward zero
print(int("ff", 16), bin(10), hex(255), oct(8))
print(1_000_000)   # underscores for readability
print(7 / 2, 7.0 // 2)   # // on floats returns a float
```

## Exercise 1: time conversion

Convert a number of seconds into `h:mm:ss`. Use `divmod` twice. Format minutes and seconds
with two digits (hint: `f"{m:02d}"`).

```python exercise id=hms
def hms(seconds):
    # TODO: return a string like "1:05:09"
    return ""

print(hms(3909))
print(hms(59))
print(hms(3600))
```

```text expect id=hms
1:05:09
0:00:59
1:00:00
```

```python solution id=hms
def hms(seconds):
    h, rem = divmod(seconds, 3600)
    m, s = divmod(rem, 60)
    return f"{h}:{m:02d}:{s:02d}"

print(hms(3909))
print(hms(59))
print(hms(3600))
```

## Exercise 2: money the right way

Sum three prices given as strings so the result is exactly `0.30`, then print whether the float
version equals `0.3`.

```python exercise id=money
from decimal import Decimal
prices = ["0.10", "0.10", "0.10"]
# TODO: total_exact should be a Decimal sum of prices
total_exact = None
# TODO: total_float should be the float sum of the same values
total_float = 0.0
print(total_exact)
print(total_float == 0.3)
```

```text expect id=money
0.30
False
```

```python solution id=money
from decimal import Decimal
prices = ["0.10", "0.10", "0.10"]
total_exact = sum(Decimal(p) for p in prices)
total_float = sum(float(p) for p in prices)
print(total_exact)
print(total_float == 0.3)
```

## Interview check

- **What does `-7 // 2` return and why?**
  > `-4`. Python floors toward negative infinity so that `a == (a // b) * b + a % b` holds with `a % b` taking the divisor's sign. C-family languages truncate toward zero and would give `-3`.
- **Why is `0.1 + 0.2 != 0.3`?**
  > Floats are binary fractions; 0.1 and 0.2 have no exact binary representation, and the rounding errors do not cancel. Compare with `math.isclose` or use `Decimal` built from strings.
- **Why does `round(2.5)` give 2?**
  > Python uses round-half-to-even (banker's rounding), which avoids systematic upward bias when summing many rounded values.
- **Can a Python int overflow?**
  > No. `int` is arbitrary precision; it grows as needed. The cost is that large-int arithmetic is slower than fixed-width machine ints.
- **Is `True` an `int`?**
  > Yes, `bool` subclasses `int`; `True + True == 2` and `sum([True, False, True]) == 2`, which is a handy way to count matches.
