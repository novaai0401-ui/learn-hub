---
title: Polars compared
description: How Polars differs from pandas - Arrow memory, no index, expressions, lazy query plans with predicate and projection pushdown, multithreading, streaming - with side-by-side code and a small runnable simulation of a lazy query optimiser.
minutes: 14
objectives:
  - Translate common pandas operations to Polars expressions
  - Explain lazy evaluation and query optimisation
  - Choose between pandas and Polars for a workload
---

## Explain it like I'm 10

pandas is a cook who does each step the moment you say it: "chop all the vegetables" (even ones you will throw
away), "now throw away the carrots". **Polars** can be a cook who first listens to the **whole recipe**, notices
the carrots get thrown away, and never chops them. That is **lazy evaluation** with **query optimisation**. Polars
also uses all the cooks in the kitchen at once (**multithreading**).

Tiny example: "read the file, then keep only rows from India, then keep 2 columns". A lazy engine reads only those 2
columns and filters while reading.

Words used below: **expression** = a description of a column calculation like `pl.col("a") * 2`; **lazy frame** =
a plan that runs only when you call `.collect()`; **pushdown** = moving filters and column choices as early as
possible (down to the file reader).

## Key differences

| | pandas | Polars |
|---|---|---|
| Memory | NumPy (or Arrow) per column | Apache Arrow columnar |
| Row labels | Index (alignment, loc) | **no index**; rows are positions |
| API style | methods on frames/Series, many ways | **expressions** inside `select`, `with_columns`, `filter`, `group_by().agg()` |
| Execution | eager, mostly single-threaded | eager or **lazy** (`scan_*`, `.lazy()`), multithreaded, query optimiser |
| Missing | NaN / NA depending on dtype | `null` everywhere (NaN is a separate float value) |
| Out of core | chunks by hand | streaming engine (`collect(engine="streaming")`) |
| Ecosystem | everything (sklearn, plotting, stats) | growing; `to_pandas()` for hand-off |

## Side by side

```python
import polars as pl            # static: Polars is not available in these cells

# pandas
out = (df[df["country"] == "IN"]
         .assign(total=lambda d: d["qty"] * d["price"])
         .groupby("city", as_index=False)
         .agg(revenue=("total", "sum"), orders=("total", "size"))
         .sort_values("revenue", ascending=False))

# Polars (eager)
out = (pl_df.filter(pl.col("country") == "IN")
            .with_columns((pl.col("qty") * pl.col("price")).alias("total"))
            .group_by("city")
            .agg(pl.col("total").sum().alias("revenue"), pl.len().alias("orders"))
            .sort("revenue", descending=True))

# Polars (lazy): nothing runs until collect(); the optimiser pushes the filter and column selection into the scan
out = (pl.scan_parquet("orders/*.parquet")
         .filter(pl.col("country") == "IN")
         .group_by("city")
         .agg((pl.col("qty") * pl.col("price")).sum().alias("revenue"))
         .collect())
print(pl.scan_parquet("orders/*.parquet").filter(pl.col("country") == "IN").explain())  # optimised plan

# window function: share of city revenue (pandas transform equivalent)
pl_df.with_columns((pl.col("rev") / pl.col("rev").sum().over("city")).alias("share"))
# conditional
pl_df.with_columns(pl.when(pl.col("amt") > 500).then(pl.lit("big")).otherwise(pl.lit("small")).alias("size"))
# joins
orders.join(customers, on="cust_id", how="left")        # also "inner", "full", "semi", "anti"
```

`how="anti"` and `how="semi"` are first-class joins in Polars; in pandas you build them with `indicator=True` or `isin`.

## A tiny lazy optimiser, runnable

This simulation (not Polars itself) shows what "projection and predicate pushdown" buys. The plan is a list of
steps; `optimise` moves the filter before an expensive derived column and drops unused columns before the scan.

