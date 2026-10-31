# Agile track audit

Auditor pass of 2026-10-31. Every lesson read in full. No build or commit run.

## Score

| Area | Items | Round 1 C/P/M | Round 2 C/P/M | Final |
|---|---|---|---|---|
| Core | 23 | 13/8/2 | 23/0/0 | 100% |
| Senior | 21 | 9/7/5 | 21/0/0 | 100% |
| Top 20 | 20 | 0/20/0 | 20/0/0 | 100% |
| Hands-on | 10 | 9/0/1 | 10/0/0 | 100% |

Round 1 is graded against the strengthened checklist. Grades are the auditor's judgement from reading the text. Rounds: 2.

## Grades

| Item | Grade | Evidence |
|---|---|---|
| C1-3 Why agile, values, principles | Covered | 01/01-04 |
| C4 Theory, pillars, values | Covered | 02/01 |
| C5 Accountabilities | Covered | 02/02 |
| C6 Events | Covered | 02/03 |
| C7 Artifacts | Covered | 02/04 |
| C8-11 Stories, criteria, DoD/DoR, refinement | Covered | 04/01-04 |
| C12-14 Estimation, velocity, charts | Covered | 05/01-03 |
| C15-16 Kanban, flow metrics | Covered | 06/01-02 |
| C17-18 XP, Lean | Covered | 07/01-02 |
| C19 Retrospectives | Covered | 08/01-02 |
| C20-21 Sprint Goal, Increment | Covered | 02/03, 02/04 |
| C22-23 Debt, dependencies | Covered | 04/05 |
| S1-6 SM stances, coaching, impediments, conflict, PO, anti-patterns | Covered | 03/01-06 |
| S7-9 Monte Carlo, Little's Law, Kanban with Scrum | Covered | 05/04, 06/03-04 |
| S10 Scaling | Covered | 09/01-04 |
| S11, S20 Distributed, hybrid | Covered | 10/01 |
| S12, S21 Metrics | Covered | 11/01 |
| S13 DORA | Covered | 11/02 |
| S14 Certification | Covered | 12/01-02 |
| S15-19 Change, coach, 90 days, OKRs, AI | Covered | 03/07 |
| Q1-20 | Covered | 13/01, Q7-9 also 13/03 |
| H1-10 | Covered | see checklist |

## Collision check

Modules 01-03 and track.json matched the author's bundle (agile-only-b1.txt) file by file with line endings normalised: 18 of 18 identical, nothing missing, nothing restored. Author's 03/05 and 03/06 lessons are present.

## Fact corrections

1. 05/03: said burndowns and burnups are not in the Guide. The 2020 Guide names both as example forecasting practices.
2. 02/01: said the Guide has no burndowns; reworded to "prescribes".
3. 01/04: self-management wording now matches the Guide: who does what, when and how.
4. 13/01 Q8: implied the PO may cancel when the goal is merely broken. Cancelling applies only when the goal is obsolete.
5. 06/01: Kanban Guide authorship and version updated to v2025.5; SLE and WIP control wording tightened.
6. 06/02: "only leading indicator" and the claim that inclusive counting is a Guide convention removed.
7. 07/01: respect added in the 2004 XP second edition; mob programming is not an original XP practice.
8. 08/01: 2017 rule on a mandatory improvement noted as removed; Prime Directive paraphrased.
9. 09/03: SAFe configurations are four (Full was missing); ART planning board naming; IP iteration added.
10. 11/02: rework rate definition corrected to dora.dev (unplanned deployments resulting from a production incident); names now change fail rate and deployment rework rate.
11. 09/04: Scrum of Scrums group size is four or five; Executive MetaScrum and EAT definitions aligned to the guide.
12. 13/02: "Who owns Sprint Goal" reworded to whole Scrum Team defines it.

## Principles and Guide check

All 12 principles in 01/03 and 01/04 checked in order against agilemanifesto.org, in paraphrase. Scrum facts checked against scrumguides.org: pillars, values, accountabilities, timeboxes, commitments, cancellation, Daily Scrum attendance, Sprint Goal definition, Increment.

## Exercises checked by hand

vm 36, wait 2.67, drag 130, hours 11.25, carry 18.3, cod 116, poker, pct 17, age b, vsm 7 53 11.7, ll 4 6, tp 4 2, paths 36 12, wrong 12 13, burnup 4 5, debt 4 true, adkar. No errors found.

## Run cells

All 45 lessons' js run cells executed with node and compared with their prose. Mismatch fixed: 11/01 printed "items delivered did not change" while prose said a slight fall.

## Not verified at a primary source

- Nexus details: the Nexus Guide pages returned no content; checked against secondary sources and memory.
- PSM I figures: Scrum.org's page returned no content; CSM 50 questions and 74% rest on a Scrum Alliance support page snippet, renewal on third parties.
- DORA 2025 move to team profiles: from the author's source and memory; dora.dev's guide only confirms it shows no tiers.
- SAFe 6.0 ART details (planning board, IP iteration, roles): configurations confirmed by search, the rest from memory.
- Kotter, ADKAR, Fowler quadrant and zombie Scrum attribution: from memory, not looked up.
