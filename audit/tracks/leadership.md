# Leadership track audit

Auditor: independent pass, 2026-10-26. Checklist: `audit/topics/leadership.md` (24 core, 14 senior + 6 added, 20 top questions, 10 hands-on + 6 added).

## Final scores

| Area | Round 1 (after checklist strengthening) | Round 2 (final) |
|---|---|---|
| Core (24) | 24 Covered = 100% | 24 Covered = **100%** |
| Senior (20) | 14 Covered, 3 Partial, 3 Missing = 70.0% | 20 Covered = **100%** |
| Top-20 (20) | 20 Covered = 100% | 20 Covered = **100%** |
| Hands-on (16) | 10 Covered, 6 Missing = 62.5% | 16 Covered = **100%** |

Two rounds. Against the author's original checklist, round 1 was 100% in all four areas. Every gap came from the front-end-lead additions.

Final verify line: `48 lessons, 50 exercises, 50 passed, 0 failed, 0 structural problems, 0 run-cell warnings`

Grading method: each lesson is a model-answer outline with signals, a runnable tool and 5 Q&A. All 42 original lessons have 5 `**Q:**` entries. Lesson 01/02 and every exercise section listed below were read in full. The other original items were graded from a grep for their key terms, followed by reading the matched section.

## Per-item grades (final)

Core: all Covered at the lesson in the checklist column. Evidence by key term: loop and bar raiser 01/01; leveling axes and archetypes 01/02 "The four axes", "StaffEng archetypes"; LP rubric 01/03 (16-row table); STAR/CARL with time budget 02/01; story matrix 02/02; probes 02/03; conflict/pushback 03/01; failure 03/02; influence/migration 03/03; ambiguity/one-way doors 03/04; why leaving 03/05; RFC/ADR 04/01; decision matrix and sensitivity 04/02; Fowler quadrant 04/03; review culture/paved road 04/04; build vs buy 04/05; PERT and cone of uncertainty 05/01; risk register 05/02; Kanban/WIP/Little's law 05/03; DORA/Goodhart 05/04; RICE/WSJF 05/05.

Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1–14 | original items | Covered | 06/01 sponsorship; 06/02 SBI; 06/03 1:1s; 06/04 structured interviews/calibration; 06/05 Edmondson; 07/01–07/03 BLUF, RACI/DACI, disagree-and-commit; 08/01 IC roles/SEV; 08/02 blameless; 09/01–09/04; 10/01, 10/03 BATNA; 10/02 |
| 15 | FE platform migration | Covered (R1 Partial: generic migration in 03/03 only) | 12/01 "Model-answer structure", "Micro-frontend specifics" |
| 16 | Design system ownership | Covered (R1 Partial: one-line mentions in 04/04, 11/03) | 12/02 "Operating models", "Versioning and breaking changes" |
| 17 | Feature vs platform investment | Covered (R1 Partial: "standing budget" bullet in 04/03) | 12/03 all sections |
| 18 | Platform/SRE partnership | Covered (R1 Missing) | 12/04 "Vocabulary", "What front-end owns in reliability" |
| 19 | Remote/distributed teams | Covered (R1 Missing) | 12/05 |
| 20 | AI-assisted engineering governance | Covered (R1 Missing) | 12/06 "Model answer", "Risks and controls" |

Top-20: all Covered by the question-to-lesson mapping in the checklist (03/01–03/05, 04/03–04/05, 05/01, 05/04, 06/01–06/02, 08/01–08/02), with answer rubrics in 11/03. Q13 is now also covered front-end-specifically in 12/01.

Hands-on: 1–10 exist as checked exercises at the listed lessons. 11–16 were added: `migration-gate`, `ds-semver`, `payback-triage`, `rum-sli`, `tz-overlap`, `ai-policy`.

## Expected outputs checked by hand (10 original + 6 new)

`pert-summary` (E=6+4+4=14, sd=sqrt(4+1+4)=3), `wsjf-rank` (D 10; B and A tie at 3, smaller job first; E 2.38; C 2), `rice-score` (21333.3 to 21333; 600), `littles-law` (4, 2.25 to 2.3, floor 7.5 = 7, 7), `error-budget` (2000 allowed, 70%; 15% caution; over budget freeze), `sensitivity` (3.65 vs 3.35; autonomy bump 4.05 vs 4.35 flips), `risk-rank`, `update-cadence` (SEV2 from T=10: 70/130/190 printed as T+60/120/180), `four-keys` (3.5/wk, median 14, 2/7 = 28.6%, (30+90)/2 = 60), `level-candidate`. All were correct; no solution/expect pair needed fixing. All six new exercises were computed by hand before running.

## Fact corrections

1. **DORA metrics (05/04, its Interview check, 11/01 rapid-fire #21).** The lesson grouped four metrics as throughput/stability and called rework rate "unplanned deployments to fix user-facing problems", an extra stability signal. Corrected to dora.dev's current model: five metrics since the 2024 report. Throughput is change lead time, deployment frequency and failed deployment recovery time; instability is change fail rate and deployment rework rate. MTTR was renamed in 2023, and the 2021 "reliability as fifth metric" framing was dropped. Rework rate was confirmed as added in 2024.
2. **SRE on-call (08/03).** "At most two incidents per 8 to 12-hour shift" was corrected to the SRE book ch. 11 wording: a maximum of 2 incidents per 12-hour shift, derived from about 6 h per incident. The 50% ops cap was confirmed.
3. **Checklist source URL** updated to dora.dev/guides/dora-metrics.

Verified as correct with no change: the 16 Amazon LPs (names and order, with 2021 additions); the StaffEng archetypes (Tech Lead, Architect, Solver, Right Hand).

## Checklist additions

Senior items 15–20 and hands-on 11–16. They are listed under "Auditor additions" in `audit/topics/leadership.md`, with sources.

## Run-cell prose check

Every `js run` cell (48 cells, one per lesson) was run with node and its output was compared with the prose around it: numbers, ordering, branch taken and "notice" claims. Script: `track-runcells.mjs` in the session scratchpad.

Cells checked: 01/01-03, 02/01-03, 03/01-05, 04/01-05, 05/01-05, 06/01-05, 07/01-03, 08/01-03, 09/01-04, 10/01-03, 11/01-03, 12/01-06.

Mismatches fixed:

1. 06/03 `delegation-and-one-on-ones`: the prose said "low skill + high risk → level 2". The cell gives level 2 to the mid engineer (skill 3, risk 5) and level 1 to the junior (skill 1, risk 5). The prose now says moderate skill + high risk → level 2 and low skill + high risk → level 1.
2. 09/01 `coding-rounds-thinking-aloud`: the prose said that skipping clarification and approach "saves 6 minutes". Against the plan, the logged run saves 10 minutes (clarify 3 + approach 4 + examples skipped 3), and coding runs 12 minutes over. The prose now uses those figures.

Final verify: `48 lessons, 50 exercises, 50 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.
