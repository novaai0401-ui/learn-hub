---
title: pandas performance
description: The speed ladder from iterrows to apply to vectorised operations, measured; memory_usage(deep=True) and dtype downcasting; categoricals; map versus merge for lookups; chunked reading with read_csv(chunksize) and usecols; Parquet; and when to leave pandas.
minutes: 16
objectives:
  - Replace row-wise code with vectorised expressions and measure the gain
  - Cut DataFrame memory with dtypes and categoricals
  - Process files larger than memory
---

## Explain it like I'm 10

A table with a million rows is like a library with a million books. **`iterrows`** is reading every book one page at
a time out loud: very slow. **`apply`** is a bit faster but still one book at a time. **Vectorised** code is asking
the librarian's machine to scan the whole shelf at once.

Memory is the size of the library building. Storing "north" a million times as text is like a million copies of
the same book; a **category** stores it once and keeps a tiny number per row.

Tiny example: `df["total"] = df["qty"] * df["price"]` handles all rows at once, instead of a `for` loop over rows.

Words used below: **downcast** = use a smaller number type (int8 instead of int64); **chunk** = a piece of a big
file read at a time; **Parquet** = a compressed, column-by-column file format.

## The speed ladder, measured

```python run
import time
import numpy as np
import pandas as pd

rng = np.random.default_rng(0)
n = 20_000
df = pd.DataFrame({"qty": rng.integers(1, 10, n), "price": rng.random(n) * 100})

def best(f, k=3):
    t = float("inf")
    for _ in range(k):
        t0 = time.perf_counter(); f(); t = min(t, time.perf_counter() - t0)
    return t

t_iter = best(lambda: [r.qty * r.price for r in df.head(2000).itertuples()]) * 10
t_rows = best(lambda: [r["qty"] * r["price"] for _, r in df.head(500).iterrows()], k=1) * 40
t_apply = best(lambda: df.head(2000).apply(lambda r: r["qty"] * r["price"], axis=1), k=1) * 10
t_vec = best(lambda: df["qty"] * df["price"])
print("vectorised beats itertuples:", t_iter > 3 * t_vec)
print("itertuples beats iterrows:", t_rows > t_iter)
print("vectorised beats apply(axis=1) by 20x+:", t_apply > 20 * t_vec)
```

Ladder, slowest to fastest: `iterrows` (builds a Series per row) < `apply(axis=1)` < `itertuples` < list
comprehension over `zip` of columns < vectorised pandas/NumPy. Conditional logic uses `np.where`/`np.select`;
lookups use `map(dict)` or `merge`; string work uses `.str`; group logic uses built-in groupby aggregations.

## Memory

```python run
import numpy as np
import pandas as pd

n = 50_000
rng = np.random.default_rng(1)
df = pd.DataFrame({
    "region": rng.choice(["north", "south", "east", "west"], n),
    "qty": rng.integers(0, 100, n).astype("int64"),
    "price": rng.random(n),
})
before = df.memory_usage(deep=True).sum()
small = df.assign(region=df["region"].astype("category"),
                  qty=pd.to_numeric(df["qty"], downcast="unsigned"),
                  price=df["price"].astype("float32"))
after = small.memory_usage(deep=True).sum()
print(str(small["qty"].dtype), str(small["region"].dtype), str(small["price"].dtype))
print("at least 3x smaller:", before > 3 * after)
```

Always use `memory_usage(deep=True)`: without `deep`, object/string columns only count 8-byte pointers.

## Reading big files

```python
# production patterns (static: no files here)
cols = ["user_id", "ts", "amount", "country"]
dtypes = {"user_id": "int64", "amount": "float32", "country": "category"}
df = pd.read_csv("events.csv", usecols=cols, dtype=dtypes, parse_dates=["ts"], engine="pyarrow")

totals = None
for chunk in pd.read_csv("huge.csv", usecols=["country", "amount"], chunksize=1_000_000):
    part = chunk.groupby("country")["amount"].agg(["sum", "count"])
    totals = part if totals is None else totals.add(part, fill_value=0)
mean_by_country = totals["sum"] / totals["count"]       # combine partial aggregates, never average averages

df.to_parquet("events.parquet")                           # columnar, compressed, keeps dtypes
pd.read_parquet("events.parquet", columns=["amount"], filters=[("country", "==", "IN")])
```

