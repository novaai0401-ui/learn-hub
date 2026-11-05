---
title: Datetimes and resampling
description: to_datetime and formats, Timestamp and Timedelta, the .dt accessor, DatetimeIndex slicing, date_range and offset aliases (ME, QE, YE, h, min), resample for downsampling and upsampling, shift versus diff versus pct_change, time zones, and pandas 3 datetime resolution changes.
minutes: 16
objectives:
  - Parse and manipulate datetimes safely
  - Resample time series with the current offset aliases
  - Handle time zones and know what changed in pandas 3
---

## Explain it like I'm 10

A **time series** is a diary of numbers: how many steps you walked each day. pandas can read dates written as
text ("2024-03-05") and turn them into real **dates** it understands, so it can answer "what day of the week?" or
"how many days between?".

**Resampling** is changing how often the diary is written: turning daily steps into **monthly** totals
(**downsampling**), or turning monthly numbers into daily ones by repeating or filling in (**upsampling**).

Tiny example: steps on Jan 1 = 3, Jan 2 = 5, Feb 1 = 4. Monthly totals: January 8, February 4.

Words used below: **Timestamp** = one moment in time; **Timedelta** = a length of time (3 days); **offset alias** =
a short code for a frequency (`D` day, `h` hour, `ME` month end); **time zone** = which clock the time is on (UTC,
Asia/Kolkata); **shift** = move the values down by some rows (yesterday's value next to today's).

## Parsing and the .dt accessor

```python run
import pandas as pd

s = pd.Series(["2024-03-05", "2024-03-09 14:30", "not a date"])
d = pd.to_datetime(s, errors="coerce", format="mixed")
print(d.isna().tolist())
d = d.dropna()
print(d.dt.year.tolist(), d.dt.day_name().tolist(), d.dt.hour.tolist())
print((d.iloc[1] - d.iloc[0]), (d.iloc[1] - d.iloc[0]).total_seconds() / 3600)
print(pd.Timestamp("2024-01-31") + pd.DateOffset(months=1), pd.Timestamp("2024-01-31") + pd.Timedelta(days=30))
print(pd.to_datetime("05/03/2024", format="%d/%m/%Y").strftime("%Y-%m-%d"))
```

Always pass an explicit `format=` for known layouts: it is faster and avoids day/month ambiguity
(`05/03/2024` is 5 March in India and 3 May in the US). `DateOffset(months=1)` respects calendars (31 Jan + 1 month =
29 Feb 2024); `Timedelta` is a fixed duration.

## DatetimeIndex, slicing and resample

```python run
import pandas as pd

idx = pd.date_range("2024-01-29", periods=8, freq="D")
ts = pd.DataFrame({"steps": [3, 5, 4, 6, 2, 8, 7, 1]}, index=idx)
print(ts.loc["2024-02"])                          # partial-string slicing: all of February
print(ts.resample("W").sum())                     # weekly, weeks ending Sunday
print(ts.resample("ME").agg(["sum", "mean"]))     # month end
m = ts.resample("ME").sum()
print(m.resample("D").ffill().shape)              # upsample month-ends back to days
```

Offset aliases changed: pandas 2.2 deprecated and pandas 3 **removed** `M`, `Q`, `Y`, `BM`... in favour of
`ME`, `QE`, `YE`, `BME` (month **end**; `MS` is month start), and lowercase `h`, `min`, `s`, `ms` for hours and
smaller: uppercase `H` and `T` (and `L`, `U`, `N`) were deprecated in 2.2 and **removed** in pandas 3; on pandas 3.0.2 `freq="S"` also raises `ValueError`.

## shift, diff, pct_change

```python run
import pandas as pd

p = pd.Series([100.0, 102.0, 99.0, 105.0], index=pd.date_range("2024-01-01", periods=4, freq="D"))
print(pd.DataFrame({"p": p, "prev": p.shift(1), "diff": p.diff(), "pct": p.pct_change().round(4)}))
print(p.shift(1, freq="D").index[0].strftime("%Y-%m-%d"))   # shift the index instead of the values
```

