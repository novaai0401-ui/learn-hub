# NumPy and pandas track: topic checklist (acceptance test)

Sources consulted:
- NumPy 2.0 migration guide (NEP 50 promotion, removed aliases, `copy` keyword, default int on Windows, `numpy.strings`) (https://numpy.org/doc/stable/numpy_2_0_migration_guide.html)
- NumPy user guide: broadcasting, indexing, copies and views, structured arrays, random Generator (https://numpy.org/doc/stable/user/index.html, https://numpy.org/doc/stable/reference/random/generator.html)
- pandas 3.0.0 release notes, 21 January 2026 (default `str` dtype, Copy-on-Write, datetime resolution inference, `pd.col`, removed offset aliases) (https://pandas.pydata.org/docs/whatsnew/v3.0.0.html)
- pandas user guide: Copy-on-Write, groupby, merging, reshaping, time series, windowing, nullable dtypes, PyArrow (https://pandas.pydata.org/docs/user_guide/index.html)
- DataCamp, "Top Python pandas interview questions and answers" (https://www.datacamp.com/blog/top-python-pandas-interview-questions-and-answers)
- Interview Query, "Pandas interview questions" (https://www.interviewquery.com/p/pandas-interview-questions)
- InterviewBit, pandas interview questions (https://www.interviewbit.com/pandas-interview-questions/)
- FacePrep, pandas and NumPy interview questions 2026 (https://faceprep.in/article/pandas-numpy-interview-questions-for-ai-ml-freshers-2026/)
- Polars user guide: lazy API, expressions (https://docs.pola.rs/)

Runtime note: the browser runs Pyodide 0.27 (numpy 2.0.x, pandas 2.2.x); the verifier ran numpy 2.4.4 and pandas 3.0.2.
Runnable cells are written to give identical output on both; pandas-3-only behaviour is shown in static fences.

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/numpy-pandas/<module>/<lesson>`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | ndarray: data buffer + dtype + shape + strides, C vs F order, itemsize, nbytes | 01/01 | Covered |
| 2 | dtypes, casting rules, `astype`, NEP 50 promotion | 01/02 | Covered |
| 3 | Views vs copies, `base`, `np.shares_memory`, `copy=` keyword | 01/03 | Covered |
| 4 | Basic indexing and slicing, ellipsis, newaxis | 02/01 | Covered |
| 5 | Fancy (integer-array) and boolean indexing, `np.where`, `np.ix_` | 02/02 | Covered |
| 6 | Broadcasting rules | 02/03 | Covered |
| 7 | ufuncs, `out=`, `where=`, `reduce`/`accumulate`/`outer`/`at` | 03/01 | Covered |
| 8 | Aggregation and axes, `keepdims`, NaN-aware reductions | 03/02 | Covered |
| 9 | Reshape, ravel vs flatten, transpose, stacking and splitting | 03/03 | Covered |
| 10 | Linear algebra: matmul, solve, inv, lstsq, eig/svd, norms | 04/01 | Covered |
| 11 | Random Generator API, seeding, SeedSequence spawn | 04/02 | Covered |
| 12 | Series and DataFrame construction and anatomy | 06/01 | Covered |
| 13 | Index objects, alignment, MultiIndex, set_index/reset_index | 06/02 | Covered |
| 14 | Selection: `[]`, `loc`, `iloc`, boolean masks, `query`, `at/iat` | 06/03 | Covered |
| 15 | Missing data: NaN vs None vs NA, isna, fillna, dropna, interpolate | 07/01 | Covered |
| 16 | groupby split-apply-combine, agg, named aggregation | 08/01 | Covered |
| 17 | transform, filter, apply in groupby | 08/02 | Covered |
| 18 | merge/join types, keys, validate, indicator | 09/01 | Covered |
| 19 | concat, axis, keys, ignore_index | 09/02 | Covered |
| 20 | pivot, pivot_table, melt, stack/unstack, crosstab | 09/03 | Covered |
| 21 | Time series: to_datetime, DatetimeIndex, resample, shift, tz | 10/01 | Covered |
| 22 | Window functions: rolling, expanding, ewm | 10/02 | Covered |
| 23 | String `.str` accessor and categoricals | 07/03 | Covered |
| 24 | Method chaining, assign, pipe | 11/01 | Covered |
| 25 | I/O: read_csv options, json_normalize, Parquet, dtype round-tripping | 06/04 | Covered |

Every lesson opens with an "Explain it like I'm 10" section (analogy, tiny example, glossary of terms used) before the full-depth material.

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Strides tricks: `sliding_window_view`, `as_strided` dangers, contiguity and cache effects | 01/01, 05/03 | Covered |
| 2 | einsum notation, `optimize=` | 04/03 | Covered |
| 3 | Structured arrays and record dtypes | 04/04 | Covered |
| 4 | Vectorisation vs Python loops, measured | 05/01 | Covered |
| 5 | Floating point: epsilon, cancellation, `isclose`, summation order, integer overflow | 05/02 | Covered |
| 6 | Memory and performance: in-place ops, temporaries, dtype downsizing, memmap | 05/03 | Covered |
| 7 | NumPy 2.x changes (NEP 50, aliases removed, scalar repr, StringDType, default int on Windows) | 05/04 | Covered |
| 8 | Nullable extension dtypes (Int64, boolean, string) and Arrow-backed dtypes | 07/02 | Covered |
| 9 | pandas 3 default `str` dtype | 07/02, 11/02 | Covered |
| 10 | Copy-on-Write in pandas 3, chained assignment, SettingWithCopyWarning removal | 11/02 | Covered |
| 11 | pandas performance: vectorise, avoid apply/iterrows, categoricals, chunked IO | 11/03 | Covered |
| 12 | Polars compared: expressions, lazy, no index | 11/04 | Covered |
| 13 | Datetime resolution in pandas 3, offset alias changes (`ME`, `YE`) | 10/01 | Covered |
| 14 | groupby pitfalls: `observed=`, `dropna=`, `as_index`, sort | 08/01, 08/02 | Covered |

## Top 20 asked questions
| # | Question | Source | Lesson |
|---|---|---|---|
| 1 | NumPy array vs Python list: why faster? | https://faceprep.in/article/pandas-numpy-interview-questions-for-ai-ml-freshers-2026/ | 01/01, 12/01 |
| 2 | View vs copy; when does indexing copy? | https://numpy.org/doc/stable/user/basics.copies.html | 01/03 |
| 3 | Explain broadcasting rules | https://numpy.org/doc/stable/user/basics.broadcasting.html | 02/03 |
| 4 | What does axis=0 vs axis=1 mean? | https://www.interviewbit.com/pandas-interview-questions/ | 03/02 |
| 5 | loc vs iloc | https://www.datacamp.com/blog/top-python-pandas-interview-questions-and-answers | 06/03 |
| 6 | How do you handle missing data? | https://www.datacamp.com/blog/top-python-pandas-interview-questions-and-answers | 07/01 |
| 7 | merge vs join vs concat | https://www.interviewquery.com/p/pandas-interview-questions | 09/01, 09/02 |
| 8 | Explain groupby; agg vs transform vs apply | https://www.interviewquery.com/p/pandas-interview-questions | 08/01, 08/02 |
| 9 | pivot vs pivot_table vs melt | https://www.datacamp.com/blog/top-python-pandas-interview-questions-and-answers | 09/03 |
| 10 | What is SettingWithCopyWarning / Copy-on-Write? | https://pandas.pydata.org/docs/whatsnew/v3.0.0.html | 11/02 |
| 11 | Why avoid iterrows/apply? How to vectorise? | https://faceprep.in/article/pandas-numpy-interview-questions-for-ai-ml-freshers-2026/ | 05/01, 11/03 |
| 12 | How do you reduce DataFrame memory? | https://www.interviewquery.com/p/pandas-interview-questions | 11/03 |
| 13 | Rolling average / time-based resampling | https://www.interviewquery.com/p/pandas-interview-questions | 10/01, 10/02 |
| 14 | Remove duplicates, keep latest per key | https://www.interviewbit.com/pandas-interview-questions/ | 12/03 |
| 15 | Top-N per group | https://www.interviewquery.com/p/pandas-interview-questions | 08/02, 12/03 |
| 16 | Categorical dtype: when and why | https://www.datacamp.com/blog/top-python-pandas-interview-questions-and-answers | 07/03 |
| 17 | Why does `0.1 + 0.2 != 0.3`, how do you compare floats? | https://numpy.org/doc/stable/reference/generated/numpy.isclose.html | 05/02 |
| 18 | What changed in NumPy 2 / pandas 3? | https://numpy.org/doc/stable/numpy_2_0_migration_guide.html | 05/04, 11/02 |
| 19 | pandas vs Polars | https://docs.pola.rs/ | 11/04 |
| 20 | How would you process a file larger than memory? | https://www.interviewquery.com/p/pandas-interview-questions | 11/03, 12/05 |

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | Normalise a matrix per column with broadcasting | 02/03 |
| 2 | Pairwise distance matrix without loops | 02/03, 04/03 |
| 3 | Moving average with cumsum / sliding_window_view | 05/03 |
| 4 | One-hot encode labels with fancy indexing | 02/02 |
| 5 | Solve a linear system / least squares fit | 04/01 |
| 6 | Monte Carlo estimate with Generator | 04/02 |
| 7 | Clean a messy DataFrame (types, NaN, strings) | 07/01, 07/03 |
| 8 | Group stats with named aggregation | 08/01 |
| 9 | Share of total per group with transform | 08/02 |
| 10 | Join orders to customers, find unmatched | 09/01 |
| 11 | Wide to long and back | 09/03 |
| 12 | Daily to monthly resample, 7-day rolling mean | 10/01, 10/02 |
| 13 | Sessionisation / retention | 12/03 |
| 14 | Dedupe keeping latest | 12/03 |
| 15 | Rewrite an apply as vectorised code | 11/03 |

## Auditor additions

Added by the independent audit (2026-11-05) after checking the list against https://singhsidhukuldeep.github.io/Interview-Questions/Pandas, https://www.golinuxcloud.com/pandas-interview-questions/, https://adaface.com/blog/pandas-interview-questions, the pandas 3.0.0 release notes (https://pandas.pydata.org/docs/whatsnew/v3.0.0.html) and the NumPy 2.1-2.4 release notes (https://numpy.org/doc/stable/release/).

| # | Section | Item | Lesson | Status |
|---|---|---|---|---|
| A1 | Core 26 | Binning: `pd.cut` (edges, right-closed, out-of-range NaN), `pd.qcut` (duplicate edges), `np.digitize` / `np.searchsorted` | 07/04 | Covered |
| A2 | Core 27 | `Series.map` vs `apply` vs `DataFrame.apply` vs `DataFrame.map`; `applymap` removed in pandas 3; `map` vs `replace` | 07/04 | Covered |
| A3 | Senior 15 | NumPy 2.1-2.4 release facts (free-threading, `unstack`, `matvec`/`vecmat`, `in1d`/`trapz` removed in 2.4) | 05/04 | Covered |
| A4 | Hands-on 16 | Bin a numeric column into labelled bands / vectorise a grading loop | 07/04 (`bands`, `grades`) | Covered |
