---
title: Strings and categoricals
description: The .str accessor (strip, lower, contains, extract, split, replace with regex), cleaning messy text columns, duplicates, and the category dtype - codes and categories, ordered categories, memory savings and groupby observed=.
minutes: 15
objectives:
  - Clean text columns with vectorised .str methods
  - Extract structured fields with regex
  - Use categoricals for memory, ordering and speed, and know their pitfalls
---

## Explain it like I'm 10

The **`.str` accessor** is a set of text tools that work on a whole column at once: make everything lowercase,
cut off spaces, find a word, pull out a number. Instead of fixing each name by hand, you say "tidy them all".

A **categorical** column is like a box of crayons with only 5 colours. Instead of writing "blue" a million times,
pandas writes a small number (a **code**: 0 for red, 1 for blue...) and keeps one list of the colour names (the
**categories**). Much less ink.

Tiny example: `[" Pune", "pune ", "PUNE"]` after `.str.strip().str.title()` all become `"Pune"`. As a category,
`["S", "M", "S"]` is stored as codes `[1, 0, 1]` with categories `["M", "S"]`.

Words used below: **regex** (regular expression) = a pattern language for text, like `\d+` = "one or more digits";
**ordered** category = categories with a ranking (S < M < L).

## Vectorised string methods

```python run
import pandas as pd

s = pd.Series(["  Ana Silva ", "bo LEE", None, "Cy  O'Neil", "dee-ray"])
clean = s.str.strip().str.replace(r"\s+", " ", regex=True).str.title()
print(clean.fillna("<missing>").tolist())   # fillna: pandas 2 shows None, pandas 3 NaN
print(s.str.contains("lee", case=False, na=False).tolist())
print(clean.str.split(" ").str[0].fillna("<missing>").tolist())
print(clean.str.len().tolist())
codes = pd.Series(["ORD-2024-0017", "ord-2025-0102", "bad"])
print(codes.str.upper().str.extract(r"ORD-(?P<year>\d{4})-(?P<num>\d+)"))
```

`.str` methods skip missing values (they stay missing). `na=False` in `contains` turns them into False so the
result can be used as a mask. With pandas 3's Arrow-backed `str` dtype these methods run as compiled kernels; with
`object` they loop in Python under the hood.

## Duplicates after cleaning

```python run
import pandas as pd

df = pd.DataFrame({"email": ["A@x.com", "a@x.com ", "b@y.com"], "n": [1, 2, 3]})
df["email"] = df["email"].str.strip().str.lower()
print(df.duplicated("email").tolist())
print(df.drop_duplicates("email", keep="last"))
```

## Categoricals

```python run
import pandas as pd

sizes = pd.Series(["S", "M", "S", "L", "M", "S"])
cat = sizes.astype(pd.CategoricalDtype(["S", "M", "L"], ordered=True))
print(cat.cat.codes.tolist(), cat.cat.categories.tolist())
print((cat > "S").tolist())
print(cat.sort_values().tolist())
print(cat.value_counts(sort=False).tolist())
big = pd.Series(["north", "south", "east", "west"] * 25_000)
print(big.memory_usage(deep=True) > 10 * big.astype("category").memory_usage(deep=True))
```

Pitfalls:
* `groupby` on a categorical: `observed=False` lists **every** category, even with no rows. pandas 3 changed the
  default to `observed=True`; pass it explicitly to be version-proof.
* Combining two categoricals with different categories (`concat`, comparison) falls back to object or raises; use
  `union_categoricals` or set the same categories.
* Assigning a value that is not a category raises `TypeError`; add it with `cat.add_categories` first.
* Categoricals only pay off when cardinality is low compared with length.

## Exercise: parse product codes

Extract the category letters and the numeric size from `codes` (format `LETTERS-NUMBER`, case and spaces messy).
Print a DataFrame with `cat` uppercased and `size` as int, then the mean size per category as a dict.

```python exercise id=codes
import pandas as pd

codes = pd.Series([" ab-12", "AB-30 ", "cd-5", "Cd-7", "ab-18"])
# TODO
```

```text expect id=codes
  cat  size
0  AB    12
1  AB    30
2  CD     5
3  CD     7
4  AB    18
{'AB': 20.0, 'CD': 6.0}
```

```python solution id=codes
import pandas as pd

codes = pd.Series([" ab-12", "AB-30 ", "cd-5", "Cd-7", "ab-18"])
parts = codes.str.strip().str.upper().str.extract(r"(?P<cat>[A-Z]+)-(?P<size>\d+)")
parts["size"] = parts["size"].astype("int64")
print(parts)
print({k: float(v) for k, v in parts.groupby("cat")["size"].mean().items()})
```

## Exercise: ordered ratings

Convert `ratings` to an ordered categorical `low < mid < high`, then print how many ratings are at least `mid`,
and the counts for every category including empty ones, in category order, as a list.

```python exercise id=ratings
import pandas as pd

ratings = pd.Series(["mid", "low", "mid", "mid", "low"])
# TODO
```

```text expect id=ratings
3
[2, 3, 0]
```

```python solution id=ratings
import pandas as pd

ratings = pd.Series(["mid", "low", "mid", "mid", "low"])
r = ratings.astype(pd.CategoricalDtype(["low", "mid", "high"], ordered=True))
print(int((r >= "mid").sum()))
print(r.value_counts(sort=False).tolist())
```

## Interview check

**Q: When should you use the category dtype?**
> Low-cardinality repeated values (country, status): less memory, faster groupby and comparisons, and ordered
> semantics when there is a natural order.

**Q: How are categoricals stored?**
> An integer codes array (int8/int16...) plus a categories Index; `-1` code means missing.

**Q: What does `observed=` do in groupby?**
> With categorical keys, `observed=False` includes unobserved categories in the result. pandas 3 defaults to `True`.

**Q: How do you extract parts of a string column?**
> `.str.extract(regex)` with named groups returns a DataFrame; `.str.split(expand=True)` for delimiters.

**Q: Are `.str` methods vectorised?**
> They are column-at-a-time APIs; with object dtype they still loop in Python internally, with Arrow-backed
> strings they run in compiled kernels.
