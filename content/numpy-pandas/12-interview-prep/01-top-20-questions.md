---
title: Top 20 questions in depth
description: The twenty most-asked NumPy and pandas interview questions answered at senior depth, each with the follow-up an interviewer asks next and a runnable proof for the trickiest ones.
minutes: 25
objectives:
  - Give complete, mechanism-level answers to the top 20 questions
  - Anticipate the follow-up for each
  - Prove claims with a few lines of code
---

## Explain it like I'm 10

An interview is like a quiz where after every answer the quizmaster asks "and why?". This page lists the 20
questions people ask most, a full answer, and the "and why?" that comes next, so you are never caught out.

Tiny example: question "is `a[1:3]` a copy?" Answer: "no, it is a window onto the same numbers". Follow-up: "how
would you prove it?" Answer: "change the window and watch the original change, or call `np.shares_memory`".

Words used below: **follow-up** = the next, harder question about your answer; **mechanism** = the *why* under the
answer (how memory or the code really works); **proof** = a few lines of code that show the claim is true.

## The twenty

**1. Why is a NumPy array faster than a list?** Contiguous homogeneous buffer, compiled loops without per-element
type dispatch, SIMD, cache locality. *Follow-up: when is it not faster?* Tiny arrays (call overhead), object dtype,
element-by-element Python access to an array (slower than a list because each access boxes a new scalar).

**2. View vs copy?** Basic slicing, transpose and most reshapes give views (shared buffer, different strides);
fancy and boolean indexing copy. *Follow-up: how to check?* `np.shares_memory`, `.base`.

**3. Broadcasting rules?** Right-align shapes, pad with 1s, dims must be equal or 1, 1s stretch via stride 0.
*Follow-up: memory cost?* Stretching is free; the result and intermediate products are not.

**4. axis=0 vs axis=1?** The axis named is the one reduced: `sum(axis=0)` gives one value per column.
*Follow-up: in `df.drop(axis=1)`?* It names the axis whose labels you drop: columns.

**5. loc vs iloc?** Labels with inclusive slices vs positions with exclusive slices. *Follow-up: `s[0]` on a
string index in pandas 3?* KeyError: the positional fallback was removed.

**6. Missing data?** Diagnose with `isna().sum()`, understand the mechanism, then drop/fill/interpolate, keep an
indicator; nullable dtypes avoid int-to-float upcasts. *Follow-up: NaN vs NA?* NaN is a float; NA is the
nullable-dtype marker with three-valued logic.

**7. merge vs join vs concat?** Key-based relational join; index join convenience; stacking along an axis.
*Follow-up: why more rows after a merge?* Duplicate keys; use `validate`.

**8. agg vs transform vs apply?** One row per group; same shape as input; arbitrary Python per group.
*Follow-up: performance?* Built-in string aggregations are Cython; lambdas are per group.

**9. pivot vs pivot_table vs melt?** Reshape with unique keys; reshape plus aggregation; wide to long.
*Follow-up: pivot raised ValueError?* Duplicate index/column pairs.

**10. SettingWithCopyWarning and Copy-on-Write?** The warning flagged writes into possible copies; pandas 3 makes
every derived object behave as a copy (lazily), removes the warning, and chained assignment never works.
*Follow-up: fix `df[m]["a"] = 1`?* `df.loc[m, "a"] = 1`.

**11. Why avoid iterrows/apply?** Python per row; vectorise with column arithmetic, `np.where`/`np.select`, `map`,
`.str`, groupby built-ins. *Follow-up: when is apply acceptable?* Small data or genuinely non-vectorisable logic.

**12. Reduce memory?** `memory_usage(deep=True)`, downcast, category, Arrow strings, `usecols`, dtypes at read time.
*Follow-up: when is category worse?* High cardinality.

**13. Rolling and resampling?** `rolling(n)` / `rolling("7D")`, `resample("ME")` on a DatetimeIndex.
*Follow-up: why NaNs at the start?* `min_periods` defaults to the window size.

