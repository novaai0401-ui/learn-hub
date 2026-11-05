---
title: merge and join
description: Relational joins in pandas - inner, left, right, outer and cross; on, left_on/right_on, suffixes, indicator for anti-joins, validate for cardinality, index joins with join, merge_asof for nearest-time matches, and the row-explosion trap.
minutes: 16
objectives:
  - Write every join type and predict its row count
  - Find unmatched rows (anti-join) with indicator
  - Guard against duplicate keys with validate
---

## Explain it like I'm 10

You have two lists. List 1: kids and their **class** number. List 2: class numbers and their **teacher**.
**Merging** glues the lists together wherever the class number matches, so each kid gets their teacher's name.

* **inner**: only kids whose class is on both lists.
* **left**: every kid; if their class has no teacher listed, the teacher box is empty.
* **outer**: everyone from both lists, empty boxes wherever something is missing.

Tiny example: kids `(ana, 1), (bo, 2)`, teachers `(1, Ms Rao)`. Inner join: `ana, 1, Ms Rao`. Left join adds
`bo, 2, NaN`.

Words used below: **key** = the column you match on; **many-to-one** = many rows on the left match one on the
right; **anti-join** = rows that did NOT find a match.

## merge is SQL JOIN

```python run
import pandas as pd

orders = pd.DataFrame({"order_id": [1, 2, 3, 4], "cust_id": [10, 20, 10, 40], "amt": [50, 20, 30, 70]})
custs = pd.DataFrame({"cust_id": [10, 20, 30], "name": ["ana", "bo", "cy"]})
for how in ["inner", "left", "right", "outer"]:
    m = orders.merge(custs, on="cust_id", how=how)
    print(how, len(m), m["order_id"].tolist())
both = orders.merge(custs, on="cust_id", how="outer", indicator=True)
print(both[["order_id", "cust_id", "_merge"]])
```

`indicator=True` adds `_merge` with `left_only`, `right_only` or `both`, which is how you write an
**anti-join**: orders without a customer are `both[both._merge == "left_only"]`.

## Cardinality: validate or explode

If the key is duplicated on both sides, each left row pairs with every matching right row (a many-to-many join
multiplies rows). `validate="many_to_one"` (or `"1:1"`, `"1:m"`, `"m:1"`) raises `MergeError` instead of silently
exploding. Always check row counts before and after a join.

```python run
import pandas as pd

left = pd.DataFrame({"k": ["a", "a", "b"], "x": [1, 2, 3]})
right = pd.DataFrame({"k": ["a", "a", "b"], "y": [10, 20, 30]})
print(len(left.merge(right, on="k")))               # 2*2 + 1 = 5 rows
try:
    left.merge(right, on="k", validate="many_to_one")
except pd.errors.MergeError as e:
    print("MergeError")
```

## Different key names, suffixes, index joins

```python run
import pandas as pd

a = pd.DataFrame({"id": [1, 2], "val": [5, 6]})
b = pd.DataFrame({"user_id": [1, 2], "val": [7, 8]})
m = a.merge(b, left_on="id", right_on="user_id", suffixes=("_a", "_b"))
print(m.columns.tolist())
ia = a.set_index("id"); ib = b.set_index("user_id")
print(ia.join(ib, lsuffix="_a", rsuffix="_b"))       # join = merge on the index, default how="left"
print(len(a.merge(b, how="cross")))
```

## merge_asof: nearest earlier match

For time series, `pd.merge_asof(left, right, on="time", by="ticker", direction="backward")` matches each left row
to the last right row at or before its time (the latest quote before each trade). Both sides must be sorted by
the `on` key.

```python run
import pandas as pd

trades = pd.DataFrame({"t": [2, 5, 9], "qty": [100, 50, 70]})
quotes = pd.DataFrame({"t": [1, 4, 8, 10], "px": [10.0, 10.5, 11.0, 11.2]})
print(pd.merge_asof(trades, quotes, on="t"))
```

## Exercise: customers without orders

Print the names (sorted list) of customers who placed no orders, using a left merge with `indicator=True`, then the
total amount per customer name for those who did order, as a dict.

```python exercise id=antijoin
import pandas as pd

orders = pd.DataFrame({"cust_id": [10, 20, 10, 40], "amt": [50, 20, 30, 70]})
custs = pd.DataFrame({"cust_id": [10, 20, 30, 50], "name": ["ana", "bo", "cy", "dee"]})
# TODO
```

```text expect id=antijoin
['cy', 'dee']
{'ana': 80, 'bo': 20}
```

```python solution id=antijoin
import pandas as pd

orders = pd.DataFrame({"cust_id": [10, 20, 10, 40], "amt": [50, 20, 30, 70]})
custs = pd.DataFrame({"cust_id": [10, 20, 30, 50], "name": ["ana", "bo", "cy", "dee"]})
m = custs.merge(orders, on="cust_id", how="left", indicator=True)
print(sorted(m.loc[m["_merge"] == "left_only", "name"].tolist()))
paid = m[m["_merge"] == "both"]
print({k: int(v) for k, v in paid.groupby("name")["amt"].sum().items()})
```

## Exercise: predict the row count

Without running first, predict the row count of each join, then print them: inner, left, outer, between `L` and `R`.

```python exercise id=rowcount
import pandas as pd

L = pd.DataFrame({"k": [1, 1, 2, 3]})
R = pd.DataFrame({"k": [1, 2, 2, 4]})
# TODO
```

```text expect id=rowcount
4 5 6
```

```python solution id=rowcount
import pandas as pd

L = pd.DataFrame({"k": [1, 1, 2, 3]})
R = pd.DataFrame({"k": [1, 2, 2, 4]})
print(len(L.merge(R, on="k")), len(L.merge(R, on="k", how="left")), len(L.merge(R, on="k", how="outer")))
```

By hand: key 1 gives 2x1 = 2 rows, key 2 gives 1x2 = 2, so inner = 4; left adds the unmatched 3: 5; outer adds 4 too: 6.

## Interview check

**Q: merge vs join vs concat?**
> `merge` is a column-key relational join; `join` is a convenience for joining on the index (left by default);
> `concat` stacks objects along an axis, aligning the other axis.

**Q: How do you find rows in A not in B?**
> `A.merge(B, on=k, how="left", indicator=True).query('_merge == "left_only"')`, or `A[~A.k.isin(B.k)]`.

**Q: My join produced more rows than the left table. Why?**
> Duplicate keys on the right (one-to-many or many-to-many). Use `validate="m:1"` and deduplicate first.

**Q: What is merge_asof for?**
> Nearest-key joins on sorted data (latest price before each trade), with `by=` for groups and `tolerance=`.

**Q: Why might a merge on an int key match nothing?**
> Dtype mismatch, e.g. int on one side and string on the other (pandas raises for clearly incompatible types,
> but `"10"` vs `10` after a CSV read is a classic); normalise dtypes first.
