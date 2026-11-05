---
title: groupby - split, apply, combine
description: What groupby does step by step, the GroupBy object, single and multiple keys, agg with lists and dicts, named aggregation, size vs count, as_index, sort, dropna and observed.
minutes: 15
objectives:
  - Explain split-apply-combine and the lazy GroupBy object
  - Compute grouped statistics with named aggregation
  - Control the result shape with as_index, sort, dropna and observed
---

## Explain it like I'm 10

You have a big pile of toys of different colours. **groupby** is: (1) **split**: sort the toys into boxes by
colour; (2) **apply**: do something to each box, like count the toys or weigh them; (3) **combine**: write the
answers on one sheet, one line per colour.

Tiny example: sales `red 3, blue 5, red 4`. Grouped by colour and summed: `blue 5, red 7`.

Words used below: **key** = what you group by (the colour); **aggregation** = squashing each group to one number
(sum, mean, max); **named aggregation** = giving each answer column your own name.

## The mechanics

`df.groupby("key")` is **lazy**: it computes the group labels (a factorisation of the key into integer codes)
but does nothing else until you call a method. Built-in reductions (`sum`, `mean`, `count`, `min`, `max`, `std`,
`size`, `nunique`, `first`, `last`) run in optimised Cython over all groups at once. Passing a Python function
to `agg`/`apply` runs Python per group and is much slower.

```python run
import pandas as pd

df = pd.DataFrame({
    "region": ["N", "S", "N", "S", "N", "E"],
    "rep": ["ana", "bo", "ana", "cy", "dee", "eli"],
    "units": [3, 5, 4, 2, 7, 1],
    "price": [10.0, 12.0, 10.0, 15.0, 9.0, 20.0],
})
g = df.groupby("region")
print(g["units"].sum())
print(g.ngroups, sorted(g.groups))
print(g.agg({"units": ["sum", "max"], "price": "mean"}))
```

## Named aggregation: the production form

`agg(new_name=(column, func))` gives flat, readable column names and is the clearest way to write grouped reports.

```python run
import pandas as pd

df = pd.DataFrame({
    "region": ["N", "S", "N", "S", "N", "E"],
    "rep": ["ana", "bo", "ana", "cy", "dee", "eli"],
    "units": [3, 5, 4, 2, 7, 1],
    "price": [10.0, 12.0, 10.0, 15.0, 9.0, 20.0],
})
report = (df.assign(revenue=df["units"] * df["price"])
            .groupby("region", as_index=False)
            .agg(orders=("units", "size"), units=("units", "sum"),
                 revenue=("revenue", "sum"), reps=("rep", "nunique"))
            .sort_values("revenue", ascending=False))
print(report)
print(df.groupby(["region", "rep"])["units"].sum())
```

## Options that change the result

| Option | Default | Effect |
|---|---|---|
| `as_index` | True | keys become the index; `False` keeps them as columns (like SQL) |
| `sort` | True | sort group keys; `False` keeps first-appearance order and is faster |
| `dropna` | True | rows with a NaN key are **dropped**; `False` makes NaN its own group |
| `observed` | True in pandas 3 (False before) | categorical keys: show only categories that occur |

`size()` counts rows including NaN values; `count()` counts non-missing values per column.

```python run
import numpy as np
import pandas as pd

d = pd.DataFrame({"k": ["a", "a", None, "b"], "v": [1.0, np.nan, 3.0, 4.0]})
print(d.groupby("k")["v"].size().to_dict(), d.groupby("k")["v"].count().to_dict())
print(d.groupby("k", dropna=False)["v"].sum().tolist())
```

## Exercise: department report

For `emp`, produce one row per department with `headcount`, `avg_salary` (rounded to 1) and `top` (the max
salary), as columns (not the index), sorted by `avg_salary` descending. Print it.

```python exercise id=dept
import pandas as pd

emp = pd.DataFrame({"dept": ["eng", "ops", "eng", "hr", "ops", "eng"],
                    "salary": [90, 65, 72, 80, 70, 100]})
# TODO
```

```text expect id=dept
  dept  headcount  avg_salary  top
0  eng          3        87.3  100
1   hr          1        80.0   80
2  ops          2        67.5   70
```

```python solution id=dept
import pandas as pd

emp = pd.DataFrame({"dept": ["eng", "ops", "eng", "hr", "ops", "eng"],
                    "salary": [90, 65, 72, 80, 70, 100]})
out = (emp.groupby("dept", as_index=False)
          .agg(headcount=("salary", "size"), avg_salary=("salary", "mean"), top=("salary", "max"))
          .round({"avg_salary": 1})
          .sort_values("avg_salary", ascending=False)
          .reset_index(drop=True))
print(out)
```

By hand: eng (90 + 72 + 100) / 3 = 87.33.

## Exercise: two-key pivot of counts

Count orders per (`city`, `status`) and print the result as a dict of `(city, status) -> count`, keys sorted.

```python exercise id=twokey
import pandas as pd

orders = pd.DataFrame({"city": ["Pune", "Agra", "Pune", "Pune", "Agra"],
                       "status": ["paid", "paid", "refund", "paid", "paid"]})
# TODO
```

```text expect id=twokey
{('Agra', 'paid'): 2, ('Pune', 'paid'): 2, ('Pune', 'refund'): 1}
```

```python solution id=twokey
import pandas as pd

orders = pd.DataFrame({"city": ["Pune", "Agra", "Pune", "Pune", "Agra"],
                       "status": ["paid", "paid", "refund", "paid", "paid"]})
print({k: int(v) for k, v in orders.groupby(["city", "status"]).size().items()})
```

## Interview check

**Q: Explain split-apply-combine.**
> Split rows into groups by key, apply a function per group (aggregate, transform or filter), combine the
> results into a new Series/DataFrame indexed by group keys.

**Q: Why is `agg("mean")` faster than `agg(lambda s: s.mean())`?**
> String names dispatch to vectorised Cython kernels over all groups; a lambda is called once per group in Python.

**Q: size vs count?**
> `size` counts rows per group; `count` counts non-null values per column.

**Q: What happens to NaN keys?**
> Dropped by default; `dropna=False` keeps them as a group.

**Q: How do you get SQL-like output with keys as columns?**
> `as_index=False` or `.reset_index()`.
