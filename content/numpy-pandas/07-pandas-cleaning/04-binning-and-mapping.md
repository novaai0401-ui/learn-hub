---
title: Binning and element-wise mapping
description: Turning numbers into buckets with pd.cut, pd.qcut, np.digitize and np.searchsorted, and choosing between Series.map, Series.apply, DataFrame.apply and DataFrame.map (applymap was removed in pandas 3).
minutes: 13
objectives:
  - Bin numeric values into fixed-edge or equal-count buckets and explain the edge rules
  - Pick map, apply or DataFrame.map by what each function receives
  - Replace a slow binning loop with a vectorised call
---

## Explain it like I'm 10

Imagine sorting your class by age into three groups for a sports day: "under 10", "10 to 12", "13 and over". You
draw lines on a number line at 10 and 13 and put each kid into the gap they fall in. That is **binning**: turning an
exact number into a bucket name.

There are two ways to draw the lines. **Fixed lines** that you choose (`pd.cut`): "line at 10, line at 13". Or
**fair-share lines** (`pd.qcut`): "draw the lines so every group has the same number of kids".

Tiny example: ages `3, 17, 25, 80` with lines at 18 and 65 become `child, child, adult, senior`.

**Mapping** is a lookup card: "swap every `IN` for `India`". `map` swaps one value at a time using a dictionary or
a small function; `apply` hands a function either one value or a whole row or column, depending on where you call it.

Words used below: **bin / bucket** = one group between two lines; **edge** = a line between groups; **right-closed**
= a value sitting exactly on a line goes into the group on its left, written `(18, 65]`; **quantile** = a line that
splits the data into equal-count parts; **element-wise** = one cell at a time.

## pd.cut: fixed edges

`pd.cut(x, bins, labels=...)` returns a **categorical** (ordered) Series. By default the intervals are right-closed,
`(a, b]`, so `18` falls into `(0, 18]`. Use `right=False` for `[a, b)`. Values outside every edge become NaN, a
common silent bug, so make the outer edges wide enough (or use `-np.inf` and `np.inf`). `include_lowest=True` makes
the first interval closed on the left too.

```python run
import numpy as np
import pandas as pd

age = pd.Series([3, 17, 18, 25, 64, 65, 80, 130])
grp = pd.cut(age, bins=[0, 18, 65, 120], labels=["child", "adult", "senior"])
print(grp.astype(object).where(grp.notna(), "<missing>").tolist())   # 130 is outside every bin
print(grp.isna().sum(), str(grp.dtype), grp.cat.ordered)
print(pd.cut(age, [0, 18, 65, np.inf], right=False, labels=["child", "adult", "senior"]).astype(str).tolist())
print(grp.value_counts(sort=False).tolist())
```

With `right=False`, 18 moves into "adult" and 65 into "senior". Same edges, different answers: always state which
side is closed when you talk about buckets.

## pd.qcut: equal-count buckets

`pd.qcut(x, q)` puts the edges at quantiles so each bucket holds about the same number of rows: deciles, quartiles,
"top 20 percent of customers". Repeated values can make two edges equal, which raises `ValueError: Bin edges must be
unique`; `duplicates="drop"` merges them (you then get fewer buckets), or rank first:
`pd.qcut(x.rank(method="first"), q)`.

```python run
import pandas as pd

spend = pd.Series([5, 8, 12, 20, 33, 41, 60, 95, 150])
tier = pd.qcut(spend, 3, labels=["low", "mid", "high"])
print(tier.tolist())
print(tier.value_counts(sort=False).tolist())
skewed = pd.Series([0, 0, 0, 0, 0, 1, 2, 3])
try:
    pd.qcut(skewed, 4)
except ValueError:
    print("ValueError: duplicate edges")
print(pd.qcut(skewed.rank(method="first"), 4, labels=False).tolist())
```

## The NumPy versions: digitize and searchsorted

`np.digitize(x, edges)` returns the bucket **number** for each value (0 = below the first edge). It is a thin
wrapper over `np.searchsorted(edges, x, side=...)`, which binary-searches a sorted array: O(log k) per value. Use them
for NumPy arrays or when you only need integer codes.

```python run
import numpy as np

edges = np.array([18, 65])
x = np.array([3, 17, 18, 25, 65, 80])
print(np.digitize(x, edges).tolist())                      # right=False: 18 counts as reaching the edge
print(np.digitize(x, edges, right=True).tolist())          # right=True: 18 stays below it
print(np.searchsorted(edges, x, side="right").tolist(), np.searchsorted(edges, x, side="left").tolist())
labels = np.array(["child", "adult", "senior"])
print(labels[np.digitize(x, edges)].tolist())              # codes -> names with fancy indexing
```

## map, apply and DataFrame.map

