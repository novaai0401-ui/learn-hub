---
title: Live-coding tasks
description: The data-manipulation tasks most often set in live interviews - sessionisation, cohort retention, second-highest per group, running totals with resets, gaps and islands, and a NumPy-only task - each as a checked exercise with a talk-track.
minutes: 30
objectives:
  - Solve classic live-coding data tasks with vectorised pandas
  - Narrate assumptions, edge cases and complexity while coding
---

## Explain it like I'm 10

In a live-coding interview someone watches you solve a puzzle on real-looking data. The trick is to say your plan
out loud first ("I will sort by time, then mark where a new visit starts, then count"), check a tiny example by
hand, and only then type. Each task below comes with that plan.

Words used below: **session** = a burst of activity with no long gap; **cohort** = a group of users who started in
the same month; **retention** = what share of a cohort comes back later; **gaps and islands** = finding runs of
consecutive values.

## The talk-track for any task

1. Restate the input and output, including the grain ("one row per user per session").
2. Ask about ties, missing values, time zones, duplicates.
3. Plan the steps in words; mention the vectorised building blocks (sort, shift, cumsum, groupby).
4. Code on a tiny example, check by hand, then state complexity (mostly O(n log n) for the sort).

## Task 1: sessionisation

A new session starts when a user's gap since their previous event exceeds 30 minutes. The pattern
**"flag the start of each group, then cumsum the flags"** solves many problems.

```python run
import pandas as pd

ev = pd.DataFrame({"user": ["a", "a", "a", "b", "a", "b"],
                   "t": pd.to_datetime(["2024-01-01 10:00", "2024-01-01 10:10", "2024-01-01 11:00",
                                        "2024-01-01 10:05", "2024-01-01 11:20", "2024-01-01 12:00"])})
ev = ev.sort_values(["user", "t"]).reset_index(drop=True)
gap = ev.groupby("user")["t"].diff()
new = gap.isna() | (gap > pd.Timedelta(minutes=30))
ev["session"] = new.groupby(ev["user"]).cumsum()
print(ev.assign(t=ev["t"].dt.strftime("%H:%M")))
```

```python exercise id=sessions
import pandas as pd

ev = pd.DataFrame({"user": ["u", "u", "u", "v", "v", "u"],
                   "t": pd.to_datetime(["2024-01-01 09:00", "2024-01-01 09:20", "2024-01-01 10:30",
                                        "2024-01-01 09:00", "2024-01-01 09:45", "2024-01-01 10:40"])})
# TODO: number of sessions per user (30 minute gap rule) as a dict
```

```text expect id=sessions
{'u': 2, 'v': 2}
```

```python solution id=sessions
import pandas as pd

ev = pd.DataFrame({"user": ["u", "u", "u", "v", "v", "u"],
                   "t": pd.to_datetime(["2024-01-01 09:00", "2024-01-01 09:20", "2024-01-01 10:30",
                                        "2024-01-01 09:00", "2024-01-01 09:45", "2024-01-01 10:40"])})
ev = ev.sort_values(["user", "t"])
gap = ev.groupby("user")["t"].diff()
start = gap.isna() | (gap > pd.Timedelta(minutes=30))
print({k: int(v) for k, v in start.groupby(ev["user"]).sum().items()})
```

By hand: u has 09:00, 09:20 (gap 20), 10:30 (gap 70, new), 10:40 (gap 10): 2 sessions. v: 09:00, 09:45 (gap 45, new): 2.

## Task 2: second-highest salary per department

```python exercise id=second
import pandas as pd

emp = pd.DataFrame({"dept": ["eng", "eng", "eng", "ops", "ops", "hr"],
                    "name": ["a", "b", "c", "d", "e", "f"],
                    "salary": [100, 90, 100, 70, 60, 50]})
# TODO: dense rank within dept, keep rank 2, print dict dept -> sorted list of names (depts with no second are absent)
```

```text expect id=second
{'eng': ['b'], 'ops': ['e']}
```

```python solution id=second
import pandas as pd

emp = pd.DataFrame({"dept": ["eng", "eng", "eng", "ops", "ops", "hr"],
                    "name": ["a", "b", "c", "d", "e", "f"],
                    "salary": [100, 90, 100, 70, 60, 50]})
r = emp.groupby("dept")["salary"].rank(method="dense", ascending=False)
sec = emp[r == 2]
print({d: sorted(g["name"]) for d, g in sec.groupby("dept")})
```

`method="dense"` matters: with two people at 100 in eng, "second highest salary" is 90, not the other 100.

## Task 3: monthly cohort retention

