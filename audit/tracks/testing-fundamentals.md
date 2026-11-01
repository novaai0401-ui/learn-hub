# Testing fundamentals track audit

## Final scores

| Area | Items | Covered / Partial / Missing | Final % |
|---|---|---|---|
| Core | 25 | 25 / 0 / 0 | 100% |
| Senior | 16 | 16 / 0 / 0 | 100% |
| Top 20 | 20 | 20 / 0 / 0 | 100% |
| Hands-on | 11 | 11 / 0 / 0 | 100% |

This is a self-audit by the track's author, not an independent one.

## Verification

- `npx tsx scripts/verify-content.ts testing-fundamentals --run-cells` equivalent: 50 lessons, 58 exercises, 58 passed, 0 failed, 0 structural problems, 0 run-cell warnings.
- All 57 TypeScript exercise starters were executed by a scratch script; none matches its expected output unchanged. The one Python starter prints `None`, by reading.
- All run-cell outputs were dumped and read against the surrounding prose.

## Fixed during the audit

| Problem | Fix |
|---|---|
| `rank` expected output was wrong (css colour 0.0125 beats getter 0.01) | Corrected expect |
| Fault-vs-failure cell did not show a failure | Replaced with a leap-year fault |
| `rle` round-trip exercise: "a1" actually round-trips | Bug input changed to "1a" |
| Mutation cell produced 3 mutants, with prose mismatch | Added an operator and rewrote tests; now 2/4 then 4/4, with the boundary and logical survivors named |
| Property cell prose said the failing input was large; it had 4 items | Prose now states the real result |
| Stale-mock cell printed `null` for NaN | Prints via `String` |
| Unverified attribution to Aslak Hellesøy | Removed |
| Link to a track root | Pointed at a real lesson |
| Three-value boundary answer was unclear | Rewritten |

## Known limits

- Static fences (Vitest, Pact, fast-check, Hypothesis, Mockito, Cucumber, pytest-bdd, Stryker, PIT, GitHub Actions) were not executed. Cucumber, pytest-bdd, Stryker and PIT were checked against official docs. Pact, fast-check, Hypothesis, Mockito, the Cucumber JUnit runner and the Vitest flags were written from knowledge and not re-checked.
- PIT's fetched quickstart has no JUnit 5 section; the `pitest-junit5-plugin` dependency in 10/04 comes from knowledge. Versions are deliberately unpinned.
- Research citations (Nagappan 2008, Fucci 2017, Inozemtseva and Holmes 2014, Just 2014, Petrović) are from memory, not re-fetched. The Google flake figures for small, medium and large tests were seen via search results only.
- Interview lessons are concise. 13/01 relies on the linked lessons for depth, and Module 13 lessons are shorter than a full mock.
- The Gherkin parser omits `Rule`, multiple languages and error recovery; the lesson says so.
