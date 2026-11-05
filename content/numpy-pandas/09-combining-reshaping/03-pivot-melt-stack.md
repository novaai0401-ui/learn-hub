---
title: pivot, pivot_table, melt, stack and unstack
description: Long versus wide data, pivot (reshape only, unique keys) versus pivot_table (aggregates duplicates, margins), melt for wide-to-long, stack/unstack between columns and index levels, crosstab, and explode for list columns.
minutes: 16
objectives:
  - Convert between long and wide formats in both directions
  - Know why pivot raises on duplicates and when to use pivot_table
  - Move levels between index and columns with stack/unstack
---

## Explain it like I'm 10

There are two ways to write down how many apples and pears each kid ate.

**Long** (a list): `ana apple 3`, `ana pear 1`, `bo apple 2`. **Wide** (a grid): one row per kid, one column per
fruit:

| kid | apple | pear |
|---|---|---|
| ana | 3 | 1 |
| bo | 2 | NaN |

**pivot** turns the long list into the grid. **melt** turns the grid back into the list. **stack** and **unstack**
do the same thing but for row labels with several parts.

Words used below: **id columns** = columns that identify a row (kid); **value column** = the numbers; **margins** =
row and column totals; **crosstab** = a count table of two columns.

## Long to wide

```python run
import pandas as pd

long = pd.DataFrame({"kid": ["ana", "ana", "bo", "bo", "ana"],
                     "fruit": ["apple", "pear", "apple", "pear", "apple"],
                     "n": [3, 1, 2, 4, 5]})
try:
    long.pivot(index="kid", columns="fruit", values="n")
except ValueError as e:
    print("pivot ValueError:", "duplicate" in str(e).lower())
wide = long.pivot_table(index="kid", columns="fruit", values="n", aggfunc="sum", fill_value=0, margins=True)
print(wide)
print(pd.crosstab(long["kid"], long["fruit"]))
```

`pivot` only reshapes, so (kid, fruit) must be unique; ana has two apple rows, so it raises. `pivot_table`
aggregates duplicates (default `aggfunc="mean"`), can fill missing cells and add totals (`margins`).

## Wide to long

```python run
import pandas as pd

wide = pd.DataFrame({"city": ["Pune", "Agra"], "2024": [10, 7], "2025": [14, 9]})
long = wide.melt(id_vars="city", var_name="year", value_name="units")
print(long.sort_values(["city", "year"]).reset_index(drop=True))
back = long.pivot(index="city", columns="year", values="units")
print(back)
```

## stack and unstack

`unstack(level)` moves an index level into the columns (long to wide); `stack()` moves the column level into the
index (wide to long).

```python run
import pandas as pd

s = pd.DataFrame({"city": ["Pune", "Pune", "Agra", "Agra"], "year": [2024, 2025, 2024, 2025],
                  "units": [10, 14, 7, 9]}).set_index(["city", "year"])["units"]
w = s.unstack("year")
print(w)
print(w.stack().tolist())
tags = pd.DataFrame({"id": [1, 2], "tags": [["a", "b"], ["c"]]})
print(tags.explode("tags"))
```

## Exercise: tidy a survey

Melt `survey` to long format with columns `name`, `question`, `answer`; drop missing answers; sort by name then
question; print it with a fresh index.

```python exercise id=tidy
import numpy as np
import pandas as pd

survey = pd.DataFrame({"name": ["ana", "bo"], "q1": [5.0, 3.0], "q2": [np.nan, 4.0]})
# TODO
```

```text expect id=tidy
  name question  answer
0  ana       q1     5.0
1   bo       q1     3.0
2   bo       q2     4.0
```

```python solution id=tidy
import numpy as np
import pandas as pd

survey = pd.DataFrame({"name": ["ana", "bo"], "q1": [5.0, 3.0], "q2": [np.nan, 4.0]})
out = (survey.melt(id_vars="name", var_name="question", value_name="answer")
             .dropna(subset=["answer"])
             .sort_values(["name", "question"])
             .reset_index(drop=True))
print(out)
```

## Exercise: revenue matrix

Build a region x quarter matrix of total revenue from `sales` with `pivot_table`, missing cells as 0, then print it
and the quarter with the highest total revenue.

```python exercise id=matrix
import pandas as pd

sales = pd.DataFrame({"region": ["N", "S", "N", "N", "S"], "q": ["Q1", "Q1", "Q2", "Q1", "Q3"],
                      "rev": [10, 20, 5, 7, 8]})
# TODO
```

```text expect id=matrix
q       Q1  Q2  Q3
region            
N       17   5   0
S       20   0   8
Q1
```

```python solution id=matrix
import pandas as pd

sales = pd.DataFrame({"region": ["N", "S", "N", "N", "S"], "q": ["Q1", "Q1", "Q2", "Q1", "Q3"],
                      "rev": [10, 20, 5, 7, 8]})
m = sales.pivot_table(index="region", columns="q", values="rev", aggfunc="sum", fill_value=0)
print(m)
print(m.sum().idxmax())
```

## Interview check

**Q: pivot vs pivot_table?**
> pivot reshapes and requires unique index/column pairs; pivot_table aggregates duplicates with `aggfunc`, supports
> `fill_value` and `margins`.

**Q: What is melt?**
> The inverse of pivot: wide to long, keeping `id_vars` and turning other columns into variable/value pairs.

**Q: stack vs unstack?**
> unstack moves an index level to columns; stack moves columns into the innermost index level.

**Q: Why is long format preferred for analysis?**
> One observation per row makes groupby, filtering, plotting and joining uniform ("tidy data"); wide format is for
> presentation or models expecting one column per feature.

**Q: How do you count combinations of two columns as a table?**
> `pd.crosstab(a, b)` (optionally `normalize=`), or `groupby([a, b]).size().unstack(fill_value=0)`.
