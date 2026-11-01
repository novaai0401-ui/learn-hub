# Testing AI track audit (2026-11-01)

Author self-audit, so it is not independent. All 45 lessons were reviewed against `audit/topics/testing-ai.md`. Every run-cell output and exercise expect was inspected, and the key numbers were worked by hand. Tool APIs were checked against the official docs listed in the checklist.

## Final scores

| Area | Items | Covered | Partial | Missing |
|---|---|---|---|---|
| Core | 32 | 32 | 0 | 0 |
| Senior | 12 | 12 | 0 | 0 |
| Top-20 | 20 | 20 | 0 | 0 |
| Hands-on | 11 | 11 | 0 | 0 |

## Corrections made during the audit

- 04/04 `bh`: my expected first line was wrong. By hand, 0.03 > 0.025 and 0.04 > 0.0375, so only one discovery. Fixed to `[0]`.
- 08/01 `psi`: third value was wrong. By hand the empty bin contributes about 0.69, giving 0.7019. Fixed, and the floor's effect is now explained.
- 04/03: "25 times" corrected to "over 20 times" (14,749 / 683).
- 10/02: cleaned a convoluted exercise solution.
- 10/04: the ACH coverage claim now quotes the paper's figure (277 of 571).
- 12/01: Top-20 answers were thin, so follow-ups were added for the likeliest pushes.
- Removed an unsourced claim about how often eval failures come from bad labels.

## Known limits

- Tools run as re-implementations with fake LLMs; real SDK code is static and not executed here.
- The Ragas page showed no version or `evaluate()` call, so the lessons use only the metric APIs shown. Older `evaluate()` usage is in `rag` 12/02.
- Giskard's install name and Suite API were not on the pages read, so neither is taught in code.
- Promptfoo's acquisition is reported from press coverage of the March 2026 announcement. Whether it has closed was not confirmed, and the primary OpenAI post was not opened.
- Academic citations marked in the checklist come from prior knowledge and were not re-fetched.
- The bias, fairness and legal notes are general, not legal advice.
