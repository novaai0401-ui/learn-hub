---
title: Missing data
description: NaN, None, NaT and pd.NA, how each dtype represents missing values, isna/notna, dropna with how/thresh/subset, fillna, ffill/bfill, interpolate, and how missing values flow through arithmetic, comparisons and aggregations.
minutes: 15
objectives:
  - Know which missing marker each dtype uses
  - Choose between dropping, filling and interpolating
  - Predict how NaN and NA propagate
---

## Explain it like I'm 10

A class survey has some empty boxes: a kid forgot to write their age. pandas marks an empty box with a special
"don't know" sticker. There are a few kinds of sticker: **NaN** ("not a number", used in decimal columns),
**None** (Python's "nothing"), **NaT** ("not a time", for dates) and **pd.NA** (pandas' newer, universal
"don't know").

You can **drop** the kids with empty boxes, **fill** the boxes with a guess (like 0 or the average), or
**interpolate**: guess from the neighbours (if Monday was 10 and Wednesday was 14, Tuesday was probably 12).

Tiny example: `[1, NaN, 3]` filled with 0 is `[1, 0, 3]`; interpolated it is `[1, 2, 3]`; the sum skips the hole: 4.

## Which marker, where

| Column dtype | Missing marker | Notes |
|---|---|---|
| `float64` | `NaN` | ints with a missing value become float64 |
| `object` | `None` or `NaN` | |
| `datetime64` | `NaT` | |
| nullable `Int64`, `Float64`, `boolean`, `string` | `pd.NA` | stay integer/boolean |
| pandas 3 default `str` | `NaN` | the new default string dtype uses NaN semantics |

`pd.NA` uses **three-valued logic**: `NA | True` is True, `NA & False` is False, `NA == 1` is NA. `NaN == NaN` is
False. Never test with `== np.nan`; use `isna()`.

```python run
import numpy as np
import pandas as pd

s = pd.Series([1, None, 3])
print(s.dtype, s.isna().tolist())                  # int became float64
n = pd.Series([1, None, 3], dtype="Int64")
print(n.tolist(), n.dtype)
print(pd.NA | True, pd.NA & False, pd.NA == 1)
print(s.sum(), s.mean(), s.sum(skipna=False))       # aggregations skip NaN by default
print((s == np.nan).any(), s.isna().sum())
```

## Dropping and filling

```python run
import numpy as np
import pandas as pd

df = pd.DataFrame({"a": [1.0, np.nan, 3.0, np.nan], "b": [np.nan, 2.0, 3.0, np.nan], "c": [1, 2, 3, 4]})
print(df.isna().sum().tolist())
print(len(df.dropna()), len(df.dropna(how="all", subset=["a", "b"])), len(df.dropna(thresh=2)))
print(df.fillna({"a": df["a"].mean(), "b": 0}))
print(df["a"].ffill().tolist(), df["a"].bfill().tolist())
print(pd.Series([1.0, np.nan, np.nan, 4.0]).interpolate().tolist())
```

`fillna(method="ffill")` was deprecated in pandas 2.1 and removed in pandas 3: use `.ffill()` / `.bfill()`.
For time-indexed data, `interpolate(method="time")` weights by the gaps between timestamps.

## Choosing a strategy

* **Drop** when missingness is rare and random. Dropping rows that are missing *because* of something (sick
  patients skip follow-ups) biases results.
* **Fill with a constant** when missing has a meaning (no purchases = 0).
* **Fill with a statistic per group** (`groupby(...).transform("median")`) when groups differ.
* **Forward fill** for "last known value" signals (prices, status), with a `limit`.
* Add an indicator column `was_missing` before filling so models can learn from missingness.

## Exercise: clean a sensor table

Fill missing `temp` values with the **median temp of the same sensor**, then forward-fill missing `status`
values. Print the result.

```python exercise id=sensors
import numpy as np
import pandas as pd

df = pd.DataFrame({
    "sensor": ["s1", "s1", "s1", "s2", "s2"],
    "temp": [20.0, np.nan, 24.0, 30.0, np.nan],
    "status": ["ok", None, "ok", "hot", None],
})
# TODO
print(df)
```

```text expect id=sensors
  sensor  temp status
0     s1  20.0     ok
1     s1  22.0     ok
2     s1  24.0     ok
3     s2  30.0    hot
4     s2  30.0    hot
```

```python solution id=sensors
import numpy as np
import pandas as pd

df = pd.DataFrame({
    "sensor": ["s1", "s1", "s1", "s2", "s2"],
    "temp": [20.0, np.nan, 24.0, 30.0, np.nan],
    "status": ["ok", None, "ok", "hot", None],
})
df["temp"] = df["temp"].fillna(df.groupby("sensor")["temp"].transform("median"))
df["status"] = df["status"].ffill()
print(df)
```

## Exercise: count and drop

Print the number of missing cells per column as a dict, then the number of rows that have at most one missing value.

```python exercise id=countna
import numpy as np
import pandas as pd

df = pd.DataFrame({"a": [1, np.nan, np.nan, 4], "b": [np.nan, np.nan, 3, 4], "c": [1, 2, np.nan, 4]})
# TODO
```

```text expect id=countna
{'a': 2, 'b': 2, 'c': 1}
2
```

```python solution id=countna
import numpy as np
import pandas as pd

df = pd.DataFrame({"a": [1, np.nan, np.nan, 4], "b": [np.nan, np.nan, 3, 4], "c": [1, 2, np.nan, 4]})
print({k: int(v) for k, v in df.isna().sum().items()})
print(int((df.isna().sum(axis=1) <= 1).sum()))
```

By hand: the missing counts per row are 1, 2, 2 and 0, so rows 0 and 3 qualify: 2 rows.

## Interview check

**Q: How do you handle missing data in pandas?**
> Measure it (`isna().sum()`), understand why it is missing, then drop (`dropna` with `subset`/`thresh`), fill
> (constant, group statistic, ffill with limit), or interpolate; add an indicator if it is informative.

**Q: NaN vs None vs pd.NA?**
> NaN is a float, None a Python object, NaT for datetimes, pd.NA the nullable-dtype marker with three-valued
> logic that keeps integer and boolean columns from being upcast.

**Q: Why did my int column turn into float?**
> A missing value appeared and NaN needs float. Use `Int64` (nullable) to keep integers.

**Q: Does `mean()` include NaN?**
> No, `skipna=True` by default; `count()` counts non-missing values, `size` counts all.

**Q: `df.fillna(method="ffill")` in pandas 3?**
> Removed; use `df.ffill()`.