**14. Dedupe keeping the latest?** Sort by timestamp, `drop_duplicates(key, keep="last")` (or `groupby().idxmax()`).
*Follow-up: ties?* Add a deterministic tie-breaker column to the sort.

**15. Top-N per group?** `sort_values().groupby().head(n)`, `nlargest`, or rank filter. *Follow-up: ties?* `rank(method="min")` keeps ties, `"first"` breaks them by order.

**16. Categorical dtype?** Codes + categories: less memory, faster groupby, ordering. *Follow-up: groupby pitfall?*
`observed=` (default True in pandas 3).

**17. 0.1 + 0.2 != 0.3?** Binary floating point; compare with `np.isclose` (mind `atol` near 0).

**18. NumPy 2 / pandas 3 changes?** NEP 50 promotion, scalar repr, removed aliases, `copy=False` semantics; pandas
3: `str` dtype, CoW, datetime `us` default, `ME` aliases, `pd.col`.

**19. pandas vs Polars?** Eager index-based vs Arrow, expressions, lazy optimiser, multithreaded, no index.

**20. Larger-than-memory file?** Chunked reading with correct partial aggregation, Parquet with column and row-group
pruning, or a lazy engine (Polars scan, DuckDB).

## Proofs for the trickiest claims

```python run
import numpy as np
import pandas as pd

a = np.arange(6, dtype=np.int64).reshape(2, 3)
print(np.shares_memory(a, a[:, 1:]), np.shares_memory(a, a[:, [1, 2]]))          # Q2
print((np.ones((3, 1)) + np.ones(4)).shape)                                       # Q3
s = pd.Series([10, 20, 30], index=["x", "y", "z"])
print(s.loc["x":"y"].tolist(), s.iloc[0:1].tolist())                              # Q5
L = pd.DataFrame({"k": [1, 1]}); R = pd.DataFrame({"k": [1, 1]})
print(len(L.merge(R, on="k")))                                                    # Q7: 2x2 = 4
df = pd.DataFrame({"g": ["a", "a", "b"], "v": [1, 3, 5]})
print(df.groupby("g")["v"].agg("sum").tolist(), df.groupby("g")["v"].transform("sum").tolist())  # Q8
print(0.1 + 0.2 == 0.3, bool(np.isclose(0.1 + 0.2, 0.3)))                         # Q17
```

## Exercise: dedupe keeping the latest

Keep the latest row per `user` by `ts` (ties broken by the larger `id`), sorted by user. Print `user`, `id` pairs as a list of tuples.

```python exercise id=latest
import pandas as pd

ev = pd.DataFrame({"user": ["u1", "u2", "u1", "u1", "u2"], "id": [1, 2, 3, 4, 5],
                   "ts": [10, 5, 30, 30, 7]})
# TODO
```

```text expect id=latest
[('u1', 4), ('u2', 5)]
```

```python solution id=latest
import pandas as pd

ev = pd.DataFrame({"user": ["u1", "u2", "u1", "u1", "u2"], "id": [1, 2, 3, 4, 5],
                   "ts": [10, 5, 30, 30, 7]})
latest = ev.sort_values(["user", "ts", "id"]).drop_duplicates("user", keep="last")
print([(u, int(i)) for u, i in zip(latest["user"], latest["id"])])
```

## Interview check

**Q: Give the one-line answer to "agg vs transform".**
> agg returns one row per group; transform returns a result aligned to the original rows.

**Q: The interviewer says "your merge doubled the rows". First action?**
> Check key uniqueness on the right side (`R.k.duplicated().any()`), then deduplicate or use `validate="m:1"`.

**Q: "Why does `df[df.a > 0]['b'] = 1` not work?"**
> Chained assignment writes into a temporary; use `df.loc[df.a > 0, 'b'] = 1`. In pandas 3 it is never applied.

**Q: "Vectorise this if/elif/else".**
> `np.select([c1, c2], [v1, v2], default=v3)`.

**Q: "What is your go-to for big CSVs?"**
> Convert once to Parquet with explicit dtypes, then query lazily (Polars/DuckDB) or read only needed columns in pandas.
