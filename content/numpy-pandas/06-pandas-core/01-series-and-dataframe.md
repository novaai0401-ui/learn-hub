---
title: Series and DataFrame
description: What a Series and a DataFrame are under the hood (labelled NumPy-like columns), constructing them, dtypes per column, head/info/describe, and adding, renaming and dropping columns.
minutes: 14
objectives:
  - Build Series and DataFrames from lists, dicts and arrays
  - Explain the columnar model and per-column dtypes
  - Inspect and modify columns
---

## Explain it like I'm 10

A **Series** is one column of a spreadsheet, with a name tag on every row (the **index**). A **DataFrame** is the
whole spreadsheet: several columns side by side, all sharing the same row name tags. Each column can hold a
different kind of thing: one column of names, one of ages, one of yes/no.

Tiny example:

| (index) | name | age |
|---|---|---|
| 0 | ana | 31 |
| 1 | bo | 25 |

`df["age"]` is the Series `31, 25`; `df.loc[1, "name"]` is `"bo"`.

Words used below: **index** = the row labels; **columns** = the column labels; **dtype** = the kind of data in a
column; **NaN** = a missing value; **columnar** = data stored column by column.

## Under the hood

pandas stores each column as a 1-D array (NumPy or an extension array such as Arrow-backed strings or nullable
integers). A DataFrame is a dict-like of those columns plus two **Index** objects: the row labels and the column
labels. Column operations are vectorised NumPy operations; row-wise Python loops throw that away.

```python run
import numpy as np
import pandas as pd

s = pd.Series([3.5, 1.0, 2.25], index=["x", "y", "z"], name="price")
print(s)
print(s["y"], s.iloc[0], s.index.tolist())
df = pd.DataFrame({
    "name": ["ana", "bo", "cy", "dee"],
    "age": [31, 25, 40, 29],
    "score": [88.5, 92.0, np.nan, 75.0],
})
print(df)
print(df.shape, df.columns.tolist())
print(df[["age", "score"]].dtypes)
print(df.describe().round(2))
```

`df.info()` prints dtypes, non-null counts and memory. String columns show `object` in pandas 2.x and `str` in
pandas 3 (the new default string dtype), so this track avoids printing string dtypes in checked output.

## Other constructors

```python run
import numpy as np
import pandas as pd

rows = [{"k": "a", "v": 1}, {"k": "b", "v": 2, "extra": True}]
print(pd.DataFrame(rows))                                # missing keys become NaN
print(pd.DataFrame(np.arange(6, dtype=np.int64).reshape(2, 3), columns=["p", "q", "r"]))
print(pd.DataFrame.from_dict({"r1": {"a": 1, "b": 2}, "r2": {"a": 3, "b": 4}}, orient="index"))
```

## Adding, renaming, dropping

```python run
import pandas as pd

df = pd.DataFrame({"qty": [2, 5, 1], "price": [10.0, 3.5, 99.0]})
df["total"] = df["qty"] * df["price"]                 # vectorised new column
df = df.assign(big=lambda d: d["total"] > 20)          # returns a new frame
df = df.rename(columns={"qty": "quantity"})
print(df.drop(columns=["price"]))
print(df.sort_values("total", ascending=False).head(2))
```

## Exercise: build and summarise

Build a DataFrame with columns `city` = `["Pune", "Delhi", "Pune", "Agra"]` and `temp` = `[31.0, 38.5, 29.0, 35.5]`.
Add `hot` = temp above 30. Print the number of hot rows, the mean temp rounded to 2, and the city with the max
temp, on one line.

```python exercise id=build
import pandas as pd
# TODO
```

```text expect id=build
3 33.5 Delhi
```

```python solution id=build
import pandas as pd

df = pd.DataFrame({"city": ["Pune", "Delhi", "Pune", "Agra"], "temp": [31.0, 38.5, 29.0, 35.5]})
df["hot"] = df["temp"] > 30
print(int(df["hot"].sum()), round(float(df["temp"].mean()), 2), df.loc[df["temp"].idxmax(), "city"])
```

## Interview check

**Q: Series vs DataFrame?**
> A Series is a labelled 1-D array with one dtype; a DataFrame is a 2-D table of Series sharing a row index,
> with a dtype per column.

**Q: How does pandas relate to NumPy?**
> Columns are NumPy arrays or extension arrays; pandas adds labels, alignment, missing-data handling,
> heterogeneous columns and relational operations.

**Q: Why is `df.values` / `to_numpy()` on mixed columns slow or object?**
> A single NumPy array needs one dtype, so mixed columns upcast to object (or float), which copies.

**Q: `df["c"]` vs `df.c`?**
> Bracket access always works; attribute access fails for names with spaces, names clashing with methods
> (`df.count`), and cannot create columns.

**Q: assign vs `df[col] = ...`?**
> `assign` returns a new frame and fits method chains; item assignment mutates in place.