## Time zones

Naive timestamps have no zone. `tz_localize` attaches one (says "these clocks were in Kolkata"); `tz_convert`
changes the display zone of an aware timestamp. Store in UTC, convert for display. pandas 3 uses the standard
library `zoneinfo` by default (pytz is no longer required).

```python run
import pandas as pd

t = pd.Series(pd.to_datetime(["2024-03-10 09:00", "2024-03-10 18:30"]))
ist = t.dt.tz_localize("Asia/Kolkata")
print(ist.dt.tz_convert("UTC").dt.strftime("%Y-%m-%d %H:%M %Z").tolist())
```

## pandas 3: datetime resolution

```python
# pandas 3.x behaviour (static; pandas 2.2 in the browser always uses ns)
pd.to_datetime(["2024-01-01"]).dtype       # datetime64[us]  (was datetime64[ns])
pd.Series([datetime(2024, 1, 1)]).dtype    # datetime64[us]
ser.astype("int64")                        # now microseconds since epoch, 1000x smaller than before
ser.dt.as_unit("ns").astype("int64")       # be explicit about the unit
```

Microsecond default means dates outside 1677-2262 (the ns limit) now parse; code that converts datetimes to integer
epochs must state the unit.

## Exercise: monthly revenue

Parse `date` with an explicit `format`, set it as the index, resample to month end, and print total revenue per month
as a list, then the month name of the best month.

```python exercise id=monthly
import pandas as pd

df = pd.DataFrame({"date": ["03/01/2024", "15/01/2024", "02/02/2024", "28/02/2024", "10/03/2024"],
                   "rev": [100, 50, 300, 20, 90]})
# TODO
```

```text expect id=monthly
[150, 320, 90]
February
```

```python solution id=monthly
import pandas as pd

df = pd.DataFrame({"date": ["03/01/2024", "15/01/2024", "02/02/2024", "28/02/2024", "10/03/2024"],
                   "rev": [100, 50, 300, 20, 90]})
df["date"] = pd.to_datetime(df["date"], format="%d/%m/%Y")
m = df.set_index("date")["rev"].resample("ME").sum()
print(m.tolist())
print(m.idxmax().month_name())
```

## Exercise: day-over-day change

For the daily `visits` series, print the day with the largest percentage increase over the previous day (as
`YYYY-MM-DD`) and that increase in percent rounded to 1.

```python exercise id=dod
import pandas as pd

visits = pd.Series([200, 220, 180, 270, 260], index=pd.date_range("2024-05-01", periods=5, freq="D"))
# TODO
```

```text expect id=dod
2024-05-04 50.0
```

```python solution id=dod
import pandas as pd

visits = pd.Series([200, 220, 180, 270, 260], index=pd.date_range("2024-05-01", periods=5, freq="D"))
ch = visits.pct_change() * 100
print(ch.idxmax().strftime("%Y-%m-%d"), round(float(ch.max()), 1))
```

## Interview check

**Q: How do you resample daily data to monthly?**
> With a DatetimeIndex: `df.resample("ME").sum()` (or `MS` for month start labels); or `groupby(pd.Grouper(key="date", freq="ME"))` without setting the index.

**Q: shift vs diff vs pct_change?**
> shift moves values by n periods (lags), diff is `x - x.shift()`, pct_change is `x / x.shift() - 1`.

**Q: tz_localize vs tz_convert?**
> localize attaches a zone to naive times; convert changes the zone of aware times. Store UTC.

**Q: What changed about datetimes in pandas 3?**
> Default resolution inference: strings and Python datetimes become `datetime64[us]` instead of ns; integer
> conversions change by 1000x; old offset aliases like `M` are removed in favour of `ME`.

**Q: DateOffset vs Timedelta?**
> DateOffset is calendar-aware (months, business days); Timedelta is a fixed number of nanoseconds/microseconds.
