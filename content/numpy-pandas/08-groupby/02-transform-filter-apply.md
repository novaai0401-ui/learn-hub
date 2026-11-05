---
title: transform, filter and apply
description: The three result shapes of groupby - aggregate (one row per group), transform (same shape as input) and filter (subset of rows) - plus apply, cumulative and rank operations, and top-N per group.
minutes: 15
objectives:
  - Choose agg, transform, filter or apply by the result shape you need
  - Compute share-of-total, group-wise z-scores and running totals
  - Solve top-N per group three ways
---

## Explain it like I'm 10

Back to the toy boxes sorted by colour.

* **agg**: one answer per box ("the red box has 7 toys").
* **transform**: write an answer on **every toy** using its box's information ("this red toy is 3 out of the
  red box's 7", so each toy keeps its place in the big list).
* **filter**: throw away whole boxes that fail a test ("keep only boxes with more than 5 toys").
* **apply**: hand each box to a helper who can do anything and give back anything (slowest, most flexible).

Tiny example: sales `red 3, blue 5, red 4`. Share of colour total via transform: `3/7, 5/5, 4/7`.

Words used below: **rank** = position when sorted; **cumulative** = running total; **top-N** = the N biggest.

## The shapes

```python run
import pandas as pd

df = pd.DataFrame({"team": ["a", "b", "a", "b", "a"], "pts": [3, 5, 4, 1, 8]})
g = df.groupby("team")["pts"]
print(g.agg("sum").to_dict())                     # one per group
print(g.transform("sum").tolist())                # aligned to original rows
df["share"] = (df["pts"] / g.transform("sum")).round(3)
df["z"] = ((df["pts"] - g.transform("mean")) / g.transform("std")).round(3)
df["cum"] = g.cumsum()
df["rank"] = g.rank(ascending=False, method="min").astype("int64")
print(df)
print(df.groupby("team").filter(lambda t: t["pts"].sum() > 10)["team"].unique().tolist())
```

`transform` with a string name is vectorised. `filter` and `apply` call Python per group.

## apply

`apply` passes each group's sub-DataFrame to your function and stitches the outputs together; the result shape
depends on what you return (a scalar, a Series, or a DataFrame). Since pandas 2.2, including the grouping columns
in the sub-frame is deprecated: pass `include_groups=False` (or select columns first). In pandas 3 the grouping
columns are excluded.

```python run
import pandas as pd

df = pd.DataFrame({"team": ["a", "b", "a", "b", "a"], "pts": [3, 5, 4, 1, 8]})
spread = df.groupby("team")[["pts"]].apply(lambda t: int(t["pts"].max() - t["pts"].min()))
print(spread.to_dict())
```

## Top-N per group, three ways

```python run
import pandas as pd

df = pd.DataFrame({"team": ["a", "b", "a", "b", "a", "b"], "player": list("pqrstu"),
                   "pts": [3, 5, 4, 1, 8, 9]})
# 1. sort then head per group (fast, vectorised)
print(df.sort_values("pts", ascending=False).groupby("team").head(2).sort_values(["team", "pts"])["player"].tolist())
# 2. nlargest per group
print(df.groupby("team")["pts"].nlargest(2).droplevel(0).index.tolist())
# 3. rank filter (handles ties explicitly)
r = df.groupby("team")["pts"].rank(ascending=False, method="first")
print(df[r <= 2].sort_values(["team", "pts"])["player"].tolist())
```

## Exercise: share of category revenue

Add a column `pct` with each product's revenue as a percentage of its category's revenue, rounded to 1, and print
the frame sorted by category then pct descending.

```python exercise id=pct
import pandas as pd

df = pd.DataFrame({"cat": ["toys", "toys", "food", "food", "food"],
                   "product": ["car", "doll", "rice", "tea", "salt"],
                   "rev": [300.0, 100.0, 50.0, 30.0, 20.0]})
# TODO
```

```text expect id=pct
    cat product    rev   pct
2  food    rice   50.0  50.0
3  food     tea   30.0  30.0
4  food    salt   20.0  20.0
0  toys     car  300.0  75.0
1  toys    doll  100.0  25.0
```

```python solution id=pct
import pandas as pd

df = pd.DataFrame({"cat": ["toys", "toys", "food", "food", "food"],
                   "product": ["car", "doll", "rice", "tea", "salt"],
                   "rev": [300.0, 100.0, 50.0, 30.0, 20.0]})
df["pct"] = (df["rev"] / df.groupby("cat")["rev"].transform("sum") * 100).round(1)
print(df.sort_values(["cat", "pct"], ascending=[True, False]))
```

## Exercise: best player per team

Print the player with the highest points per team as a dict `team -> player`, using `idxmax`.

```python exercise id=best
import pandas as pd

df = pd.DataFrame({"team": ["a", "b", "a", "b"], "player": ["p", "q", "r", "s"], "pts": [3, 5, 8, 1]})
# TODO
```

```text expect id=best
{'a': 'r', 'b': 'q'}
```

```python solution id=best
import pandas as pd

df = pd.DataFrame({"team": ["a", "b", "a", "b"], "player": ["p", "q", "r", "s"], "pts": [3, 5, 8, 1]})
idx = df.groupby("team")["pts"].idxmax()
print(dict(zip(idx.index, df.loc[idx, "player"])))
```

## Exercise: keep big groups

Keep only rows of customers with at least 2 orders, then print the remaining customer list (unique, sorted) and
the row count. Use `transform("size")` (vectorised) rather than `filter`.

```python exercise id=biggroups
import pandas as pd

o = pd.DataFrame({"cust": ["x", "y", "x", "z", "y", "x"], "amt": [5, 3, 2, 9, 1, 4]})
# TODO
```

```text expect id=biggroups
['x', 'y'] 5
```

```python solution id=biggroups
import pandas as pd

o = pd.DataFrame({"cust": ["x", "y", "x", "z", "y", "x"], "amt": [5, 3, 2, 9, 1, 4]})
kept = o[o.groupby("cust")["cust"].transform("size") >= 2]
print(sorted(kept["cust"].unique().tolist()), len(kept))
```

## Interview check

**Q: agg vs transform vs apply?**
> agg reduces to one row per group; transform returns a like-indexed result the same length as the input (for
> broadcasting group stats back to rows); apply runs arbitrary Python per group with a flexible result shape.

**Q: How do you compute percentage of group total?**
> `df.val / df.groupby(key).val.transform("sum")`.

**Q: Top 3 per group?**
> `df.sort_values(v, ascending=False).groupby(k).head(3)`, or `groupby(k)[v].nlargest(3)`, or a rank filter.

**Q: Why is groupby.apply slow?**
> Python call per group plus result concatenation. Prefer built-in aggregations and transforms.

**Q: filter vs boolean mask with transform?**
> Same result; `transform("size") >= n` is vectorised and usually faster than `filter(lambda g: len(g) >= n)`.
