---
title: dtypes, nullable types and Arrow
description: pandas dtypes in depth - NumPy-backed, nullable extension dtypes (Int64, Float64, boolean, string), the pandas 3 default str dtype, PyArrow-backed dtypes, astype, to_numeric and convert_dtypes, and memory use per dtype.
minutes: 15
objectives:
  - Pick the right dtype per column and convert safely
  - Explain nullable dtypes and pd.NA
  - Explain what pandas 3 changed for strings and when Arrow dtypes help
---

## Explain it like I'm 10

Every column in a table has a **dtype**, a label saying what kind of thing lives there. Old pandas had a problem:
a column of whole numbers could not have an empty box, so it secretly turned into decimals. **Nullable** dtypes
(written with a capital letter, like `Int64`) are whole-number columns that are allowed empty boxes.

Text columns used to be stored as a pile of separate Python objects (`object`). pandas 3 gives text its own real
type, `str`. **Arrow** is a shared, very compact way to store columns that many tools (Polars, Spark, DuckDB)
understand, like a universal plug.

Tiny example: `pd.Series([1, None])` becomes `1.0, NaN` (float), but `pd.Series([1, None], dtype="Int64")` stays
`1, <NA>`.

Words used below: **extension dtype** = a dtype implemented by pandas rather than NumPy; **astype** = convert a
column to another dtype; **coerce** = turn bad values into missing instead of failing.

## The dtype families

| Family | Examples | Missing | Notes |
|---|---|---|---|
| NumPy | `int64`, `float64`, `bool`, `datetime64[ns]`, `object` | NaN / NaT | classic; int and bool cannot hold missing |
| Nullable extension | `Int8..Int64`, `UInt*`, `Float32/64`, `boolean`, `string` | `pd.NA` | a values array plus a boolean mask |
| Default string (pandas 3) | `str` | NaN | PyArrow-backed if pyarrow installed, else Python objects |
| Categorical | `category` | NaN | codes + categories |
| PyArrow | `int64[pyarrow]`, `string[pyarrow]`, `timestamp[us][pyarrow]`, lists, structs | `pd.NA` | `pd.ArrowDtype`, zero-copy interchange |

```python run
import pandas as pd

a = pd.Series([1, None, 3])
b = pd.Series([1, None, 3], dtype="Int64")
print(a.dtype, b.dtype, b.isna().tolist())
print((b * 2).tolist(), b.sum(), b.dtype == "Int64")
flags = pd.Series([True, None, False], dtype="boolean")
print(flags.tolist(), flags.any(), flags.all())
s = pd.Series(["a", None, "c"], dtype="string")
print(s.str.upper().tolist(), s.dtype)
```

Nullable integer arrays store values plus a mask, so `Int64` with missing values uses 9 bytes per element versus
8 for `float64`, but keeps exact integers (float64 loses precision above 2^53, which matters for IDs).

## Converting

```python run
import pandas as pd

raw = pd.DataFrame({"qty": ["1", "2", "x", None], "price": ["1.5", "2", "3.25", "4"], "ok": ["yes", "no", "yes", "no"]})
qty = pd.to_numeric(raw["qty"], errors="coerce")        # "x" -> NaN
print(qty.tolist())
print(raw["price"].astype("float64").sum())
print(raw["ok"].map({"yes": True, "no": False}).tolist())
print(qty.astype("Int64").tolist())
conv = pd.DataFrame({"n": [1.0, 2.0, None]}).convert_dtypes()
print(conv["n"].dtype)                                    # float with integer values -> Int64
```

## pandas 3: the default str dtype

pandas 3.0 (January 2026) infers string columns as the new `str` dtype instead of `object`. What changes:

```python
# pandas 3.x (static: the browser runs pandas 2.2, where these show object)
pd.Series(["a", "b"]).dtype           # <StringDtype(na_value=nan)>, printed as: str
pd.Series(["a", None])                # missing is NaN, not None
s = pd.Series(["a", "b"]); s[0] = 1   # TypeError: the str dtype only holds strings or missing
df.select_dtypes(include="object")    # no longer finds string columns; use include="str" / ["object", "string"]
if df["name"].dtype == object: ...    # this check now silently fails
```

It is backed by PyArrow when installed (fast vectorised string kernels, compact memory), otherwise by Python
objects. In pandas 2.x you could opt in with `pd.options.future.infer_string = True`.

## Arrow-backed dtypes

```python
# static: needs pyarrow
df = pd.read_parquet("events.parquet", dtype_backend="pyarrow")      # every column ArrowDtype
df = pd.read_csv("events.csv", engine="pyarrow", dtype_backend="pyarrow")
pd.Series([1, 2, None], dtype="int64[pyarrow]")
pd.Series([[1, 2], [3]], dtype=pd.ArrowDtype(pa.list_(pa.int64()))).list.len()
```

Benefits: true missing values for every type, nested types (list, struct) with `.list` / `.struct` accessors,
faster CSV and Parquet I/O, and zero-copy hand-off to Polars, DuckDB or Spark. Costs: some operations still
convert to NumPy, and mixing backends in one frame can cause conversions.

## Exercise: fix the types

Convert `df` so `id` is nullable `Int64` (bad values become missing), `amount` is float64, and `paid` is nullable
`boolean` from "Y"/"N". Print `id` and `paid` as lists and the total amount for paid rows.

```python exercise id=fixtypes
import pandas as pd

df = pd.DataFrame({"id": ["101", "102", "n/a", "104"],
                   "amount": ["10.5", "20", "7.25", "3"],
                   "paid": ["Y", "N", None, "Y"]})
# TODO
```

```text expect id=fixtypes
[101, 102, <NA>, 104]
[True, False, <NA>, True]
13.5
```

```python solution id=fixtypes
import pandas as pd

df = pd.DataFrame({"id": ["101", "102", "n/a", "104"],
                   "amount": ["10.5", "20", "7.25", "3"],
                   "paid": ["Y", "N", None, "Y"]})
df["id"] = pd.to_numeric(df["id"], errors="coerce").astype("Int64")
df["amount"] = df["amount"].astype("float64")
df["paid"] = df["paid"].map({"Y": True, "N": False}).astype("boolean")
print(df["id"].tolist())
print(df["paid"].tolist())
print(float(df.loc[df["paid"].fillna(False), "amount"].sum()))
```

## Interview check

**Q: What are nullable dtypes?**
> Extension dtypes (`Int64`, `boolean`, `string`, `Float64`) that store a values array plus a mask and use
> `pd.NA`, so integer and boolean columns keep their type when values are missing.

**Q: What changed for strings in pandas 3?**
> Strings are inferred as the `str` dtype (PyArrow-backed when available) instead of object; it only accepts
> strings or NaN, and `dtype == object` checks break.

**Q: When use PyArrow dtypes?**
> For Parquet/Arrow pipelines, nested data, big string data, and interop with Polars/DuckDB; read with
> `dtype_backend="pyarrow"`.

**Q: `astype(int)` on a column with NaN?**
> Raises (cannot convert NaN to integer). Use `astype("Int64")` or fill first.

**Q: How to convert messy strings to numbers?**
> `pd.to_numeric(s, errors="coerce")`, then inspect what became NaN before dropping it.
