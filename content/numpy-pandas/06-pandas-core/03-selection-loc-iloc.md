---
title: Selection with loc, iloc and friends
description: Column selection with [], label-based loc versus position-based iloc, inclusive label slices, boolean filtering with isin/between, query, at/iat, and safe assignment with loc.
minutes: 15
objectives:
  - Choose between [], loc, iloc, at and query
  - Filter rows with combined conditions
  - Assign to a subset safely in one loc call
---

## Explain it like I'm 10

Think of a cinema. **`loc`** finds a seat by its **ticket name**: "row F, seat 12". **`iloc`** finds a seat by
**counting**: "the 6th row from the front, the 12th seat from the left". If the rows are named in a weird order,
the two can point to different seats.

Tiny example: a Series with index `[10, 20, 30]` and values `a, b, c`. `s.loc[10]` is `a` (the label 10);
`s.iloc[0]` is also `a` (the first position), but `s.iloc[1]` is `b` and `s.loc[1]` is an error (there is no
label 1).

Words used below: **label** = the row/column name; **position** = 0, 1, 2... counted from the start;
**boolean filter** = keep rows where a condition is True; **inclusive** = the end is included.

## The selection cheat sheet

| Form | Selects by | Slice end | Example |
|---|---|---|---|
| `df["col"]`, `df[["a", "b"]]` | column label | | columns |
| `df[mask]`, `df[2:5]` | rows (mask or position slice) | exclusive | |
| `df.loc[rows, cols]` | labels or boolean masks | **inclusive** | `df.loc["b":"d", "x"]` |
| `df.iloc[rows, cols]` | integer positions | exclusive | `df.iloc[1:3, 0]` |
| `df.at[r, c]` / `df.iat[i, j]` | one scalar, fastest | | |
| `df.query("x > 3 and y == 'a'")` | expression string | | |

```python run
import pandas as pd

df = pd.DataFrame({"x": [5, 2, 9, 4], "y": ["a", "b", "a", "c"]}, index=["p", "q", "r", "s"])
print(df.loc["q":"r"])           # inclusive
print(df.iloc[1:3])              # same rows, exclusive end
print(df.loc[df["x"] > 3, "y"].tolist())
print(df.loc[(df["x"] > 3) & (df["y"] == "a")].index.tolist())
print(df[df["y"].isin(["b", "c"])].index.tolist(), df[df["x"].between(4, 5)].index.tolist())
print(df.query("x >= 4 and y != 'c'").index.tolist())
print(df.at["r", "x"], df.iat[0, 0])
```

## The integer-index trap

`s[k]` with an integer `k` is ambiguous. On an integer index it means the **label** k. On a non-integer index,
pandas used to fall back to the **position** k; that fallback was deprecated in pandas 2.x and removed in pandas 3
(it now raises `KeyError`). Always be explicit: `loc` for labels, `iloc` for positions.

```python run
import pandas as pd

s = pd.Series(["a", "b", "c"], index=[10, 20, 30])
print(s.loc[10], s.iloc[0])
s2 = s.sort_values(ascending=False)
print(s2.iloc[0], s2.loc[30])      # after sorting, position 0 is label 30
```

## Assigning to a subset

Do the selection and assignment in **one** `loc` call: `df.loc[mask, "col"] = value`. Chained forms like
`df[mask]["col"] = value` assign into a temporary copy. In pandas 2.x this gave `SettingWithCopyWarning`; in
pandas 3 (Copy-on-Write) it silently never modifies `df` (see module 11).

```python run
import pandas as pd

df = pd.DataFrame({"x": [5, 2, 9, 4], "flag": [False] * 4})
df.loc[df["x"] > 4, "flag"] = True
print(df)
```

## Exercise: filter and select

From `emp`, print the names (as a list) of people in `eng` or `ops` earning at least 70, sorted by salary
descending, then the salary of the person in position 2 of the original frame.

```python exercise id=emp
import pandas as pd

emp = pd.DataFrame({"name": ["ana", "bo", "cy", "dee", "eli"],
                    "dept": ["eng", "ops", "eng", "hr", "ops"],
                    "salary": [90, 65, 72, 80, 70]})
# TODO
```

```text expect id=emp
['ana', 'cy', 'eli']
72
```

```python solution id=emp
import pandas as pd

emp = pd.DataFrame({"name": ["ana", "bo", "cy", "dee", "eli"],
                    "dept": ["eng", "ops", "eng", "hr", "ops"],
                    "salary": [90, 65, 72, 80, 70]})
m = emp["dept"].isin(["eng", "ops"]) & (emp["salary"] >= 70)
print(emp.loc[m].sort_values("salary", ascending=False)["name"].tolist())
print(int(emp.iloc[2]["salary"]))
```

## Exercise: conditional update

Give everyone in `hr` a 10 percent raise and cap all salaries at 85, using `loc` and `clip`. Print the salary list.

```python exercise id=raise
import pandas as pd

emp = pd.DataFrame({"dept": ["eng", "ops", "eng", "hr", "ops"], "salary": [90.0, 65.0, 72.0, 80.0, 70.0]})
# TODO
```

```text expect id=raise
[85.0, 65.0, 72.0, 85.0, 70.0]
```

```python solution id=raise
import pandas as pd

emp = pd.DataFrame({"dept": ["eng", "ops", "eng", "hr", "ops"], "salary": [90.0, 65.0, 72.0, 80.0, 70.0]})
emp.loc[emp["dept"] == "hr", "salary"] *= 1.1
emp["salary"] = emp["salary"].clip(upper=85)
print(emp["salary"].tolist())
```

## Interview check

**Q: loc vs iloc?**
> `loc` selects by labels (and boolean masks) with inclusive slices; `iloc` by integer positions with
> exclusive slices.

**Q: Why is `df.loc["a":"c"]` inclusive?**
> Labels are not necessarily numeric or evenly spaced, so "up to but excluding c" is not well defined; pandas
> includes both endpoints.

**Q: Fastest way to read one cell?**
> `df.at[row, col]` / `df.iat[i, j]`.

**Q: How do you combine conditions?**
> `&`, `|`, `~` with parentheses around each comparison, or `query("a > 1 and b < 2")`.

**Q: Why avoid `df[df.x > 0]["y"] = 1`?**
> Chained indexing assigns to an intermediate object. Use `df.loc[df.x > 0, "y"] = 1`. Under pandas 3 Copy-on-Write
> the chained form never updates `df`.
