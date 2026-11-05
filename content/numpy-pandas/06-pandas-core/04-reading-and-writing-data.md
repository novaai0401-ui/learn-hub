---
title: Reading and writing data
description: read_csv options that matter in production (dtype, usecols, parse_dates, na_values, thousands, chunksize, engine), JSON and nested records with json_normalize, Parquet, round-tripping, and validating what you loaded.
minutes: 13
objectives:
  - Load CSV and JSON correctly the first time, with explicit dtypes
  - Flatten nested JSON records
  - Know why Parquet is the default storage format for analytics
---

## Explain it like I'm 10

Data usually arrives in files. A **CSV** file is a plain text table: values separated by commas, one row per line.
Reading it is like copying a handwritten list into a neat spreadsheet: you have to decide which columns are numbers,
which are dates, and what counts as "empty" ("", "NA", "-").

**JSON** is data written like nested folders: a customer containing an address containing a city. **Flattening**
turns it into a flat table with columns like `address.city`.

**Parquet** is a smart file format that stores each column separately and compressed, and remembers the types.

Tiny example: the CSV text `a,b\n1,x\n2,y` becomes a 2-row DataFrame with columns `a` (numbers) and `b` (text).

## read_csv options that matter

```python run
import io
import pandas as pd

text = """order_id;date;amount;country;note
1;05/03/2024;1.250,50;IN;-
2;06/03/2024;99,00;US;gift
3;07/03/2024;-;IN;
"""
df = pd.read_csv(
    io.StringIO(text),
    sep=";",
    decimal=",", thousands=".",          # European number format
    na_values=["-"],                     # extra missing markers
    usecols=["order_id", "date", "amount", "country"],
    dtype={"order_id": "int64", "country": "category"},
)
df["date"] = pd.to_datetime(df["date"], format="%d/%m/%Y")
print(df)
print(df["amount"].tolist(), df["amount"].isna().sum(), str(df["country"].dtype))
print(df["date"].dt.strftime("%Y-%m-%d").tolist())
```

Production checklist: always pass `dtype` (or `dtype_backend`), `usecols`, the date format, and `na_values`; use
`engine="pyarrow"` for speed when pyarrow is installed; read huge files with `chunksize`; and **validate after
loading** (row counts, null counts, ranges, unique keys).

## JSON and nested records

```python run
import pandas as pd

records = [
    {"id": 1, "name": "ana", "address": {"city": "Pune", "pin": "411001"}, "orders": [{"sku": "a", "qty": 2}]},
    {"id": 2, "name": "bo", "address": {"city": "Agra"}, "orders": [{"sku": "b", "qty": 1}, {"sku": "c", "qty": 5}]},
]
flat = pd.json_normalize(records, sep="_")
print(flat[["id", "name", "address_city", "address_pin"]])
items = pd.json_normalize(records, record_path="orders", meta=["id", "name"])
print(items)
```

## Writing and round-tripping

CSV loses dtypes (categories, nullable ints, time zones all come back as text or float). Parquet keeps them,
compresses well, and lets readers load only some columns and row groups.

```python
# static: needs pyarrow or fastparquet
df.to_parquet("orders.parquet", index=False)                # snappy-compressed by default
pd.read_parquet("orders.parquet", columns=["order_id", "amount"])
df.to_parquet("lake/", partition_cols=["country"])           # lake/country=IN/part-0.parquet ...
```

```python run
import io
import pandas as pd

df = pd.DataFrame({"id": pd.array([1, None, 3], dtype="Int64"), "flag": [True, False, True]})
buf = io.StringIO()
df.to_csv(buf, index=False)
back = pd.read_csv(io.StringIO(buf.getvalue()))
print(str(df["id"].dtype), "->", str(back["id"].dtype))     # nullable Int64 comes back as float64
```

## Exercise: load a messy CSV

Read the CSV below: `id` as int64, `price` as float (missing marked `n/a` or `?`), `when` parsed with the format
`%Y%m%d`. Print the mean price rounded to 2, the number of missing prices, and the latest date as `YYYY-MM-DD`.

```python exercise id=loadcsv
import io
import pandas as pd

text = "id|price|when\n1|10.5|20240105\n2|n/a|20240107\n3|7.5|20240102\n4|?|20240110\n"
# TODO
```

```text expect id=loadcsv
9.0 2 2024-01-10
```

```python solution id=loadcsv
import io
import pandas as pd

text = "id|price|when\n1|10.5|20240105\n2|n/a|20240107\n3|7.5|20240102\n4|?|20240110\n"
df = pd.read_csv(io.StringIO(text), sep="|", na_values=["n/a", "?"], dtype={"id": "int64", "when": "str"})
df["when"] = pd.to_datetime(df["when"], format="%Y%m%d")
print(round(float(df["price"].mean()), 2), int(df["price"].isna().sum()), df["when"].max().strftime("%Y-%m-%d"))
```

## Exercise: flatten orders

From `records`, build one row per order line with columns `id`, `sku`, `qty`, then print total qty per customer id
as a dict.

```python exercise id=flatten
import pandas as pd

records = [{"id": 1, "orders": [{"sku": "a", "qty": 2}, {"sku": "b", "qty": 3}]},
           {"id": 2, "orders": [{"sku": "a", "qty": 4}]}]
# TODO
```

```text expect id=flatten
{1: 5, 2: 4}
```

```python solution id=flatten
import pandas as pd

records = [{"id": 1, "orders": [{"sku": "a", "qty": 2}, {"sku": "b", "qty": 3}]},
           {"id": 2, "orders": [{"sku": "a", "qty": 4}]}]
lines = pd.json_normalize(records, record_path="orders", meta=["id"])
print({int(k): int(v) for k, v in lines.groupby("id")["qty"].sum().items()})
```

## Interview check

**Q: Which read_csv arguments do you always set in production?**
> `dtype` (or `dtype_backend`), `usecols`, date parsing with an explicit format, `na_values`, and the separator and
> decimal conventions; `chunksize` or `engine="pyarrow"` for big files.

**Q: Why does a column of IDs come back as float?**
> A missing value forced float64; read it as `Int64` or `str` (leading zeros in IDs also need `str`).

**Q: How do you flatten nested JSON?**
> `pd.json_normalize(records, record_path=..., meta=..., sep="_")`.

**Q: CSV vs Parquet?**
> CSV is text, untyped and row-oriented; Parquet is typed, compressed, columnar, supports column and partition
> pruning and preserves dtypes.

**Q: What do you check right after loading?**
> Shape, dtypes, null counts, key uniqueness, value ranges and a few sample rows; fail fast if they are wrong.
