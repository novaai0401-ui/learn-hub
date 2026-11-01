# Testing AI track (AI 9: Testing AI and AI-assisted testing): topic checklist (acceptance test)

Sources consulted:
- promptfoo docs: configuration guide, red-team quickstart and configuration (https://www.promptfoo.dev/docs/configuration/guide/, https://www.promptfoo.dev/docs/red-team/quickstart/, https://www.promptfoo.dev/docs/red-team/configuration/)
- DeepEval getting started (https://deepeval.com/docs/getting-started)
- Ragas docs: quickstart and faithfulness (https://docs.ragas.io/en/stable/getstarted/evals/, https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/faithfulness/)
- LangSmith evaluation guide (https://docs.langchain.com/langsmith/evaluate-llm-application)
- Braintrust eval SDK (https://docs.braintrust.dev/start/eval-sdk)
- Inspect (https://inspect.aisi.org.uk/)
- Giskard docs and Checks quickstart (https://docs.giskard.ai/, https://docs.giskard.ai/oss/checks/quickstart)
- Playwright Test Agents (https://playwright.dev/docs/test-agents) and Playwright MCP README (https://github.com/microsoft/playwright-mcp)
- OWASP Top 10 for LLM Applications 2025 (https://genai.owasp.org/llm-top-10/)
- Harman et al., "Mutation-Guided LLM-based Test Generation at Meta" (https://arxiv.org/abs/2501.12862)
- Coverage of OpenAI's Promptfoo acquisition announcement (https://techinformed.com/openai-moves-to-bring-promptfoo-into-frontier/)
- Interview lists: Cloudsoft Solutions LLM evaluation questions (https://cloudsoftsol.com/blog/llm-evaluation-interview-questions/), Kore1 LLM engineer questions (https://www.kore1.com/llm-engineer-interview-questions/), techinterview.org post-LLM ML interviews (https://www.techinterview.org/post/3233474925/ml-engineer-interview-post-llm-era/)
- From prior knowledge, not re-fetched: Chen 1998 (metamorphic testing), Ribeiro et al. 2020 (CheckList), Breck et al. 2017 (ML Test Score), Barr et al. 2015 (oracle problem), Zheng et al. 2023 (MT-Bench), Angelopoulos et al. 2023 (PPI), Chouldechova 2017, Kleinberg et al. 2016, Bertrand and Mullainathan 2004, Alshahwan et al. 2024 (TestGen-LLM), METR 2025.

Status legend: Covered = real explanation plus a runnable example or exercise. Lessons are `<module>/<lesson>` in `content/testing-ai/`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Why nondeterminism breaks classic testing | 01/01 | Covered |
| 2 | Offline, online, layered checks, metric families | 01/02 | Covered |
| 3 | Scripted fakes, record-replay | 01/03 | Covered |
| 4 | Golden datasets, strata, versioning, contamination | 02/01 | Covered |
| 5 | Eval harness anatomy | 02/02 | Covered |
| 6 | Eval-driven development, error analysis | 02/03 | Covered |
| 7 | BDD behaviour specs | 02/04 | Covered |
| 8 | LLM judge design and validation | 03/01 | Covered |
| 9 | Judge biases | 03/02 | Covered |
| 10 | Confidence intervals, Wilson, rule of three | 04/01 | Covered |
| 11 | Bootstrap and CI gate | 04/02 | Covered |
| 12 | Sample size and power | 04/03 | Covered |
| 13 | Prompt regression, model upgrades | 05/01 | Covered |
| 14 | RAG evals | 05/02 | Covered |
| 15 | Agent trajectory and tool-call tests | 05/03 | Covered |
| 16 | Guardrail tests | 06/01 | Covered |
| 17 | Red-team suites, OWASP mapping | 06/02 | Covered |
| 18 | Prompt-injection tests | 06/03 | Covered |
| 19 | Bias and fairness | 06/04 | Covered |
| 20 | Data validation | 07/01 | Covered |
| 21 | Invariance and directional tests | 07/02 | Covered |
| 22 | Metamorphic testing | 07/03 | Covered |
| 23 | Drift: PSI, KS | 08/01 | Covered |
| 24 | Online evals and monitoring | 08/02 | Covered |
| 25 | Shadow, canary, A/B for models | 08/03 | Covered |
| 26 | Cost and latency budgets | 08/04 | Covered |
| 27 | Tools: promptfoo, DeepEval, Ragas, LangSmith, Braintrust, Inspect, Giskard | 09/01-04 | Covered |
| 28 | Generating and reviewing tests with AI | 10/01 | Covered |
| 29 | Playwright MCP and agents | 10/02 | Covered |
| 30 | Self-healing locators and risks | 10/03 | Covered |
| 31 | Coding agents with TDD loops | 11/01 | Covered |
| 32 | Test oracles for AI-written code | 11/02 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Kappa, Rogan-Gladen correction, PPI | 03/03 | Covered |
| 2 | Paired tests, McNemar, multiple comparisons, peeking | 04/04 | Covered |
| 3 | Non-inferiority margin, three-outcome gate, block bootstrap | 04/02 | Covered |
| 4 | Conversation evals, user simulators, field-level extraction scoring | 05/04 | Covered |
| 5 | Containment testing, canaries, exfiltration routes | 06/03 | Covered |
| 6 | Fairness impossibility, counterfactual tests | 06/04 | Covered |
| 7 | ML Test Score, slices, model sanity tests | 07/04 | Covered |
| 8 | Shadow side effects, sticky assignment, bundle versioning | 08/03 | Covered |
| 9 | Mutation testing and LLM mutants (ACH); mutating evals | 10/04 | Covered |
| 10 | Test tampering by agents, hidden tests | 11/01 | Covered |
| 11 | Property-based and differential oracles, oracle independence | 11/02 | Covered |
| 12 | Established versus emerging versus speculative; evolving role | 11/03 | Covered |

## Top 20 interview questions
All 20 are answered in 12/01, with depth in the cited lessons and follow-ups there.
| # | Question | Lesson |
|---|---|---|
| 1 | How do you test an LLM app? | 01/02 |
| 2 | Why does classic testing fail? | 01/01 |
| 3 | What is a golden dataset? | 02/01 |
| 4 | What is eval-driven development? | 02/03 |
| 5 | How do LLM judges work and fail? | 03/01, 03/02 |
| 6 | How do you trust a judge's number? | 03/03 |
| 7 | How many examples do you need? | 04/03 |
| 8 | Is a 2-point drop real? | 04/02, 04/04 |
| 9 | Why not retry failed evals? | 01/01 |
| 10 | How do you regression-test prompts and model upgrades? | 05/01 |
| 11 | How do you evaluate RAG? | 05/02 |
| 12 | How do you test agents? | 05/03 |
| 13 | How do you test prompt injection? | 06/03 |
| 14 | What is red teaming? | 06/02 |
| 15 | How do you test fairness? | 06/04 |
| 16 | What is metamorphic testing? | 07/03 |
| 17 | How do you detect drift? | 08/01 |
| 18 | Shadow, canary or A/B? | 08/03 |
| 19 | How do you review AI-generated tests? | 10/01, 10/04 |
| 20 | What is the oracle problem with AI code? | 11/02 |

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | Eval harness with a fake LLM | 02/02 (run, `diff`) |
| 2 | Judge with bias correction | 03/03 (run, `correct`) |
| 3 | Bootstrap CI gate | 04/02 (run, `block`) |
| 4 | Red-team suite | 06/02 (run, `asr`) |
| 5 | Metamorphic tests | 07/03 (run, `mr`) |
| 6 | Drift PSI and KS | 08/01 (run, `psi`) |
| 7 | Trajectory checker | 05/03 (run, `args`) |
| 8 | TDD loop with a scripted agent | 11/01 (run, `tamper`) |
| 9 | Mutation tester | 10/04 (run, `mut`) |
| 10 | Self-healer and triage | 10/03 (run, `triage`) |
| 11 | Design an eval pipeline | 12/03 (`design`) |

## Auditor additions (2026-11-02)

Checked against the eval-engineering interview guide (https://www.techinterview.org/post/3233475313/interviewing-ai-eval-engineering-roles-2026/), the ML evaluation question bank (https://vionwinnie.github.io/engineering/ml-evaluation-engineer-question-bank/), Kore1's LLM list (already above), Machalica et al. "Predictive Test Selection" (https://arxiv.org/abs/1810.05286), and tool docs.

| # | Area | Item | Lesson | Status |
|---|---|---|---|---|
| Core 33 | core | Human labelling process: guide, double labelling, adjudication, vendor audits | 03/01 | Covered |
| Core 34 | core | Importance weighting of targeted samples (Horvitz-Thompson) | 08/02 (`ht`) | Covered |
| Senior 13 | senior | Predictive test selection, test impact analysis, flake triage | 10/05 (new) | Covered |
| Senior 14 | senior | Tool contract tests, `tools/list` snapshots, MCP Inspector | 05/03 (`contract`) | Covered |
| Senior 15 | senior | Peeking measured; group sequential and always-valid methods | 04/04 (`peek`) | Covered |
| Senior 16 | senior | Tests as governance evidence: NIST AI RMF, ISO/IEC 42001, EU AI Act | 06/02 | Covered |
| Hands-on 12 | hands-on | Normalised cassette key | 01/03 (`key`) | Covered |
| Hands-on 13 | hands-on | Tool schema contract test | 05/03 (`contract`) | Covered |
| Hands-on 14 | hands-on | Budgeted test selection and flake detection | 10/05 (`select`, `flake`) | Covered |
| Hands-on 15 | hands-on | Reweight a targeted online sample | 08/02 (`ht`) | Covered |
