---
title: concat
description: Stacking DataFrames vertically and horizontally with pd.concat - axis, join inner/outer, keys and MultiIndex, ignore_index, the quadratic append-in-a-loop trap, and dtype changes when columns do not line up.
minutes: 11
objectives:
  - Stack frames by rows and by columns
  - Label sources with keys
  - Build large frames efficiently
---

## Explain it like I'm 10

**concat** is putting sheets of paper together. `axis=0` puts one sheet **under** the other (more rows);
`axis=1` puts them **side by side** (more columns). If one sheet has a column the other does not, the empty space
is filled with "don't know" (NaN).

Tiny example: January sales (2 rows) concat February sales (3 rows) = 5 rows.

Words used below: **keys** = little labels saying which sheet each row came from; **ignore_index** = renumber the
rows 0, 1, 2... instead of keeping each sheet's old numbers.

## Rows and columns

```python run
import pandas as pd

jan = pd.DataFrame({"sku": ["a", "b"], "units": [3, 5]})
feb = pd.DataFrame({"sku": ["a", "c", "d"], "units": [4, 1, 2], "promo": [True, False, True]})
print(pd.concat([jan, feb]))                          # index repeats 0,1,0,1,2; promo NaN for jan
print(pd.concat([jan, feb], ignore_index=True).index.tolist())
print(pd.concat([jan, feb], join="inner").columns.tolist())
both = pd.concat([jan, feb], keys=["jan", "feb"], names=["month", None])
print(both.loc["feb", "units"].tolist())
print(pd.concat([jan.set_index("sku"), feb.set_index("sku")[["promo"]]], axis=1))  # aligns on index
```

Note that `units` in the vertical concat stays int64 (both sides have it), but `promo` becomes object (mix of bool
and NaN). Watch for such dtype changes.

## Never grow a DataFrame in a loop

`DataFrame.append` was removed in pandas 2.0. Concatenating inside a loop copies everything each time (quadratic).
Build a list of frames (or of dicts) and call `pd.concat` / `pd.DataFrame` **once**.

```python run
import pandas as pd

parts = [pd.DataFrame({"batch": [i] * 2, "v": [i, i * 10]}) for i in range(3)]
print(pd.concat(parts, ignore_index=True))
rows = [{"i": i, "sq": i * i} for i in range(4)]
print(pd.DataFrame(rows)["sq"].tolist())
```

## Exercise: combine monthly files

Combine the three monthly frames with a `month` column taken from `keys` (use `names=` then `reset_index`), renumbered
rows, and print the total units per month in month order (`jan`, `feb`, `mar`) as a list.

```python exercise id=months
import pandas as pd

frames = {
    "jan": pd.DataFrame({"units": [3, 5]}),
    "feb": pd.DataFrame({"units": [4]}),
    "mar": pd.DataFrame({"units": [1, 2, 6]}),
}
# TODO
```

```text expect id=months
6 ['jan', 'feb', 'mar']
[8, 4, 9]
```

```python solution id=months
import pandas as pd

frames = {
    "jan": pd.DataFrame({"units": [3, 5]}),
    "feb": pd.DataFrame({"units": [4]}),
    "mar": pd.DataFrame({"units": [1, 2, 6]}),
}
df = pd.concat(frames.values(), keys=frames.keys(), names=["month", "row"]).reset_index(level="month").reset_index(drop=True)
print(len(df), df["month"].unique().tolist())
print(df.groupby("month", sort=False)["units"].sum().tolist())
```

## Interview check

**Q: concat vs merge?**
> concat stacks along an axis and aligns the other axis by labels; merge matches rows by key values.

**Q: What does `join="inner"` do in concat?**
> Keeps only the columns (for axis=0) present in all inputs, instead of the union.

**Q: How do you know which source a row came from?**
> `keys=[...]` creates an outer index level; `names=` names it; `reset_index` turns it into a column.

**Q: Why is appending in a loop slow?**
> Each concat copies all existing data: O(n^2). Collect pieces and concat once.

**Q: Why did my bool column turn into object after concat?**
> Missing values were introduced for frames without that column; use the nullable `boolean` dtype to keep it boolean.