| Call | Function receives | Typical use |
|---|---|---|
| `s.map(dict_or_Series)` | each value, looked up | recoding; unmatched values become NaN |
| `s.map(func)` | each value | element-wise function |
| `s.apply(func)` | each value (like `map` with a function) | also accepts extra `args=` |
| `df.apply(func)` / `axis=1` | a whole column / a whole row as a Series | per-column summaries; row logic (slow) |
| `df.map(func)` | each cell | formatting every cell |
| `df.applymap(func)` | | deprecated in pandas 2.1, **removed in pandas 3**: use `df.map` |
| `s.replace(dict)` | each value | like `map(dict)` but unmatched values are **kept** |

All of these call Python once per element (or row), so they are convenience tools. For speed, prefer `map(dict)`
(a hash lookup done in C), `pd.cut`, `np.select`, or arithmetic on whole columns.

```python run
import pandas as pd

country = pd.Series(["IN", "US", "FR", "IN"])
print(country.map({"IN": "India", "US": "USA"}).isna().tolist())     # FR has no entry -> missing
print(country.replace({"IN": "India", "US": "USA"}).tolist())        # FR kept
df = pd.DataFrame({"a": [1.234, 2.5], "b": [3.0, 4.75]})
print(df.apply(lambda col: round(float(col.max() - col.min()), 3)).to_dict())   # one call per column
print(df.map(lambda v: f"{v:.1f}").values.tolist())                             # one call per cell
print(hasattr(pd.DataFrame, "map"))
```

## Exercise: age bands

Band `ages` into `"0-17"`, `"18-64"` and `"65+"` with `pd.cut` so that 18 lands in `"18-64"` and 65 in `"65+"`.
Print the band list, then the count per band in band order as a list.

```python exercise id=bands
import numpy as np
import pandas as pd

ages = pd.Series([4, 17, 18, 40, 64, 65, 90])
# TODO
```

```text expect id=bands
['0-17', '0-17', '18-64', '18-64', '18-64', '65+', '65+']
[2, 3, 2]
```

```python solution id=bands
import numpy as np
import pandas as pd

ages = pd.Series([4, 17, 18, 40, 64, 65, 90])
band = pd.cut(ages, [0, 18, 65, np.inf], right=False, labels=["0-17", "18-64", "65+"])
print(band.astype(str).tolist())
print(band.value_counts(sort=False).tolist())
```

By hand: with left-closed intervals `[0, 18)`, `[18, 65)`, `[65, inf)`, 17 is in the first, 18 and 64 in the second,
65 in the third. Counts: {4, 17}, {18, 40, 64}, {65, 90}.

## Exercise: vectorise a grading loop

Replace the loop with `np.digitize` and a label array, print whether the results match, and print the grades.

```python exercise id=grades
import numpy as np

scores = np.array([95, 72, 88, 59, 60, 80, 100], dtype=np.int64)

def slow(scores):
    out = []
    for s in scores:
        out.append("A" if s >= 90 else "B" if s >= 80 else "C" if s >= 60 else "F")
    return out

# TODO: fast = ...
```

```text expect id=grades
True
['A', 'C', 'B', 'F', 'C', 'B', 'A']
```

```python solution id=grades
import numpy as np

scores = np.array([95, 72, 88, 59, 60, 80, 100], dtype=np.int64)

def slow(scores):
    out = []
    for s in scores:
        out.append("A" if s >= 90 else "B" if s >= 80 else "C" if s >= 60 else "F")
    return out

labels = np.array(["F", "C", "B", "A"])
fast = labels[np.digitize(scores, [60, 80, 90])].tolist()
print(fast == slow(scores))
print(fast)
```

By hand: with `right=False`, a score equal to an edge counts as reaching it, so 60 is C and 80 is B, matching `>=`.

## Interview check

**Q: cut vs qcut?**
> `cut` uses edges you choose (equal-width if you pass an integer); `qcut` puts edges at quantiles so each bin has
> about the same count. Both return an ordered categorical.

**Q: A value equal to an edge: which bin?**
> `pd.cut` defaults to right-closed `(a, b]`, so it goes left; `right=False` flips that. Values outside all edges
> become NaN, so use `-np.inf`/`np.inf` outer edges.

**Q: qcut raised "Bin edges must be unique". Why and fix?**
> Many repeated values put two quantiles at the same number. Use `duplicates="drop"` (fewer bins) or qcut the
> `rank(method="first")`.

**Q: map vs apply vs applymap?**
> `Series.map` is element-wise with a dict, Series or function; `apply` on a Series is element-wise with a function,
> on a DataFrame it passes whole columns or rows; element-wise over a DataFrame is `DataFrame.map`, since `applymap`
> was deprecated in 2.1 and removed in pandas 3.

**Q: map(dict) vs replace(dict)?**
> `map` turns unmatched values into NaN; `replace` leaves them unchanged. `map(dict)` is also the fast path for
> lookups.
