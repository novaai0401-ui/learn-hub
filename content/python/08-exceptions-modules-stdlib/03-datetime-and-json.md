---
title: datetime and json
description: Naive vs aware datetimes, timedelta arithmetic, ISO parsing/formatting, and json dumps/loads with custom encoders.
minutes: 12
objectives:
  - Do date arithmetic with timedelta and timezone-aware datetimes
  - Parse and format with fromisoformat/strftime
  - Serialize custom types with json default= and object_hook=
---

## Explain it like I'm 10

Two everyday tools. datetime handles dates and times: adding days, measuring gaps, and time zones. json turns Python data into text other programs and websites understand, and back.

For dates, think of a wall calendar plus a stopwatch: count forward 2 days, or time how long since the 1st. Time zones are friends in other countries: "noon here" is "half past five there", but the same moment. For json, think of packing a suitcase with a strict list of allowed items; odd things like dates must be turned into text first.

Tiny example: 28 February 2024 plus 2 days is 1 March, because 2024 is a leap year. Noon UTC is 17:30 in India, and Python agrees it is the same instant. The dict key 1 saved to json comes back as the text "1", because json keys are always text.

Words to know:
- **date / datetime**: a day / a day plus a time.
- **timedelta**: a length of time.
- **Naive / aware**: without / with time zone information.
- **UTC**: the world's reference time zone.
- **ISO format**: standard date text, like 2024-03-10.
- **strftime / strptime**: date to text / text to date.
- **JSON**: a common text format for data.
- **dumps / loads**: data to JSON text / back again.
- **default / object_hook**: helpers for unusual types.

## datetime basics

Use fixed dates in code you want to test. `datetime.now()` is not deterministic.

```python run
from datetime import date, datetime, timedelta, timezone

d = date(2024, 2, 28)
print(d + timedelta(days=1), d + timedelta(days=2))      # leap year
print(d.isoformat(), d.weekday(), d.strftime("%a %d %b %Y"))

dt = datetime(2024, 3, 10, 14, 30)
print(dt - datetime(2024, 3, 1), (dt - datetime(2024, 3, 1)).total_seconds())
print(datetime.fromisoformat("2024-03-10T14:30:00").hour)
print(datetime.strptime("10/03/2024", "%d/%m/%Y").date())
```

## Naive vs aware

A **naive** datetime has no `tzinfo`; an **aware** one does. You can't compare or subtract the
two. Store and compute in UTC, convert to local time only for display.

```python run
from datetime import datetime, timezone, timedelta

utc = datetime(2024, 6, 1, 12, 0, tzinfo=timezone.utc)
ist = timezone(timedelta(hours=5, minutes=30), "IST")
print(utc.isoformat())
print(utc.astimezone(ist).isoformat())
print(utc == utc.astimezone(ist))         # same instant
try:
    utc - datetime(2024, 6, 1)
except TypeError as e:
    print("TypeError:", e)
```

> `zoneinfo.ZoneInfo("Europe/Paris")` gives DST-aware zones but needs tz data, which may be
> missing in some runtimes (like the browser); fixed offsets always work.

## json

| Python | JSON |
|---|---|
| dict | object (keys become strings!) |
| list, tuple | array |
| str / int, float / True / None | string / number / true / null |

```python run
import json

data = {"name": "Ann", "tags": ("a", "b"), "active": True, "score": None, 1: "one"}
s = json.dumps(data)          # sort_keys=True would fail: int vs str keys
print(s)
back = json.loads(s)
print(back["tags"], back["1"], type(back["tags"]).__name__)   # tuple -> list, 1 -> "1"
print(json.dumps({"b": 1, "a": [1, 2]}, indent=2, sort_keys=True))
try:
    json.dumps({"s": {1, 2}})
except TypeError as e:
    print("TypeError:", e)
```

## Custom types

```python run
import json
from datetime import date
from decimal import Decimal

def default(o):
    if isinstance(o, date):
        return {"__date__": o.isoformat()}
    if isinstance(o, Decimal):
        return str(o)
    raise TypeError(f"not serializable: {type(o).__name__}")

def hook(d):
    if "__date__" in d:
        return date.fromisoformat(d["__date__"])
    return d

s = json.dumps({"due": date(2024, 5, 1), "amt": Decimal("9.99")}, default=default)
print(s)
print(json.loads(s, object_hook=hook))
```

## Exercise 1: business days

Count weekdays (Mon–Fri) from `start` to `end` inclusive.

```python exercise id=bizdays
from datetime import date, timedelta
start, end = date(2024, 3, 1), date(2024, 3, 14)
# TODO
```

```text expect id=bizdays
10
```

```python solution id=bizdays
from datetime import date, timedelta
start, end = date(2024, 3, 1), date(2024, 3, 14)
days = (end - start).days + 1
print(sum(1 for i in range(days) if (start + timedelta(days=i)).weekday() < 5))
```

## Exercise 2: round-trip a dataclass

Serialize a list of `Event` dataclasses to JSON (dates as ISO strings, `sort_keys=True`), print
it, then load it back into `Event` objects and print the first.

```python exercise id=events
import json
from dataclasses import dataclass, asdict
from datetime import date

@dataclass
class Event:
    name: str
    on: date

events = [Event("launch", date(2024, 1, 2)), Event("review", date(2024, 2, 3))]
# TODO: s = json.dumps(...)
# TODO: loaded = [...]
```

```text expect id=events
[{"name": "launch", "on": "2024-01-02"}, {"name": "review", "on": "2024-02-03"}]
Event(name='launch', on=datetime.date(2024, 1, 2))
```

```python solution id=events
import json
from dataclasses import dataclass, asdict
from datetime import date

@dataclass
class Event:
    name: str
    on: date

events = [Event("launch", date(2024, 1, 2)), Event("review", date(2024, 2, 3))]
s = json.dumps([asdict(e) for e in events], default=lambda o: o.isoformat(), sort_keys=True)
print(s)
loaded = [Event(d["name"], date.fromisoformat(d["on"])) for d in json.loads(s)]
print(loaded[0])
```

## Interview check

- **Naive vs aware datetime?**
  > Aware datetimes carry a `tzinfo` and represent an absolute instant; naive ones don't. Mixing them in arithmetic or ordering raises `TypeError`. Store UTC-aware values.
- **Why do int dict keys come back as strings from JSON?**
  > JSON object keys are always strings; `json.dumps` converts them and `loads` can't know the original type.
- **How do you serialize a type json doesn't support?**
  > Pass `default=` (or subclass `JSONEncoder`) returning a serializable value; use `object_hook=` to decode.
- **Why avoid `datetime.utcnow()`?**
  > It returns a naive datetime that looks local; it's deprecated in 3.12. Use `datetime.now(timezone.utc)`.
