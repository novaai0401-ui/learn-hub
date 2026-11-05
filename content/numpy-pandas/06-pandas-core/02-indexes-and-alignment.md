---
title: Indexes and alignment
description: The Index object, automatic label alignment in arithmetic, set_index and reset_index, duplicate labels, reindex, and MultiIndex with xs and swaplevel.
minutes: 14
objectives:
  - Predict results of arithmetic between differently indexed Series
  - Move columns into and out of the index
  - Select from a MultiIndex
---

## Explain it like I'm 10

Two kids each make a list of how many sweets their friends have. Kid A's list: Ana 3, Bo 5. Kid B's list: Bo 1,
Cy 2. If you "add the lists", pandas does not add line 1 to line 1; it matches **names**: Bo gets 5 + 1 = 6. Ana
and Cy are only on one list, so pandas writes "don't know" (**NaN**) for them. That matching by name is called
**alignment**, and the names are the **index**.

Words used below: **label** = a row name; **reindex** = make a table follow a new list of labels;
**MultiIndex** = row names with several parts, like (city, year).

## Alignment

Every binary operation between pandas objects first aligns on labels (an outer join of the indexes), then
computes. That is powerful (no manual sorting) and dangerous (silent NaNs when labels differ).

```python run
import pandas as pd

a = pd.Series({"ana": 3, "bo": 5})
b = pd.Series({"bo": 1, "cy": 2})
print(a + b)
print(a.add(b, fill_value=0))
print((a.values[:1] + b.values[:1]))         # NumPy ignores labels: position only
```

`a + b` turns integers into floats because NaN is a float; `fill_value=0` treats missing as 0 before adding.

## set_index, reset_index, reindex

```python run
import pandas as pd

df = pd.DataFrame({"id": [10, 20, 30], "v": [1.0, 2.0, 3.0]})
d = df.set_index("id")
print(d.loc[20, "v"])
print(d.reindex([10, 30, 40]))               # 40 is new: NaN
print(d.reset_index().columns.tolist())
print(d.index.is_unique, d.index.is_monotonic_increasing)
```

A **unique, sorted** index makes `loc` lookups fast (hash or binary search). Duplicate labels are allowed, but
then `loc[label]` returns several rows and some operations (reindex) raise.

## MultiIndex

```python run
import pandas as pd

sales = pd.DataFrame({
    "city": ["Pune", "Pune", "Agra", "Agra"],
    "year": [2024, 2025, 2024, 2025],
    "units": [10, 14, 7, 9],
}).set_index(["city", "year"]).sort_index()
print(sales)
print(int(sales.loc[("Pune", 2025), "units"]))
print(sales.xs(2024, level="year"))
print(sales.groupby(level="city")["units"].sum())
```

## Exercise: align two price lists

`old` and `new` are prices by product. Print the percentage change `(new / old - 1) * 100` rounded to 1 for
products present in **both**, sorted by product name, as a Series, using alignment (no loops).

```python exercise id=align
import pandas as pd

old = pd.Series({"pen": 10.0, "ink": 40.0, "cap": 5.0})
new = pd.Series({"ink": 50.0, "pen": 11.0, "pad": 30.0})
# TODO
```

```text expect id=align
ink    25.0
pen    10.0
dtype: float64
```

```python solution id=align
import pandas as pd

old = pd.Series({"pen": 10.0, "ink": 40.0, "cap": 5.0})
new = pd.Series({"ink": 50.0, "pen": 11.0, "pad": 30.0})
print(((new / old - 1) * 100).dropna().round(1).sort_index())
```

## Exercise: MultiIndex lookup

From the `sales` frame (city, year index), print total units per year (as a Series), then the Agra 2025 units.

```python exercise id=multi
import pandas as pd

sales = pd.DataFrame({"city": ["Pune", "Pune", "Agra", "Agra"], "year": [2024, 2025, 2024, 2025],
                      "units": [10, 14, 7, 9]}).set_index(["city", "year"])
# TODO
```

```text expect id=multi
year
2024    17
2025    23
Name: units, dtype: int64
9
```

```python solution id=multi
import pandas as pd

sales = pd.DataFrame({"city": ["Pune", "Pune", "Agra", "Agra"], "year": [2024, 2025, 2024, 2025],
                      "units": [10, 14, 7, 9]}).set_index(["city", "year"])
print(sales.groupby(level="year")["units"].sum())
print(int(sales.loc[("Agra", 2025), "units"]))
```

## Interview check

**Q: What is index alignment?**
> Operations between pandas objects match rows by label (outer join of indexes) before computing; unmatched
> labels produce NaN unless you pass `fill_value`.

**Q: Why did my integer column become float after adding?**
> Alignment introduced NaN, and NaN is a float in NumPy-backed columns. Use nullable `Int64` or `fill_value`.

**Q: When should you set an index?**
> When you look up or join by a key often, or for time series (DatetimeIndex). Keep it unique and sorted for fast lookups.

**Q: How do you select from a MultiIndex?**
> `loc[(a, b)]`, `xs(value, level=name)`, `pd.IndexSlice`, or `groupby(level=...)`; sort the index first to avoid
> `PerformanceWarning` and unsorted slicing errors.

**Q: How do you bypass alignment?**
> Use `.to_numpy()` / `.values` or `reset_index(drop=True)` on both sides so positions match.
