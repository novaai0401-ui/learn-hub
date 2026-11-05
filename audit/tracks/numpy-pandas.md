# Independent audit: numpy-pandas

Auditor: independent of the author; every lesson (41 after the fill) read in full. Date 2026-11-05.
Runtimes checked: CPython 3.11 + numpy 2.4.4 + pandas 3.0.2 (verifier) and a scratch venv with numpy 2.0.2 + pandas 2.2.3
(Pyodide 0.27 versions). Every `run` and `solution` cell (171) was executed in both and the outputs diffed: 0 differences
after fixes. 32-bit default int (wasm) cannot be emulated, so every output was scanned for default-int-dependent text
(`np.int64(...)` reprs, itemsize/strides/nbytes of default-int arrays, `dtype: int64` from NumPy-derived data).

## Final scores

| Area | Items | Covered | Partial | Missing | % |
|---|---|---|---|---|---|
| Core | 27 | 27 | 0 | 0 | 100% |
| Senior | 15 | 15 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 16 | 16 | 0 | 0 | 100% |

Round history:

| Round | Core | Senior | Top-20 | Hands-on | Notes |
|---|---|---|---|---|---|
| 1 (audit of author's list + additions) | 25/27 (A1, A2 Missing) | 14/15 (A3 Partial: 2.1-2.3 only vague, 2.4 removals wrong) | 20/20 | 15/16 (A4 Missing) | plus 7 fact/output defects |
| 2 (after fill) | 27/27 | 15/15 | 20/20 | 16/16 | verify clean |

## Per-item grades (evidence = file/section read in full)

Core: 1 01/01 "Strides" + "Transpose is free"; 2 01/02 all sections; 3 01/03 "The rule", "copy keyword"; 4 02/01; 5 02/02;
6 02/03; 7 03/01 methods table + run; 8 03/02 (axis, ddof, NaN); 9 03/03; 10 04/01; 11 04/02; 12 06/01; 13 06/02;
14 06/03; 15 07/01; 16 08/01; 17 08/02; 18 09-combining/01 (merge, validate, indicator, merge_asof); 19 09/02; 20 09/03;
21 10/01; 22 10/02; 23 07/03; 24 11/01; 25 06/04; 26 07/04 (new); 27 07/04 (new). All Covered.

Senior: 1 01/01 + 05/03 "Windows without copies"; 2 04/03; 3 04/04; 4 05/01; 5 05/02 (cancellation demo fixed); 6 05/03;
7 05/04; 8 07/02; 9 07/02 "pandas 3: the default str dtype"; 10 11/02; 11 11/03; 12 11/04; 13 10/01 (alias text fixed);
14 08/01 options table, 07/03 pitfalls; 15 05/04 "Later 2.x releases" (rewritten). All Covered.

Top-20: each answered in 12/01 with follow-up, and in the topic lesson listed in the checklist (re-read): Q1 01/01,
Q2 01/03, Q3 02/03, Q4 03/02, Q5 06/03, Q6 07/01, Q7 09/01+09/02, Q8 08/02, Q9 09/03, Q10 11/02, Q11 11/03, Q12 11/03,
Q13 10/01+10/02, Q14 12/03 + 12/01 `latest`, Q15 08/02, Q16 07/03, Q17 05/02, Q18 05/04+11/02, Q19 11/04, Q20 11/03+12/05.

Hands-on (checked exercise or run cell): 1 `minmax`; 2 `nearest`, `ein_dist`; 3 `movavg`; 4 `onehot`; 5 `plane`;
6 Monte Carlo run + `boot`; 7 `sensors`, `codes`, `fixtypes`; 8 `dept`; 9 `pct`; 10 `antijoin`; 11 `tidy`;
12 `monthly`, `roll7`; 13 `sessions`, `cohort`; 14 `latest`; 15 `vecapply`, `vecrewrite`; 16 `bands`, `grades` (new).

ELI10 check: every lesson opens with "Explain it like I'm 10". 12/01, 12/02, 12/04 and 12/05 lacked a tiny example and/or
defined terms (12/02 had no analogy at all); all four rewritten with an everyday analogy, a tiny example and a glossary.

## Fact and output corrections

1. 03/02 run cell printed `(np.int64(1), np.int64(2))` from `np.unravel_index`; on 32-bit Pyodide this is `np.int32(...)`. Now converts to `int`.
2. 03/02 prose recommended `df.drop(columns=..., axis=1)`, which raises (cannot pass both). Fixed.
3. 05/01 label "np.vectorize is not faster than the comprehension" did not match the test (it compares with the vectorised time). Relabelled.
4. 05/02 catastrophic-cancellation demo used float32 values near 1e8, which all round to 1e8, so both the naive and the stable formula printed 0.0 and demonstrated nothing. Rewritten in float64 (naive 0.0 vs np.var 0.666667) plus a float32 storage line, with explanation.
5. 05/04 said `np.in1d` / `np.trapz` are deprecated; NumPy 2.4 removed both (verified on 2.4.4 and in the 2.4.0 notes). Fixed.
6. 05/04 "later 2.x" paragraph was vague; replaced with a table verified against the 2.1, 2.2, 2.3 and 2.4 release notes.
7. 07/03 run cell printed `None` on pandas 2.2 and `nan` on pandas 3 (violates the identical-output rule). Now fills a marker before printing.
8. 10/01 said `H`, `T`, `S` are "deprecated"; pandas 3.0 enforced the removal of `H`/`BH`/`T`/`L`/`U`/`N` (release notes), and `S` raises on 3.0.2. Fixed.

Facts verified as correct (no change): NEP 50 table (01/02); `copy=False` semantics; `rng.spawn` 1.25+; pandas 3.0.0 date
(21 Jan 2026), `observed=True` default, removal of `fillna(method=)`, `include_groups=True` removed, integer keys always
labels in `Series.__getitem__` (KeyError on a string index), `pd.col` in `assign`/`loc`/getitem, zoneinfo default with pytz
optional, string parsing to `datetime64[us]`, `mode.copy_on_write` deprecated.

Expected outputs hand-checked (solution and expect agree with real behaviour): strides, pixels, promote, viewcopy, inplace,
border, steps, onehot, outliers, minmax, nearest, drawdown, safelog, scores, center, chlast, batches, plane, rank1,
ein_dist, quad, struct, vecrewrite, lse, tol, movavg, chunked, migrate, align, multi, emp, raise, loadcsv, sensors,
countna, codes, ratings, dept, pct, best, biggroups, rowcount, antijoin, months, tidy, matrix, monthly, dod, roll7, lag,
latest, sessions, second, cohort, streak, anomaly, report, combine, bands, grades. No wrong expects found.

Run cells compared with prose: all 97 run cells executed on both stacks; prose claims checked for every changed lesson and
for 01/01, 01/03, 02/02, 02/03, 03/01, 04/01, 04/03, 04/04, 06/02, 08/01, 09/01, 10/02, 11/02, 11/04, 12/03 (match).

## Checklist additions

A1 binning (core 26), A2 map/apply/DataFrame.map (core 27), A3 NumPy 2.1-2.4 facts (senior 15), A4 binning hands-on
(hands-on 16); recorded under "## Auditor additions" in audit/topics/numpy-pandas.md. New lesson:
content/numpy-pandas/07-pandas-cleaning/04-binning-and-mapping.md (5 run cells, 2 exercises, 5 Q&A).

## Verify

`npm run verify:content -- numpy-pandas --run-cells`: 41 lessons, 74 exercises, 74 passed, 0 failed, 0 structural problems, 0 run-cell warnings.