```python run
import pandas as pd

source = pd.DataFrame({"country": ["IN", "US", "IN", "DE"], "city": ["Pune", "NYC", "Agra", "Berlin"],
                       "qty": [2, 5, 1, 3], "price": [10.0, 3.0, 8.0, 4.0], "notes": ["x" * 50] * 4})

plan = [("scan", None), ("with_total", None), ("filter_country", "IN"), ("select", ["city", "total"])]

def optimise(plan):
    cols = {"country", "city", "qty", "price"}          # what later steps need (projection pushdown)
    filt = [s for s in plan if s[0] == "filter_country"]
    rest = [s for s in plan if s[0] not in ("scan", "filter_country")]
    return [("scan", sorted(cols))] + filt + rest        # filter right after the scan (predicate pushdown)

def execute(plan, log):
    df = None
    for op, arg in plan:
        if op == "scan":
            df = source if arg is None else source[arg]
        elif op == "with_total":
            df = df.assign(total=df["qty"] * df["price"])
        elif op == "filter_country":
            df = df[df["country"] == arg]
        elif op == "select":
            df = df[arg]
        log.append((op, len(df), df.shape[1]))
    return df

naive_log, opt_log = [], []
a = execute(plan, naive_log)
b = execute(optimise(plan), opt_log)
print(naive_log)
print(opt_log)
print(a.reset_index(drop=True).equals(b.reset_index(drop=True)))
```

The optimised plan computes `total` on 2 rows instead of 4 and never reads the wide `notes` column. Real Polars
does this on the query graph, plus common subexpression elimination, parallel execution and streaming.

## When to choose which

* **pandas**: ecosystem integration (scikit-learn, statsmodels, plotting), index-based time series work, small to
  medium data, team familiarity, and the pandas 3 improvements (Arrow strings, CoW).
* **Polars**: large single-machine data, heavy group-bys and joins, pipelines reading Parquet/CSV lazily,
  multicore speed, strict and predictable semantics.
* Both interoperate through Arrow: `pl.from_pandas(df)`, `pl_df.to_pandas()`, often zero-copy.

## Exercise: write the pandas equivalent

The Polars query below computes revenue per city for orders with qty >= 2, sorted descending. Write the pandas
equivalent and print the result as a dict `city -> revenue`.

```python
# Polars
(pl_df.filter(pl.col("qty") >= 2)
      .group_by("city").agg((pl.col("qty") * pl.col("price")).sum().alias("revenue"))
      .sort("revenue", descending=True))
```

```python exercise id=topandas
import pandas as pd

df = pd.DataFrame({"city": ["Pune", "Agra", "Pune", "Agra", "Delhi"], "qty": [2, 1, 3, 4, 2],
                   "price": [10.0, 50.0, 5.0, 2.5, 7.0]})
# TODO
```

```text expect id=topandas
{'Pune': 35.0, 'Delhi': 14.0, 'Agra': 10.0}
```

```python solution id=topandas
import pandas as pd

df = pd.DataFrame({"city": ["Pune", "Agra", "Pune", "Agra", "Delhi"], "qty": [2, 1, 3, 4, 2],
                   "price": [10.0, 50.0, 5.0, 2.5, 7.0]})
rev = (df[df["qty"] >= 2]
         .assign(revenue=lambda d: d["qty"] * d["price"])
         .groupby("city")["revenue"].sum()
         .sort_values(ascending=False))
print({k: float(v) for k, v in rev.items()})
```

## Interview check

**Q: pandas vs Polars in one sentence?**
> Polars is an Arrow-based, multithreaded DataFrame engine with an expression API and a lazy query optimiser and
> no index; pandas is the eager, index-based standard with the largest ecosystem.

**Q: What is lazy evaluation in Polars?**
> Operations build a logical plan that the optimiser rewrites (predicate/projection pushdown, CSE) and executes on
> `.collect()`, possibly streaming.

**Q: How does Polars do a groupby transform?**
> With window expressions: `pl.col("x").sum().over("g")`.

**Q: Why does Polars have no index?**
> Simpler semantics: no alignment surprises; joins and sorts are explicit.

**Q: Would you migrate a pandas codebase to Polars?**
> Only for measured bottlenecks: profile first, move hot pipelines (large joins, group-bys, Parquet scans), keep
> pandas where libraries require it, and convert at boundaries via Arrow.