```python exercise id=cohort
import pandas as pd

act = pd.DataFrame({"user": ["a", "a", "b", "b", "c", "a", "c", "d"],
                    "month": ["2024-01", "2024-02", "2024-01", "2024-03", "2024-02", "2024-03", "2024-03", "2024-02"]})
# TODO: cohort = first month per user; months_since = month index difference;
# print a cohort x months_since table of distinct-user counts (fill 0), as a DataFrame
```

```text expect id=cohort
months_since  0  1  2
cohort               
2024-01       2  1  2
2024-02       2  1  0
```

```python solution id=cohort
import pandas as pd

act = pd.DataFrame({"user": ["a", "a", "b", "b", "c", "a", "c", "d"],
                    "month": ["2024-01", "2024-02", "2024-01", "2024-03", "2024-02", "2024-03", "2024-03", "2024-02"]})
p = pd.PeriodIndex(act["month"], freq="M")
act["m"] = p.year * 12 + p.month
act["cohort"] = act.groupby("user")["month"].transform("min")
act["months_since"] = act["m"] - act.groupby("user")["m"].transform("min")
table = act.pivot_table(index="cohort", columns="months_since", values="user", aggfunc="nunique", fill_value=0)
print(table)
```

By hand: cohort Jan = {a, b}: month 1 only a is active, month 2 both a and b. Cohort Feb = {c, d}: month 1 only c.

## Task 4: gaps and islands

Find runs of consecutive login days per user and report the longest streak.

```python exercise id=streak
import pandas as pd

log = pd.DataFrame({"user": ["x"] * 6 + ["y"] * 3,
                    "day": pd.to_datetime(["2024-01-01", "2024-01-02", "2024-01-03", "2024-01-05", "2024-01-06", "2024-01-08",
                                           "2024-01-01", "2024-01-03", "2024-01-04"])})
# TODO: longest consecutive-day streak per user, as a dict
```

```text expect id=streak
{'x': 3, 'y': 2}
```

```python solution id=streak
import pandas as pd

log = pd.DataFrame({"user": ["x"] * 6 + ["y"] * 3,
                    "day": pd.to_datetime(["2024-01-01", "2024-01-02", "2024-01-03", "2024-01-05", "2024-01-06", "2024-01-08",
                                           "2024-01-01", "2024-01-03", "2024-01-04"])})
log = log.sort_values(["user", "day"])
new_run = log.groupby("user")["day"].diff().dt.days.ne(1)
log["run"] = new_run.cumsum()
streaks = log.groupby(["user", "run"]).size()
print({u: int(v) for u, v in streaks.groupby(level="user").max().items()})
```

## Task 5: NumPy only - rolling z-score anomalies

Flag points whose value is more than 2 standard deviations from the mean of the **previous** 4 points.

```python exercise id=anomaly
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view

x = np.array([10.0, 11.0, 10.0, 12.0, 11.0, 30.0, 11.0, 10.0, 12.0, 11.0])
# TODO: print the indices flagged, as a list
```

```text expect id=anomaly
[5]
```

```python solution id=anomaly
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view

x = np.array([10.0, 11.0, 10.0, 12.0, 11.0, 30.0, 11.0, 10.0, 12.0, 11.0])
w = 4
win = sliding_window_view(x, w)[:-1]          # window ending just before each point from index w
mu, sd = win.mean(axis=1), win.std(axis=1)
z = np.abs(x[w:] - mu) / sd
print((np.nonzero(z > 2)[0] + w).tolist())
```

Check by hand: before index 5 the window is [10, 11, 10, 12] (mean 10.75, std 0.83), so 30 has z of about 23.
Before index 6 the window is [10, 12, 11, 30] (mean 15.75, std 8.26), so 11 is not flagged. Note how the outlier
inflates later windows' std, a known weakness of mean/std; the robust alternative uses the median and MAD.

## Interview check

**Q: What is the "flag then cumsum" pattern?**
> Mark rows where a new group starts (boolean), then `cumsum` gives a group id; used for sessions, islands, resets.

**Q: rank methods?**
> `average`, `min` (SQL RANK), `dense` (DENSE_RANK), `first` (ROW_NUMBER order), `max`.

**Q: How do you compute months between periods?**
> `year * 12 + month` difference, or Period arithmetic (`(p2 - p1).n`).

**Q: Complexity of these solutions?**
> Dominated by the sort, O(n log n); the rest is linear vectorised work.

**Q: Why previous-window z-scores, not centred?**
> A centred window includes the point itself (and future data), which leaks information and hides the anomaly.
