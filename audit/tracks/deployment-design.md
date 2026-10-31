# Audit: deployment-design

Auditor grades after reading all 42 lessons in full. Grades are the auditor's judgement against the rubric in the brief. Cell and exercise results are measured.

## Final score

| Area | Items | Covered | Partial | Missing | % | Round 0 Covered | Round 1 Covered |
|---|---|---|---|---|---|---|---|
| Core | 20 | 20 | 0 | 0 | 100% | 15 (75%) | 20 |
| Senior | 30 | 30 | 0 | 0 | 100% | 6 of 13 listed, 0 of 17 added (20%) | 30 |
| Top-20 | 20 | 20 | 0 | 0 | 100% | 0 (all Partial: one-liners with no follow-up) | 20 |
| Hands-on | 20 | 20 | 0 | 0 | 100% | 10 (50%) | 20 |

Two rounds: round 0 graded the author's work, round 1 filled it and re-graded the changed items. Running the cells then caught a wrong z value in my own new text, which was corrected.

Verify: 42 lessons, 69 exercises, 69 passed, 0 failed, 0 structural problems, 0 run-cell warnings.

## Per-item grades

| Item | Evidence | Round 0 | Final |
|---|---|---|---|
| Core 1 | 01/01 | Covered | Covered |
| Core 2 | 01/02 | Covered | Covered |
| Core 3 | 01/03 | Covered | Covered |
| Core 4 | 01/04 | Covered | Covered |
| Core 5 | 02/01 | Covered | Covered |
| Core 6 | 02/02 | Covered | Covered |
| Core 7 | 02/03 | Covered | Covered |
| Core 8 | 03/01 | Covered | Covered |
| Core 9 | 03/02 | Covered | Covered |
| Core 10 | 03/03 | Covered | Covered |
| Core 11 | 04/01-02 | Covered | Covered |
| Core 12 | 04/04 | Covered | Covered |
| Core 13 | 05/01 | Covered | Covered |
| Core 14 | 05/02 | Covered | Covered |
| Core 15 | 06/01-02 | Partial | Covered |
| Core 16 | 07/01 | Covered | Covered |
| Core 17 | 08/01-03 | Partial | Covered |
| Core 18 | 09/02 | Partial | Covered |
| Core 19 | 10/01-02 | Partial | Covered |
| Core 20 | 11/04 | Partial | Covered |
| Senior 1 | 03/01 | Covered | Covered |
| Senior 2 | 04/03 | Covered | Covered |
| Senior 3 | 07/02 | Covered | Covered |
| Senior 4 | 07/03 | Partial | Covered |
| Senior 5 | 06/02 | Covered | Covered |
| Senior 6 | 09/01 | Partial | Covered |
| Senior 7 | 09/03 | Partial | Covered |
| Senior 8 | 10/02 | Partial | Covered |
| Senior 9 | 10/03 | Partial | Covered |
| Senior 10 | 10/04-05 | Partial | Covered |
| Senior 11 | 11/01 | Covered | Covered |
| Senior 12 | 11/02 | Covered | Covered |
| Senior 13 | 11/03 | Partial | Covered |
| Senior 14 (added) | 08/01 | Missing | Covered |
| Senior 15 (added) | 08/02 | Missing | Covered |
| Senior 16 (added) | 08/03 | Missing | Covered |
| Senior 17 (added) | 09/01 | Missing | Covered |
| Senior 18 (added) | 09/02 | Missing | Covered |
| Senior 19 (added) | 09/03 | Missing | Covered |
| Senior 20 (added) | 10/01 | Missing | Covered |
| Senior 21 (added) | 10/02 | Missing | Covered |
| Senior 22 (added) | 10/03 | Missing | Covered |
| Senior 23 (added) | 10/04 | Missing | Covered |
| Senior 24 (added) | 10/05 | Missing | Covered |
| Senior 25 (added) | 11/02 | Missing | Covered |
| Senior 26 (added) | 11/04 | Missing | Covered |
| Senior 27 (added) | 12/01 | Missing | Covered |
| Senior 28 (added) | 04/03 | Missing | Covered |
| Senior 29 (added) | 07/03 | Missing | Covered |
| Senior 30 (added) | 06/01-02 | Missing | Covered |
| Top-20 Q1-20 | 12/01 numbered list, each with a follow-up | Partial | Covered |
| Hands-on 1-10 | Exercises named in the checklist | Covered | Covered |
| Hands-on 11-20 (added) | Exercises named in the checklist | Missing | Covered |

## Fact corrections

1. 03/01: "Same ratio" was false (2.5x vs 2x). Cell changed to 50 errors; text now gives z 1.28 and 6.34.
2. 09/02: strategy table gave separate RPO and RTO values not in the AWS whitepaper; replaced with its combined figures and its pilot light/warm standby distinction. Hot standby added.
3. 11/03: Google Cloud was vague; it has six pillars.
4. 06/01: AWS provider pin moved to `~> 6.0`. Licence text made exact: BUSL 1.1, 10 August 2023, from 1.6.0, four-year conversion to MPL 2.0. `+/-` plan symbol added.
5. 06/02: `use_lockfile` given versions (1.10 experimental, 1.11 GA), default false and `.tflock` permissions; exit code 1 added to the text and cell; Terraform Cloud renamed HCP Terraform.
6. 07/03: SLSA v1.1 is retired; v1.2 has Build and Source tracks. cosign example pinned to one identity, with cosign 3 bundle and Rekor v2 notes.
7. 08/02: termination order was wrong when preStop exists, as SIGTERM follows the hook. Sleep status now alpha 1.29, beta 1.30, stable 1.34.
8. 08/03: PDB scope corrected; a rolling update does not obey it.
9. 05/01: OpenGitOps does not require Git; pull security caveat added.
10. 10/04 vs 10/05: TTM was measured from two different points; the cell now labels both.
11. 11/04: DORA groups added, with recovery time under throughput.
12. 07/02: Log4Shell fix target moved to 2.17.1 during the incident.

## Exercises checked by hand

roll, bg, canary, sm, backfill, tf, rotate, avail, sim, burn, budget, hpa, dora, cost, pred, and all 18 new exercises. No existing `expect` was wrong.

## Example cells

All `run` cells were executed with node and compared with their prose. Mismatches: 03/01 and 10/04, plus unrounded output in 12/02. All fixed.

## Evidence limits

- preStop 2 s extension: recalled from the Kubernetes pod lifecycle page; the fetched excerpt did not reach that passage.
- Sleep GA in 1.34 rests on KEP-3960 tracking, not release notes.
- DPDP Rules date, PCI 4.0.1, the SOC 2 types, IBM ownership, the rota numbers, the HPA defaults and the CrashLoopBackOff cap come from established knowledge and were not fetched in this audit.
- Sources for the Top-20 list covered deployment strategies well, with little on multi-region and SRE questions.
