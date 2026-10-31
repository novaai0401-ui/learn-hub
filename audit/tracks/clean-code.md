# Clean code track audit

## Final scores

Counts include auditor additions: 3 core, 5 senior, 3 hands-on. The top-20 list stays at 20 questions; A9 is a follow-up on Q2.

| Area | Items | Round 1 Covered / Partial / Missing | Final Covered / Partial / Missing | Final % |
|---|---|---|---|---|
| Core | 25 | 22 / 0 / 3 (88%) | 25 / 0 / 0 | 100% |
| Senior | 17 | 11 / 4 / 2 (65%) | 17 / 0 / 0 | 100% |
| Top 20 | 20 | 20 / 0 / 0 | 20 / 0 / 0 | 100% |
| Hands-on | 11 | 7 / 2 / 2 (64%) | 11 / 0 / 0 | 100% |

Two rounds: audit and fill, then re-grade.

Limit on the top-20 grade: answers in 14/01 are short. They are graded Covered because each has depth in the lesson named below, not because 14/01 alone would survive follow-ups.

## Per-item grades

| Item | Evidence | Grade |
|---|---|---|
| Core 1-3 (definition, naming) | 01/01, 02/01, 02/02 | Covered |
| Core 4-6 (functions) | 03/01 to 03/03 | Covered |
| Core 7-8 (comments, formatting) | 04/01, 04/02 | Covered |
| Core 9-11 (errors, boundaries) | 05/01 to 05/03 | Covered |
| Core 12-14 (data) | 06/01 to 06/03 | Covered |
| Core 15-16 (DRY, KISS, YAGNI) | 07/01, 07/02 | Covered |
| Core 17-18 (smells, refactoring) | 08/01, 08/02, 09/01 to 09/05 | Covered |
| Core 19-22 (tests, review) | 11/01 to 11/03, 13/01 | Covered |
| A1 god class | 08/01 Bloaters | Covered after fill (was Missing) |
| A2 two hats, boy scout | 09/01 How to work | Covered after fill (was Missing) |
| A3 logging | 05/01 Logging section | Covered after fill (was Missing) |
| Senior 1-9, 11, 12 | 09/01, 10/01 to 10/03, 11/01, 11/03, 12/01 to 12/03, 13/02, 13/04, 08/03 | Covered |
| Senior 10 ESLint, Prettier, Sonar | 13/03 | Covered after fill (was Partial) |
| A4 debt quadrant | 10/03 Technical debt | Covered after fill (was Missing) |
| A5-A7 ESLint, Prettier depth | 13/03 | Covered after fill (A5, A6 Partial; A7 Missing) |
| A8 metric detail | 13/02 | Covered after fill (was Partial) |
| Top 20 Q1-20 | 14/01 plus lessons above | Covered |
| Hands-on 1 refactor with locked output | 02/01, 03/01, 03/03, 09/02, 09/03, 12/02, 14/03 | Covered after fill (was Partial: starters passed unchanged) |
| Hands-on 2-8 | as listed in the checklist | Covered |
| H9 Java | ids flagjava, suppressed, moneyrec, javastream, ctorseam | Covered after fill (was Missing) |
| H10 flat config | id flatconf | Covered after fill (was Missing) |
| H11 starters fail | scripted check, 52 of 52 starters fail | Covered after fill (was Partial) |

## Exercise integrity

Before the fix, by reading, 7 refactor exercises could pass with no work: levels (stub helpers satisfied the check), flatten, pipe, bands, counter, soup and review. The rename check was also weak. Each now checks structure through function source, compiled names, or Java reflection. After the fix, a script ran every starter unchanged and 0 of 52 passed.

Hand-worked outputs: hotspots, noise, golden, pipe, bands (including edges 1000, 2000, 2500), golden2, ramp, mutation, cyclo, cognitive, amdahl, perim, swallow, review (899.1 rounds to 899).

Run cells: every cell was dumped with `--dump-run-cells`. Compared with prose, including payback 4.8 and 192, 114.00 receipt, 31-day age, close before handler, async forEach order, depth 3, 3 of 4 co-changes, Saturday and Monday, mutant kills, lost update 70 and serialised 40, sums 5000, total 6799. No mismatches.

## Fact corrections

| Lesson | Was | Now |
|---|---|---|
| 13/03 | `tseslint.config()` in the sample config | `defineConfig` from `eslint/config`; the old helper is deprecated |
| 13/03 | ESLint history stopped at v9, with a note to check | v10 facts: eslintrc removed, lookup from file, Node versions, v9 end of life 2026-08-06 |
| 13/03 | "moved them toward `@stylistic`", no count | 67 rules, with Prettier's stated reasons |
| 13/03 | generic baseline advice | real bulk suppressions flags and file |
| 05/03 | `z.string().email()` | `z.email()` for Zod 4, v3 form noted |
| 12/03 | "preview API in recent JDKs" | preview in JDK 26, JEP 525 |
| 13/01 | `blocker:` implied as Conventional Comments | marked house style, real labels given |
| 13/02 | cognitive and ESLint rules incomplete | else, mixed operators, recursion, ESLint counting and default 20 |
| 08/02 | async `forEach` cure named only `no-floating-promises` | `no-misused-promises` added |
| 08/03 | rule had no `schema` | `schema: []` added |
| 09/01 | "bug at 0" | differs at zero and below, as the exercise shows |
| 01/01 | "never pays back" | 192 months, in practice never |

The v9.24 date for bulk suppressions comes from memory; the docs page does not state it.

## Verify

`42 lessons, 52 exercises, 52 passed, 0 failed, 0 structural problems, 0 run-cell warnings`. No build and no commit were run.
