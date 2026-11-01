# Testing AI track audit (2026-11-02)

Independent audit under `audit-brief.md`, replacing the author's self-audit. I read all 45 original lessons in full, ran every `run` cell with system Python and compared output with the prose, and checked facts against primary sources where they could be reached.

## Final scores

| Area | Items | Covered | Partial | Missing | % |
|---|---|---|---|---|---|
| Core | 34 (32 + 2) | 34 | 0 | 0 | 100% |
| Senior | 16 (12 + 4) | 16 | 0 | 0 | 100% |
| Top-20 | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 15 (11 + 4) | 15 | 0 | 0 | 100% |

Final verify: `46 lessons, 71 exercises, 71 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.

### Round history

| Round | Core | Senior | Top-20 | Hands-on | Verify |
|---|---|---|---|---|---|
| 0, author's list | 31 C / 1 P (27, stale tool facts) = 96.9% | 11 C / 1 P (12, labels only in 11/03) = 91.7% | 11 C / 9 P (Q2, 4, 5, 9, 10, 14, 15, 16, 18: no follow-ups, thin) = 55.0% | 11/11 = 100% | 45 lessons, 45 exercises |
| 1, after additions | 34: 31 C / 2 P / 1 M = 91.2% | 16: 11 C / 3 P / 2 M = 68.8% | 55.0% | 15: 11 C / 4 M = 73.3% | |
| 2, after fill and re-grade | 34/34 | 16/16 | 20/20 | 15/15 | 46 lessons, 71 exercises, 0 failed |

Two rounds. Every new exercise passed on the first verify, and their expected values were worked by hand first.

## Per-item grades

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Why nondeterminism breaks classic testing | C | 01/01, read in full |
| 2 | Offline, online, layered checks, metric families | C | 01/02, read in full |
| 3 | Scripted fakes, record-replay | C | 01/03, read in full |
| 4 | Golden datasets, strata, versioning, contamination | C | 02/01, read in full |
| 5 | Eval harness anatomy | C | 02/02, read in full |
| 6 | Eval-driven development, error analysis | C | 02/03, read in full |
| 7 | BDD behaviour specs | C | 02/04, read in full |
| 8 | LLM judge design and validation | C | 03/01, read in full |
| 9 | Judge biases | C | 03/02, read in full |
| 10 | Confidence intervals, Wilson, rule of three | C | 04/01, read in full |
| 11 | Bootstrap and CI gate | C | 04/02, read in full |
| 12 | Sample size and power | C | 04/03, read in full |
| 13 | Prompt regression, model upgrades | C | 05/01, read in full |
| 14 | RAG evals | C | 05/02, read in full |
| 15 | Agent trajectory and tool-call tests | C | 05/03, read in full |
| 16 | Guardrail tests | C | 06/01, read in full |
| 17 | Red-team suites, OWASP mapping | C | 06/02, read in full |
| 18 | Prompt-injection tests | C | 06/03, read in full |
| 19 | Bias and fairness | C | 06/04, read in full |
| 20 | Data validation | C | 07/01, read in full |
| 21 | Invariance and directional tests | C | 07/02, read in full |
| 22 | Metamorphic testing | C | 07/03, read in full |
| 23 | Drift: PSI, KS | C | 08/01, read in full |
| 24 | Online evals and monitoring | C | 08/02, read in full |
| 25 | Shadow, canary, A/B for models | C | 08/03, read in full |
| 26 | Cost and latency budgets | C | 08/04, read in full |
| 27 | Tools: promptfoo, DeepEval, Ragas, LangSmith, Braintrust, Inspect, Giskard | C (was P) | 09/01-04, read in full |
| 28 | Generating and reviewing tests with AI | C | 10/01, read in full |
| 29 | Playwright MCP and agents | C | 10/02, read in full |
| 30 | Self-healing locators and risks | C | 10/03, read in full |
| 31 | Coding agents with TDD loops | C | 11/01, read in full |
| 32 | Test oracles for AI-written code | C | 11/02, read in full |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Kappa, Rogan-Gladen correction, PPI | C | 03/03, read in full |
| 2 | Paired tests, McNemar, multiple comparisons, peeking | C | 04/04, read in full |
| 3 | Non-inferiority margin, three-outcome gate, block bootstrap | C | 04/02, read in full |
| 4 | Conversation evals, user simulators, field-level extraction scoring | C | 05/04, read in full |
| 5 | Containment testing, canaries, exfiltration routes | C | 06/03, read in full |
| 6 | Fairness impossibility, counterfactual tests | C | 06/04, read in full |
| 7 | ML Test Score, slices, model sanity tests | C | 07/04, read in full |
| 8 | Shadow side effects, sticky assignment, bundle versioning | C | 08/03, read in full |
| 9 | Mutation testing and LLM mutants (ACH); mutating evals | C | 10/04, read in full |
| 10 | Test tampering by agents, hidden tests | C | 11/01, read in full |
| 11 | Property-based and differential oracles, oracle independence | C | 11/02, read in full |
| 12 | Established versus emerging versus speculative; evolving role | C (was P) | 11/03, read in full |

Items added by this audit (core 33, 34; senior 13 to 16) are graded Covered in the additions table of `audit/topics/testing-ai.md`, with lesson locations.

### Top-20
All 20 are in 12/01, rewritten as a spoken answer plus follow-ups for every question (46 follow-ups in all; only 11 questions had any before). Each was checked against its cited lesson. 20/20 Covered.

### Hands-on
Tasks 1 to 11 map to the exercises in the checklist, each confirmed by the verifier. Tasks 12 to 15: `key`, `contract`, `select` + `flake`, `ht`. 15/15 Covered.

## Fact corrections

1. **09/03 Ragas `DiscreteMetric`:** `llm` was passed to the constructor. Docs pass it to `ascore(llm=...)`. Fixed.
2. **05/02, 09/03 Ragas:** "deprecation path" is now precise: deprecated in 0.4, removal in 1.0 (PyPI latest seen: 0.4.3).
3. **09/01 promptfoo:** "would acquire" now says agreed on 9 March 2026, subject to closing conditions (promptfoo's own post). No closing announcement was found, and openai.com returned 403, so the track says "agreed". Added that attack generation defaults to an OpenAI provider.
4. **09/04 Giskard:** added v3 install lines, Python 3.12+, `giskard.scan.vulnerability_scan`, v2 unmaintained, tabular scan not in v3. PyPI classifier Beta, though its README table says Stable; the lesson reports Beta.
5. **09/01, 09/04 Inspect:** developer is UK AISI and Meridian Labs; added sandbox detail and model id form.
6. **05/03 DeepEval:** `TaskCompletionMetric` needs tracing, not a plain test case.
7. **11/02 METR:** "took longer" expanded with 16 developers, 246 issues, 19% (CI +2% to +39%), perceived 20% speedup; added METR's February 2026 update (18% and 4% estimates, "unreliable signal", selection effects) and that the 2025 page is marked out of date. The old Q&A was stale.
8. **10/01, 10/04:** added TestGen-LLM's funnel and ACH's 73% / 36% and detector figures. 277 of 571 confirmed from the paper's text.
9. **07/03 MR4 (cell vs prose):** the cell tested that d1 won and printed True for a relation labelled "stronger match must rank first". It now tests d6 and prints False, and the prose explains why.
10. **Citations:** Chen, Cheung and Yiu (HKUST-CS98-01), Barr et al. (IEEE TSE 2015), Breck et al. (IEEE Big Data 2017, 28 tests) made precise.

Confirmed unchanged: DeepEval `SingleTurnParams`, GEval and `deepeval test run`; promptfoo `redteam init --no-gui`, `run`, `report`, `pii:direct`, `harmful:hate`, `contracts`, `jailbreak`, `defaultTest.options.provider`, `vertex:gemini-3.5-flash`; LangSmith dataset and `evaluate` calls; Braintrust `Eval`, `bt eval`; Inspect example; Playwright MCP tools, `--caps=vision`, CLI vs MCP note; test agents and `--loop` values; healer skip; Zheng et al., PPI, Chouldechova, Kleinberg, CheckList.

**Not confirmed from a primary source:** ML Test Score half-point / minimum scoring (Google's page gives no scoring; it matches my memory of the paper); `base64` as a promptfoo strategy id (the docs list the strategy but no id in an example); Bertrand and Mullainathan 2004, Machalica's ICSE-SEIP venue, Landis and Koch, Pocock and O'Brien-Fleming, mSPRT, NIST AI 600-1 and ISO/IEC 42001 are from memory; `@modelcontextprotocol/inspector` likewise. Giskard's quickstart prose mentions `answer_key` where its code uses `target_key`; the lesson follows the code.

## Expected outputs checked by hand

`retry`, `cost`, `split`, `diff`, `bdd`, `correct`, `wil`, `clean`, `bh`, `stab`, `field`, `eo`, `psi`, `burn`, `budget`, `grill`, `score`, and all 26 new exercises. No author expect encoded wrong behaviour.

## Example cells versus prose

All cells in all lessons were run. Checked numbers include: 0.92 / 0.40 (02/01), 0.785 and 0.55 slope (03/03), [-0.12, 0] (04/02), 683 and "over 20 times" (04/03), 0.0352 and the 0.2 raw rate (04/04), the unchanged average (05/01), the False negation line (07/02), slice 0.174 (07/04), the "bug hidden" heal (10/03). The one mismatch was MR4, fixed. The new peeking cell prints 0.051 and 0.195, matching "about 20%".

## Added content

26 new exercises (`key`, `rates`, `counter`, `kappa`, `rule`, `paired`, `npair`, `peek`, `diag`, `contract`, `session`, `cm`, `contain`, `cf`, `suspects`, `slices`, `ks`, `ht`, `sticky`, `pertask`, `matrix`, `heal`, `locked`, `differ` in existing lessons, with `select` and `flake` in new lesson 10/05). Established and emerging status labels now head the lessons in modules 09 to 11 where the status is not obvious.

## Known limits

Tools run as re-implementations; SDK code is static and unexecuted. The bias and legal notes are general, not legal advice.
