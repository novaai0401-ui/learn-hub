---
title: dtypes, casting and type promotion
description: The dtype hierarchy, astype and casting rules, integer overflow, and the NumPy 2 (NEP 50) promotion rules for Python scalars.
minutes: 14
objectives:
  - Choose dtypes deliberately and know their ranges
  - Predict the result dtype of mixed operations under NEP 50
  - Use astype and np.can_cast safely
---

## Explain it like I'm 10

A **dtype** ("data type") is the label on a box saying what fits inside: "small whole numbers only", "decimals", "true/false". A box labelled `int8` can only hold whole numbers from -128 to 127, like a car odometer with only a few digits: drive past the top and it **rolls over** back to the start. That is called **overflow**.

**Casting** means moving things into a different kind of box: pouring 3.7 into a whole-numbers box keeps just 3.

**Promotion** is what happens when two different boxes are combined: NumPy picks a box big enough for both. Tiny example: an `int8` holding 100 plus an `int16` holding 1000 gives an `int16` result 1100, because int16 is the bigger box.

**NEP 50** is just the name of NumPy 2's rulebook for that choice when one side is a plain Python number like `2`.

## The dtype is the interpretation of bytes

| Kind | dtypes | Notes |
|---|---|---|
| bool | `bool` | 1 byte per value |
| signed int | `int8 int16 int32 int64` | wraps around on overflow, no error |
| unsigned | `uint8 ... uint64` | images are usually `uint8` |
| float | `float16 float32 float64` | IEEE 754 |
| complex | `complex64 complex128` | two floats |
| datetime | `datetime64[unit]`, `timedelta64[unit]` | int64 count of units |
| string | `<U5` (fixed UTF-32), `S5` bytes, `StringDType()` (NumPy 2, variable length) | |
| object | `object` | pointers to Python objects: slow, avoid |

`np.iinfo(np.int8)` and `np.finfo(np.float32)` give ranges and precision.

```python run
import numpy as np

print(np.iinfo(np.int8).min, np.iinfo(np.int8).max)
print(np.finfo(np.float32).eps, np.finfo(np.float64).eps)

x = np.array([120, 127], dtype=np.int8)
print(x + np.int8(10))                 # silently wraps around
print(np.array([3.7, -3.7]).astype(np.int64))   # truncates toward zero
print(np.array(["1", "22"]).astype(np.int64) * 2)
print(np.can_cast(np.int64, np.float64), np.can_cast(np.float64, np.int64))
print(np.can_cast(np.int64, np.float64, casting="safe"), np.can_cast(np.int64, np.int32, casting="same_kind"))
```

Casting levels for `np.can_cast` and `casting=` arguments: `no` < `equiv` < `safe` (never loses
information) < `same_kind` (float64 to float32 allowed, float to int not) < `unsafe` (anything, what
`astype` does by default). In-place operations use `same_kind`, which is why `int_array += 1.5` raises
`UFuncTypeError`.

## Promotion between arrays

When two arrays meet, NumPy finds the smallest dtype that can hold both: `np.result_type`.
`int8` and `uint8` promote to `int16`; `int64` and `float32` promote to `float64`;
`int64` and `uint64` promote to `float64` (no integer type holds both ranges).

## NEP 50: Python scalars are "weak" (NumPy 2.0)

NumPy 1.x looked at the *value* of a scalar to choose the result type. NumPy 2 adopted NEP 50:
a **Python** `int`/`float`/`complex` is weak and adopts the array's dtype; a **NumPy** scalar such as
`np.float64(3)` is strong and participates like an array.

| Expression | NumPy 1.x | NumPy 2.x |
|---|---|---|
| `np.float32(3) + 3.0` | float64 | **float32** |
| `np.array([3], np.float32) + np.float64(3)` | float32 | **float64** |
| `np.uint8(200) + 100` | int64-ish value 300 | **uint8, wraps to 44** (with an overflow warning) |
| `np.array([1], np.uint8) + 300` | int16 | **OverflowError**: 300 does not fit uint8 |

```python run
import numpy as np

print((np.float32(3) + 3.0).dtype)
print((np.array([3], dtype=np.float32) + np.float64(3)).dtype)
print((np.array([1, 2], dtype=np.int8) + 1).dtype)
print(np.result_type(np.int8, np.uint8), np.result_type(np.int64, np.uint64))
try:
    np.array([1], dtype=np.uint8) + 300
except OverflowError as e:
    print("OverflowError:", e)
```

> Fixes for NEP 50 surprises: cast explicitly (`x.astype(np.int64) + 300`) or convert NumPy scalars to
> Python with `.item()` / `float()` when you want weak behaviour.

## Exercise: safe sum of uint8 pixels

`img` holds `uint8` pixel values. Print the naive `img.sum(dtype=np.uint8)` (which wraps), then the
correct total using a wider accumulator, then the mean as a Python float rounded to 2 places.

```python exercise id=pixels
import numpy as np

img = np.array([[200, 250], [100, 255]], dtype=np.uint8)
# TODO: wrapped sum, correct sum, mean rounded to 2
```

```text expect id=pixels
37
805
201.25
```

```python solution id=pixels
import numpy as np

img = np.array([[200, 250], [100, 255]], dtype=np.uint8)
print(int(img.sum(dtype=np.uint8)))
print(int(img.sum(dtype=np.int64)))
print(round(float(img.mean()), 2))
```

By hand: true total 805; `805 mod 256 = 37`; mean `805/4 = 201.25`. Note `img.sum()` with no dtype
already widens small ints to the platform integer, and `mean` accumulates in float64.

## Exercise: predict promotion

Print the dtype names (`.dtype.name`) of: `np.int16(1) + 1`, `np.array([1], np.int16) + np.int32(1)`,
`np.array([1.0], np.float32) * 2`, `np.array([1], np.int64) / 2`, one per line.

```python exercise id=promote
import numpy as np
# TODO
```

```text expect id=promote
int16
int32
float32
float64
```

```python solution id=promote
import numpy as np
print((np.int16(1) + 1).dtype.name)
print((np.array([1], np.int16) + np.int32(1)).dtype.name)
print((np.array([1.0], np.float32) * 2).dtype.name)
print((np.array([1], np.int64) / 2).dtype.name)
```

## Interview check

**Q: What happens on integer overflow in NumPy?**
> Array arithmetic wraps around silently (two's complement); scalar NumPy arithmetic may emit a
> RuntimeWarning. Use a wider dtype or check `np.iinfo` bounds.

**Q: What is NEP 50?**
> NumPy 2's promotion rule: Python scalars are weakly typed and take the array's dtype, so
> `float32_array * 2.0` stays float32; NumPy scalars are strongly typed. The value of a scalar no longer
> affects the result dtype; an out-of-range Python int raises OverflowError.

**Q: Why does `a += 0.5` fail when `a` is int64?**
> In-place ufuncs use `casting="same_kind"`; float64 to int64 is not same-kind, so UFuncTypeError.
> `a = a + 0.5` creates a new float array instead.

**Q: Why avoid object dtype?**
> Each element is a pointer to a Python object, so operations fall back to Python-level loops; you lose
> speed, memory density and vectorisation.

**Q: What does `/` return for integer arrays?**
> True division always returns float64 for ints. Use `//` for floor division in the integer dtype.
