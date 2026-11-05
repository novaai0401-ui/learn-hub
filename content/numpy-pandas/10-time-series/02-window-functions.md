---
title: Window functions - rolling, expanding, ewm
description: Fixed and time-based rolling windows, min_periods, center, expanding (cumulative) windows, exponentially weighted means with span/alpha/halflife, grouped rolling, and how these map to SQL window functions.
minutes: 15
objectives:
  - Compute rolling and time-based window statistics
  - Explain min_periods and why early values are NaN
  - Use ewm and grouped rolling windows
---

## Explain it like I'm 10

A **window** is a little frame you slide along your diary. A **rolling** 3-day average looks at today and the two
days before, takes the average, then slides one day forward. An **expanding** window starts at day 1 and just gets
bigger: "average of everything so far". An **exponentially weighted** average cares most about recent days and less
and less about older ones, like how you remember yesterday better than last month.

Tiny example: steps `2, 4, 6, 8`. Rolling 2-day mean: `NaN, 3, 5, 7` (the first day has no partner). Expanding
mean: `2, 3, 4, 5`.

Words used below: **min_periods** = how many values the window needs before it gives an answer; **span** /
**alpha** = how fast old values are forgotten in ewm.

## rolling

```python run
import pandas as pd

s = pd.Series([2.0, 4.0, 6.0, 8.0, 10.0])
print(pd.DataFrame({
    "roll3": s.rolling(3).mean(),
    "roll3_min1": s.rolling(3, min_periods=1).mean(),
    "centered": s.rolling(3, center=True).mean(),
    "expanding": s.expanding().mean(),
    "cumsum": s.cumsum(),
}))
```

`rolling(3)` needs 3 values (min_periods defaults to the window size), so the first two are NaN.

## Time-based windows

With a DatetimeIndex, `rolling("7D")` uses all rows in the last 7 days, however many there are: correct for
irregular data where "last 7 rows" would be wrong. Time windows default to `min_periods=1`.

```python run
import pandas as pd

idx = pd.to_datetime(["2024-01-01", "2024-01-02", "2024-01-05", "2024-01-09", "2024-01-10"])
s = pd.Series([1.0, 2.0, 3.0, 4.0, 5.0], index=idx)
print(pd.DataFrame({"rows3": s.rolling(3).sum(), "days3": s.rolling("3D").sum()}))
```

On 2024-01-09 the last 3 **days** contain only that row (sum 4); the last 3 **rows** sum 2 + 3 + 4 = 9.

## ewm

`s.ewm(span=N).mean()` uses `alpha = 2 / (N + 1)`. With the default `adjust=True` the weights are normalised over
the observed history; `adjust=False` uses the recursive form `y_t = (1 - alpha) * y_{t-1} + alpha * x_t`.

```python run
import pandas as pd

s = pd.Series([10.0, 20.0, 30.0])
print(s.ewm(alpha=0.5, adjust=False).mean().tolist())     # 10, 15, 22.5
print(s.ewm(alpha=0.5).mean().round(4).tolist())
```

## Grouped rolling and SQL equivalents

```python run
import pandas as pd

df = pd.DataFrame({"store": ["a", "a", "a", "b", "b", "b"], "sales": [1.0, 3.0, 5.0, 10.0, 20.0, 30.0]})
df["roll2"] = df.groupby("store")["sales"].transform(lambda x: x.rolling(2).mean())
df["running"] = df.groupby("store")["sales"].cumsum()
print(df)
```

| SQL | pandas |
|---|---|
| `SUM(x) OVER (PARTITION BY g ORDER BY t)` | `df.sort_values("t").groupby("g")["x"].cumsum()` |
| `AVG(x) OVER (... ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)` | `groupby("g")["x"].transform(lambda s: s.rolling(3, min_periods=1).mean())` |
| `LAG(x, 1)` | `groupby("g")["x"].shift(1)` |
| `ROW_NUMBER()` | `groupby("g").cumcount() + 1` |
| `RANK()` | `groupby("g")["x"].rank(method="min")` |

## Exercise: 7-day rolling average

For the daily `cases` series, print the 7-day rolling mean (requiring a full window) for the last 3 days, rounded to
2, as a list.

```python exercise id=roll7
import pandas as pd

cases = pd.Series([5, 7, 6, 9, 12, 10, 8, 15, 14, 11], index=pd.date_range("2024-06-01", periods=10, freq="D"), dtype="float64")
# TODO
```

```text expect id=roll7
[9.57, 10.57, 11.29]
```

```python solution id=roll7
import pandas as pd

cases = pd.Series([5, 7, 6, 9, 12, 10, 8, 15, 14, 11], index=pd.date_range("2024-06-01", periods=10, freq="D"), dtype="float64")
print(cases.rolling(7).mean().tail(3).round(2).tolist())
```

By hand: days 2 to 8 sum 7+6+9+12+10+8+15 = 67, / 7 = 9.57; next window 6+9+12+10+8+15+14 = 74 -> 10.57;
last 9+12+10+8+15+14+11 = 79 -> 11.29.

## Exercise: lag per customer

For each customer, add `prev_amt` (the previous order's amount) and `days_since` (days since their previous order),
after sorting by customer and date. Print the two new columns as lists (NaN for first orders).

```python exercise id=lag
import pandas as pd

o = pd.DataFrame({"cust": ["x", "y", "x", "x", "y"],
                  "date": pd.to_datetime(["2024-01-01", "2024-01-03", "2024-01-05", "2024-01-06", "2024-01-10"]),
                  "amt": [10.0, 5.0, 12.0, 8.0, 7.0]})
# TODO
```

```text expect id=lag
[nan, 10.0, 12.0, nan, 5.0]
[nan, 4.0, 1.0, nan, 7.0]
```

```python solution id=lag
import pandas as pd

o = pd.DataFrame({"cust": ["x", "y", "x", "x", "y"],
                  "date": pd.to_datetime(["2024-01-01", "2024-01-03", "2024-01-05", "2024-01-06", "2024-01-10"]),
                  "amt": [10.0, 5.0, 12.0, 8.0, 7.0]})
o = o.sort_values(["cust", "date"]).reset_index(drop=True)
g = o.groupby("cust")
o["prev_amt"] = g["amt"].shift(1)
o["days_since"] = g["date"].diff().dt.days
print(o["prev_amt"].tolist())
print(o["days_since"].tolist())
```

## Interview check

**Q: Why are the first values of `rolling(7).mean()` NaN?**
> min_periods defaults to the window size, so the first 6 positions do not have 7 values. Set `min_periods=1` to
> compute partial windows.

**Q: rolling(7) vs rolling("7D")?**
> Seven rows versus all rows in the last seven days; the time-based form is correct for irregular or gapped data.

**Q: What does ewm span mean?**
> A decay setting with `alpha = 2/(span+1)`; larger span means smoother, slower reaction.

**Q: How do you do LAG per group?**
> `df.sort_values([g, t]).groupby(g)[x].shift(1)`.

**Q: expanding vs cumsum?**
> `expanding()` is a window object supporting any aggregation (mean, std, max); `cumsum`/`cummax` are direct cumulative functions.
