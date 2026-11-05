---
title: NumPy 2.x changes
description: What changed in NumPy 2.0 and later, verified against the official migration guide - NEP 50 promotion, scalar repr, removed aliases, the copy keyword, default int on Windows, numpy.strings and StringDType, and how to migrate with Ruff NPY201.
minutes: 12
objectives:
  - List the NumPy 2 breaking changes an interviewer expects you to know
  - Migrate 1.x code safely
  - Read NumPy 2 scalar reprs without confusion
---

## Explain it like I'm 10

When a game gets a big update (version 2), some old cheat codes stop working and a few rules change. NumPy 2.0
(released June 2024) was such an update: it renamed some things, removed duplicate names, and changed how it
decides the type of a result. Code from the old version mostly still works, but a few lines need fixing.

Tiny example: old code `np.float_` must now be written `np.float64`; old `np.NaN` is now only `np.nan`.

Words used below: **alias** = a second name for the same thing; **repr** = how Python prints an object when you
just type its name; **deprecated** = still works but will be removed; **ABI** = the binary contract compiled
extensions rely on (why packages had to rebuild for NumPy 2).

## The headline changes

| Change | Before (1.x) | NumPy 2 |
|---|---|---|
| Promotion (NEP 50) | scalar *values* chose the dtype | Python scalars are weak: `np.float32(3) + 3.0` is float32 |
| Scalar repr (NEP 51) | `3.0` | `np.float64(3.0)` (print/str still shows `3.0`) |
| Removed aliases | `np.float_`, `np.complex_`, `np.string_`, `np.unicode_`, `np.NaN`, `np.Inf`, `np.PINF`, `np.alltrue`, `np.product`, `np.round_`, `np.cast`, `np.asfarray` | `np.float64`, `np.complex128`, `np.bytes_`, `np.str_`, `np.nan`, `np.inf`, `np.all`, `np.prod`, `np.round`, `np.asarray` |
| `copy=False` | "copy if needed" | "never copy, else ValueError"; use `np.asarray` |
| Default integer on 64-bit Windows | int32 (C long) | int64 (`intp`) |
| `np.core` | public | renamed to private `np._core` |
| Strings | `np.char` | `numpy.strings` ufuncs, plus variable-length `np.dtypes.StringDType()` |
| Deprecated in 2.0 | | `np.in1d` -> `np.isin`, `np.trapz` -> `np.trapezoid` (both **removed in 2.4**), `np.row_stack` -> `np.vstack` |
| ndarray methods removed | `arr.ptp()`, `arr.newbyteorder()` | `np.ptp(arr)`, `arr.view(arr.dtype.newbyteorder())` |

Automated migration: Ruff rule `NPY201` (`ruff check --select NPY201 --fix`) rewrites most of these.

```python run
import numpy as np

x = np.float64(3.0)
print(repr(x), str(x))                         # repr shows the type, str does not
print(repr(x.item()), [float(v) for v in np.array([1.5, 2.5])])
print(hasattr(np, "float_"), hasattr(np, "NaN"), hasattr(np, "float64"))
print((np.float32(3) + 3.0).dtype)
print(np.strings.upper(np.array(["ab", "cd"])))
s = np.array(["short", "a much longer string"], dtype=np.dtypes.StringDType())
print(s.dtype, np.strings.str_len(s))
```

When printing lists of NumPy scalars in NumPy 2 you get `[np.float64(1.5), ...]`. That is why every cell in
this track converts with `.tolist()`, `float()` or `int()` before printing.

## Later 2.x releases (high level)

Checked against the official release notes:

| Release | Headline items |
|---|---|
| 2.1 (Aug 2024) | Python 3.10-3.13; **preliminary** support for free-threaded CPython 3.13 (read-only sharing is safe, mutating one array from several threads is not); `np.unstack` (inverse of `np.stack`); array API standard 2023.12 |
| 2.2 (Dec 2024) | new gufuncs `np.matvec` and `np.vecmat`; better free-threaded scaling; more consistent StringDType promotion; `bool(np.array([]))` now **raises** (use `arr.size > 0`) |
| 2.3 (Jun 2025) | Python 3.11-3.13 (3.10 dropped); `np.strings.slice`; `out=...` forces an array result; opt-in OpenMP `sort`/`argsort`; removals such as `np.tostring` (use `tobytes`) and the `np.compat` package |
| 2.4 (Dec 2025) | `np.in1d` and `np.trapz` **removed**; `percentile(interpolation=)` and `reshape(newshape=)` removed; converting an `ndim > 0` array to a scalar raises `TypeError`; `np.sum(generator)` raises; `astype(casting="same_value")` |

When an interviewer asks about "latest", give this list, then: pin the version, read its release notes, and run the
tests with `-W error::DeprecationWarning`.

## Exercise: migrate a snippet

The function below uses removed NumPy 1.x names. Fix it so it runs on NumPy 2 and prints the same values.

```python exercise id=migrate
import numpy as np

# NumPy 1.x code: np.float_, np.NaN, np.product and np.alltrue were removed in 2.0.
# TODO: replace each removed name so this runs on NumPy 2.
def stats(xs):
    a = np.array(xs, dtype=np.float_)
    a[a < 0] = np.NaN
    ok = ~np.isnan(a)
    return [float(np.product(a[ok])), bool(np.alltrue(a[ok] > 0)), float(np.nanmean(a))]

print(stats([1.5, -1.0, 2.0, 2.5]))
```

```text expect id=migrate
[7.5, True, 2.0]
```

```python solution id=migrate
import numpy as np

def stats(xs):
    a = np.array(xs, dtype=np.float64)
    a[a < 0] = np.nan
    ok = ~np.isnan(a)
    return [float(np.prod(a[ok])), bool(np.all(a[ok] > 0)), float(np.nanmean(a))]

print(stats([1.5, -1.0, 2.0, 2.5]))
```

The starter fails with `AttributeError` on NumPy 2, which is the point. By hand: the -1 becomes NaN, the
product of 1.5, 2 and 2.5 is 7.5, and the NaN-aware mean is 6 / 3 = 2.0.

## Interview check

**Q: What is NEP 50 in one sentence?**
> Result dtypes depend only on dtypes, with Python scalars weak: `float32_arr + 1.0` stays float32 and out-of-range Python ints raise.

**Q: Why does NumPy 2 print `np.float64(3.0)`?**
> NEP 51 made scalar reprs show their type to avoid confusing NumPy scalars with Python floats; `str()`/`print` are unchanged.

**Q: How do you migrate a codebase to NumPy 2?**
> Run Ruff `NPY201`, replace `copy=False` with `np.asarray`, check promotion-sensitive arithmetic (float32, uint8),
> rebuild compiled extensions against NumPy 2 (the ABI changed), and run tests with warnings as errors.

**Q: Default integer change?**
> On 64-bit Windows the default int is now int64, matching Linux/macOS; code relying on int32 there changes.

**Q: What is StringDType?**
> A NumPy 2 variable-length UTF-8 string dtype (unlike fixed-width `<U`), used with the `numpy.strings` ufuncs.
