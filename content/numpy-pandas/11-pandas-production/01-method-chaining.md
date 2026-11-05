---
title: Method chaining
description: Writing pandas pipelines as readable chains with assign, query, pipe, rename, astype and sort_values; pd.col expressions in pandas 3; debugging chains; and when chains hurt.
minutes: 12
objectives:
  - Turn a sequence of mutating statements into a single readable chain
  - Use assign with lambdas (or pd.col) and pipe for custom steps
  - Debug a chain step by step
---

## Explain it like I'm 10

Making a sandwich: take bread, then add butter, then add cheese, then cut it. **Method chaining** writes those steps
as one sentence: `bread.add_butter().add_cheese().cut()`. Each step takes the sandwich from the previous step and
hands a new one to the next. You never leave half-made sandwiches lying around in variables like `df2`, `df3`,
`df_final_v2`.

Tiny example: `df.query("age > 18").sort_values("age").head(3)`: keep adults, sort them, take the first 3.

Words used below: **pipeline** = the whole chain; **assign** = add a column and return the new table; **pipe** =
plug your own function into the chain; **lambda** = a tiny unnamed function.

## From statements to a chain

```python run
import pandas as pd

raw = pd.DataFrame({"Name ": [" ana", "BO", "cy "], "Sales": ["10", "25", "7"], "Region": ["n", "s", "n"]})

def add_rank(df, col):
    return df.assign(rank=df[col].rank(ascending=False).astype("int64"))

out = (
    raw
    .rename(columns=lambda c: c.strip().lower())
    .assign(
        name=lambda d: d["name"].str.strip().str.title(),
        sales=lambda d: d["sales"].astype("int64"),
        region=lambda d: d["region"].str.upper(),
    )
    .query("sales >= 10")
    .pipe(add_rank, "sales")
    .sort_values("rank")
    .reset_index(drop=True)
)
print(out)
```

Why `lambda d:` inside `assign`? It receives the frame **as it is at that step** of the chain, not the original
`raw`. Later keyword arguments in one `assign` can refer to earlier ones.

## pandas 3: pd.col

pandas 3.0 adds `pd.col("name")` expressions as an alternative to lambdas in `assign`, `loc` and `[]`:

```python
# pandas 3.x (static: not available in the browser's pandas 2.2)
df.assign(total=pd.col("qty") * pd.col("price"))
df.loc[pd.col("total") > 100]
```

## Debugging a chain

* Comment out the tail and run the prefix.
* Insert `.pipe(lambda d: (print(d.shape), d)[1])` to log shapes between steps.
* Keep each step one line so diffs and errors point to one operation.

Chains hurt when a step needs an intermediate result twice (compute it once in a variable), or when the chain grows
past about 10 to 15 steps: split it into named functions combined with `pipe`.

## Exercise: rewrite as a chain

Rewrite the imperative code below as a single chain assigned to `result` and print it.

```python exercise id=chain
import pandas as pd

df = pd.DataFrame({"item": ["pen", "ink", "pad", "cap"], "qty": [3, 1, 4, 10], "price": [2.0, 15.0, 3.5, 0.5]})
# Imperative version:
# df2 = df.copy(); df2["total"] = df2["qty"] * df2["price"]
# df3 = df2[df2["total"] > 5]; df4 = df3.sort_values("total", ascending=False)
# result = df4[["item", "total"]].reset_index(drop=True)
# TODO: one chain
```

```text expect id=chain
  item  total
0  ink   15.0
1  pad   14.0
2  pen    6.0
```

```python solution id=chain
import pandas as pd

df = pd.DataFrame({"item": ["pen", "ink", "pad", "cap"], "qty": [3, 1, 4, 10], "price": [2.0, 15.0, 3.5, 0.5]})
result = (df.assign(total=lambda d: d["qty"] * d["price"])
            .query("total > 5")
            .sort_values("total", ascending=False)
            .loc[:, ["item", "total"]]
            .reset_index(drop=True))
print(result)
```

## Interview check

**Q: Why use method chaining?**
> Readable top-to-bottom pipelines, no stale intermediate variables, no accidental mutation of shared frames, and
> easy reuse with `pipe`.

**Q: Why the lambda in `assign`?**
> To reference the intermediate frame in the chain rather than a variable defined earlier.

**Q: What does `pipe` do?**
> `df.pipe(f, *args)` calls `f(df, *args)`, letting custom functions sit in a chain.

**Q: Does chaining cost performance?**
> Each step returns a new object; under Copy-on-Write (pandas 3) those are lazy copies, so the overhead is small.

**Q: What is `pd.col`?**
> A pandas 3 expression object for column references in `assign`/`loc`, replacing many `lambda d: d[...]` uses.
