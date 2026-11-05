---
title: Design and scenario questions
description: Open-ended senior questions - designing a daily metrics pipeline over a 50 GB event log, debugging a slow and memory-hungry pandas job, and making numeric results reproducible across machines - with structured answers and a runnable chunked-aggregation core.
minutes: 22
objectives:
  - Structure an answer to an open data-processing design question
  - Diagnose pandas performance and memory problems systematically
  - Combine partial aggregates correctly
---

## Explain it like I'm 10

Design questions do not have one right answer. The interviewer wants to hear how you think: what is the data, how
big, how fast must it be, what can go wrong, and how you would check it. Like planning a school trip: how many kids,
which bus, what if it rains.

Tiny example: "count the visitors in a library's 1000 daily logbooks without carrying all the books at once". You read
one logbook at a time, write its count on a sticky note, and add the sticky notes at the end. That is chunked processing
with **partial aggregates**.

Words used below: **partial aggregate** = a sum or count computed on one piece, later combined; **idempotent** =
running it twice gives the same result; **Parquet partition** = files split into folders by a column such as date.

## Scenario 1: daily metrics over a 50 GB event log

*Prompt: Every night compute per-country daily active users, revenue and p95 latency from 50 GB of CSV events on one 16 GB machine.*

A structured answer:

1. **Clarify**: grain (per country per day), freshness (nightly), late data, exact vs approximate p95.
2. **Storage**: convert CSV once to Parquet partitioned by date with explicit dtypes (category country, float32
   revenue, int64 user id). Parquet lets readers skip columns and partitions.
3. **Compute**: a lazy engine (Polars `scan_parquet`, DuckDB) streams the data, or pandas with chunked reads.
   DAU needs distinct counts: exact with per-chunk sets of ids per key (memory heavy) or approximate with
   HyperLogLog. Revenue is a plain sum. p95 is **not** combinable from per-chunk p95s: use a mergeable sketch
   (t-digest, DDSketch) or a second pass per country.
4. **Correctness**: combine sums and counts, never average averages; reconcile totals against the source; make the
   job idempotent (overwrite the date partition).
5. **Operations**: memory budget per chunk, logging row counts, alerting on anomalies.

```python run
import numpy as np
import pandas as pd

rng = np.random.default_rng(0)
events = pd.DataFrame({"country": rng.choice(["IN", "US", "DE"], 3000),
                       "user": rng.integers(0, 400, 3000),
                       "rev": np.round(rng.random(3000) * 10, 2)})

sums, users = None, {}
for start in range(0, len(events), 1000):                  # pretend each slice is a chunk read from disk
    ch = events.iloc[start:start + 1000]
    part = ch.groupby("country")["rev"].agg(["sum", "count"])
    sums = part if sums is None else sums.add(part, fill_value=0)
    for c, ids in ch.groupby("country")["user"]:
        users.setdefault(c, set()).update(ids.tolist())

chunked = pd.DataFrame({"rev": sums["sum"].round(2), "mean_rev": (sums["sum"] / sums["count"]).round(4),
                        "dau": pd.Series({c: len(s) for c, s in users.items()})})
direct = events.groupby("country").agg(rev=("rev", "sum"), mean_rev=("rev", "mean"), dau=("user", "nunique"))
print(np.allclose(chunked.sort_index().to_numpy(dtype=float), direct.round({"rev": 2, "mean_rev": 4}).to_numpy(dtype=float)))
```

## Scenario 2: the slow, memory-hungry job

*Prompt: A pandas job takes 2 hours and sometimes gets OOM-killed in its 8 GB pod. What do you do?*

1. **Measure**: time each stage (`perf_counter` logs, `cProfile`), and memory (`memory_usage(deep=True)`,
   `tracemalloc`, container metrics). Do not guess.
2. **Usual culprits** in order: `apply(axis=1)`/`iterrows` loops; object dtype strings; reading all columns;
   many-to-many merges exploding rows; repeated `concat` in a loop; groupby with Python lambdas; unnecessary copies
   (pre-CoW `.copy()` everywhere); big temporaries in long expressions.
3. **Fixes**: vectorise; set dtypes at read (`usecols`, `dtype`, `category`, Arrow strings); validate merges; build
   lists then concat once; built-in aggregations; process by partition; write Parquet.
4. **Environment**: BLAS threads vs pod CPU limits; pandas 3 for CoW and Arrow strings; consider Polars for the hot
   path.

## Scenario 3: reproducible numbers across machines

*Prompt: A model feature pipeline gives slightly different numbers on a laptop and on the cluster. Why?*

* Random state: global `np.random.seed` consumed by other code; use passed-in `default_rng` and `SeedSequence`.
* Float summation order: different chunking, threads or BLAS implementations change rounding. Compare with
  tolerances, sort before aggregating if determinism matters, use `math.fsum` for exact sums.
* Library versions: NumPy 2 promotion (float32 stays float32), pandas 3 datetime unit (`us`), string dtype. Pin
  versions and record them with results.
* Platform: default integer on 32-bit/older Windows NumPy, time zones and locale in date parsing.

## Exercise: combine partial means correctly

Three workers report `(count, mean)` per country. Combine them into the true overall mean per country, rounded to 3,
and print as a dict. (Averaging the means is the bug to avoid.)

```python exercise id=combine
import pandas as pd

parts = pd.DataFrame({"country": ["IN", "US", "IN", "US", "IN"],
                      "count": [100, 10, 300, 30, 100],
                      "mean": [2.0, 5.0, 4.0, 1.0, 6.0]})
# TODO
```

```text expect id=combine
{'IN': 4.0, 'US': 2.0}
```

```python solution id=combine
import pandas as pd

parts = pd.DataFrame({"country": ["IN", "US", "IN", "US", "IN"],
                      "count": [100, 10, 300, 30, 100],
                      "mean": [2.0, 5.0, 4.0, 1.0, 6.0]})
tot = parts.assign(s=parts["count"] * parts["mean"]).groupby("country")[["s", "count"]].sum()
print({k: round(float(v), 3) for k, v in (tot["s"] / tot["count"]).items()})
```

By hand: IN (200 + 1200 + 600) / 500 = 4.0 (the naive mean of means is 4.0 too, by coincidence); US
(50 + 30) / 40 = 2.0 while the mean of means is 3.0.

## Interview check

**Q: Can you combine per-chunk medians or p95s?**
> No; quantiles are not decomposable. Use a mergeable sketch (t-digest, KLL, DDSketch) or a second pass.

**Q: How do you count distinct users across chunks?**
> Union of id sets per key (exact, memory heavy), or HyperLogLog sketches (approximate, mergeable).

**Q: First steps on a slow pandas job?**
> Profile time and memory per stage, then look for row-wise Python, object dtypes, exploding merges and loop concats.

**Q: Why might numbers differ across machines?**
> Floating summation order, RNG state, library versions (NumPy 2, pandas 3 defaults), platform integer size.

**Q: Why convert CSV to Parquet first?**
> Columnar, compressed, typed, with column and row-group pruning; every later read is faster and dtypes are preserved.