When data outgrows one machine's memory or you need speed beyond pandas: Polars (lazy, multithreaded), DuckDB (SQL
over Parquet/DataFrames), or Spark/Dask for clusters.

## Exercise: vectorise the apply

Replace the row-wise `apply` with vectorised code that gives the same `fee` column, and print whether they match and
the fee total rounded to 2.

```python exercise id=vecapply
import numpy as np
import pandas as pd

df = pd.DataFrame({"amt": [50.0, 150.0, 1200.0, 80.0, 600.0], "vip": [False, True, False, True, False]})

def fee_row(r):
    if r["vip"]:
        return 0.0
    if r["amt"] > 500:
        return r["amt"] * 0.01
    return 2.5

slow = df.apply(fee_row, axis=1)
# TODO: fast = ...
```

```text expect id=vecapply
True 20.5
```

```python solution id=vecapply
import numpy as np
import pandas as pd

df = pd.DataFrame({"amt": [50.0, 150.0, 1200.0, 80.0, 600.0], "vip": [False, True, False, True, False]})

def fee_row(r):
    if r["vip"]:
        return 0.0
    if r["amt"] > 500:
        return r["amt"] * 0.01
    return 2.5

slow = df.apply(fee_row, axis=1)
fast = pd.Series(np.select([df["vip"], df["amt"] > 500], [0.0, df["amt"] * 0.01], default=2.5), index=df.index)
print(bool(np.allclose(slow, fast)), round(float(fast.sum()), 2))
```

By hand, row by row: 50 non-VIP gives 2.5; 150 VIP gives 0; 1200 gives 12; 80 VIP gives 0; 600 gives 6.
Total 20.5.

## Exercise: lookup with map

Add a `rate` column by looking up each row's `currency` in `rates` with `map` (no merge, no apply), then print the
amount converted to INR as a list rounded to 1.

```python exercise id=maplookup
import pandas as pd

rates = {"USD": 83.0, "EUR": 90.0, "INR": 1.0}
tx = pd.DataFrame({"amt": [10.0, 2.0, 500.0], "currency": ["USD", "EUR", "INR"]})
# TODO
```

```text expect id=maplookup
[830.0, 180.0, 500.0]
```

```python solution id=maplookup
import pandas as pd

rates = {"USD": 83.0, "EUR": 90.0, "INR": 1.0}
tx = pd.DataFrame({"amt": [10.0, 2.0, 500.0], "currency": ["USD", "EUR", "INR"]})
tx["rate"] = tx["currency"].map(rates)
print((tx["amt"] * tx["rate"]).round(1).tolist())
```

## Interview check

**Q: Why avoid iterrows and apply(axis=1)?**
> They run Python per row (iterrows also builds a Series per row and loses dtypes). Vectorised column operations
> run in C over whole arrays and are typically 10x to 1000x faster.

**Q: How do you reduce DataFrame memory?**
> Measure with `memory_usage(deep=True)`, downcast numerics, use `category` for low-cardinality strings, Arrow
> strings, load only needed columns (`usecols`), and specify dtypes at read time.

**Q: How do you process a CSV larger than memory?**
> `read_csv(chunksize=...)` with `usecols` and dtypes, aggregate each chunk, combine partial results correctly
> (sums and counts, not means of means); or convert to Parquet and use Polars/DuckDB lazily.

**Q: map vs merge for lookups?**
> `map(dict_or_series)` for a single column lookup (fast, keeps row order); `merge` for multi-column keys or many columns.

**Q: When to leave pandas?**
> When data does not fit memory, you need multicore speed, or SQL-style lazy optimisation: Polars, DuckDB, Spark.
