# PMP track audit

Audited 2026-10-31. Verify line: `47 lessons, 59 exercises, 59 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.

## Scores

| Round | Core | Senior | Top 20 | Hands-on |
|---|---|---|---|---|
| 1 (as found) | 11 Covered, 2 Partial, 7 Missing of 20 (55%) | 3 Covered, 2 Partial of 5 (60%) | 0 Covered, 20 Partial (0%, one-line stubs) | 3 of 9 (33%); 6 lessons absent |
| 2 (final) | 20 of 20 (100%) | 13 of 13 (100%) | 20 of 20 (100%) | 14 of 14 (100%) |

Round 1 grades are my judgement from reading the lessons as found: 7 core items were absent (12-18), and core 19 and 20 were Partial (procurement lessons missing, thin agile). No item is Partial or Missing in round 2.

## Per-item grades (final)

| Item | Grade | Evidence |
|---|---|---|
| Core 1-3 exam, fees, outline | Covered | 01/01-03 |
| Core 4-7 foundations | Covered | 02/01-04, "Going deeper" sections |
| Core 8-10 integration | Covered | 03/01-03 |
| Core 11 scope | Covered | 04/01-02 |
| Core 12 schedule | Covered | 05/01 PERT; 05/02 passes; 05/03 compression |
| Core 13 cost, EVM | Covered | 06/01 stack; 06/02 indices; 06/03 forecasts |
| Core 14-15 quality, resources | Covered | 07/01, 07/02 |
| Core 16-17 comms, stakeholders | Covered | 08/01, 08/02 |
| Core 18 risk | Covered | 09/01, 09/02 |
| Core 19 procurement | Covered | 10/01-03 |
| Core 20 agile | Covered | 11/01-03 |
| Senior 1-5 | Covered | 12/01-04, 11/03, 14/04 |
| Senior 6-13 | Covered | see checklist additions |
| Top 20 | Covered | 14/01, each with a full answer and specifics |
| Hands-on 1-9 | Covered | ids evm, eac, cpm, pert, ch, tree, emv, pta, vel, aevm, mock1-6 |
| Hands-on 10-14 | Covered | ids crash, pareto, coq, raci, emv, pay |

## Mock exam measured

180 questions: 71 predictive (39.4%), 61 agile, 48 hybrid; 57 People (31.7%), 75 Process (41.7%), 48 Business Environment (26.7%). Every part opens with a case; part 2's case has a data table. Answer letters are balanced by a seeded shuffle.

Limits: all single answer. It has no multiple response, matching or point-and-click, and some late items are short. It is not calibrated to the real pass level.

## Fact corrections

- 11/01: sprint timebox cell gave a month's maximums for two weeks; now 4, 2, 1.5 hours, with prose fixed.
- 01/02: all fees now labelled unconfirmed; PMI's pages returned 403, the outline has no fees; member conflict restated.
- 13/02: calculator and brain-dump answers no longer imply unconfirmed rules; TCPI to EAC, free float, path SD, crash slope, fee and sigma added.
- Old mock: claimed predictive share of 62% and stub reasons; replaced. A WSJF item drafted during rewriting was caught and corrected before publication.
- Confirmed from PMI's outline: weights, 180/170/10, 240 minutes, breaks, 40/60 mix, eligibility tiers, CAPM waiver, retakes, 60 PDUs.
- Not confirmed from a primary source: fees; calculator rules; Eighth Edition details (paid text, labelled as secondary).

## Hand-checked exercises

pert, cpm, crash, stack, evm, eac, pareto, coq, pay, pta, emv, tree, dr, vel, aevm: 15 worked by hand, no solution change needed. All 41 `run` cells outside the mocks were executed with node and compared with their prose.
