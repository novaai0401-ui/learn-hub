# CI/CD track audit (`cicd`)

Auditor: independent pass, 2026-10-26. Checklist: `audit/topics/cicd.md` (30 core + 6 added, 15 senior + 9 added, 20 top questions, 10 hands-on + 8 added). Harness accuracy was the priority: every Harness YAML field touched below was checked against the Harness Developer Hub pages and the published v0 JSON schema (`github.com/harness/harness-schema`, `v0/pipeline.json`).

## Final scores

| Area | Round 1 (strengthened checklist) | Round 2 (final) |
|---|---|---|
| Core (36) | 29 Covered, 6 Partial, 1 Missing = 80.6% | 36 Covered, 0 Partial, 0 Missing = **100%** |
| Senior (24) | 14 Covered, 8 Partial, 2 Missing = 58.3% | 24 Covered, 0 Partial, 0 Missing = **100%** |
| Top-20 (20) | 19 Covered, 1 Partial, 0 Missing = 95.0% | 20 Covered = **100%** |
| Hands-on (18) | 10 Covered, 0 Partial, 8 Missing = 55.6% | 18 Covered = **100%** |

Two rounds. Against the author's original checklist, round 1 was core 29/30 (DORA Partial: wrong grouping of the five metrics), senior 14/15 (OPA in Harness Partial), top-20 19/20 (Q5 Partial for the same DORA error) and hands-on 10/10.

Final verify line: `42 lessons, 45 exercises, 45 passed, 0 failed, 0 structural problems, 0 run-cell warnings`

## Per-item grades (final)

Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | CI vs delivery vs deployment | Covered | 01/01 "The three terms" |
| 2 | Pipeline anatomy, DAG | Covered | 01/02 "Topological levels", conditions/retries |
| 3 | Trunk-based vs GitFlow | Covered | 02/01 "Branching models" |
| 4 | PR checks, merge queues | Covered | 02/01 "PR checks", "semantic conflict and merge queues" |
| 5 | Semver, conventional commits | Covered | 02/02 |
| 6 | Build once, digests, promotion | Covered | 02/03 "Tags vs digests", "Promotion" |
| 7 | Config per environment | Covered | 02/03 "Configuration per environment" (Next.js trap) |
| 8 | Testing pyramid, fail fast | Covered | 03/01 |
| 9 | Contract, visual regression | Covered | 03/02 |
| 10 | Flaky tests, sharding | Covered | 03/03 |
| 11 | Rolling maths | Covered | 04/01 |
| 12 | Blue/green | Covered | 04/02 (Service selector, Route weights, `harness.io/color`) |
| 13 | Canary analysis | Covered | 04/03 |
| 14 | Feature flags, rollback vs roll forward | Covered | 04/04 |
| 15 | Harness modules | Covered | 05/01 "Modules" |
| 16 | Services, envs, infra, connectors, delegates, secrets | Covered | 05/01 |
| 17 | Pipelines, stages, steps, looping | Covered | 05/02 |
| 18 | Expressions, runtime inputs | Covered | 05/03 |
| 19 | Templates, input sets, overlays | Covered | 06/01 |
| 20 | Triggers and approvals | Covered | 06/02, plus ServiceNow flow in 07/05 |
| 21 | Failure strategies | Covered | 06/03 |
| 22 | Continuous Verification | Covered (YAML corrected) | 06/04 "Verify step", "Analysis types" |
| 23 | Tekton Task/Run, params, results | Covered | 08/01 |
| 24 | Workspaces, when, finally | Covered | 08/02 |
| 25 | Triggers and Chains | Covered | 08/03 |
| 26 | Argo CD apps, app of apps, waves, drift | Covered | 09/01-03 |
| 27 | Affected builds, remote cache | Covered | 10/01-02 |
| 28 | SLSA, SBOM, signing | Covered | 11/01 |
| 29 | Scanning, OPA | Covered | 11/02 |
| 30 | DORA metrics | Covered (R1 Partial: grouped recovery time and rework rate under "Stability", no history) | 11/03 table and "How the set changed" |
| C31 | Kubernetes vs Native Helm types (added) | Covered (R1 Partial: only the word NativeHelm in 05/01) | 07/04 "Two ways to deploy a Helm chart", "OpenShift specifics" |
| C32 | Overrides V2 (added) | Covered (R1 Partial: one table row in 05/01) | 07/04 "Overrides V2" + run cell |
| C33 | Pipeline chaining (added) | Covered (R1 Partial: one Q&A in 05/02) | 07/05 "Pipeline chaining" |
| C34 | Barriers, resource constraints, Queue (added) | Covered (R1 Missing) | 07/05 table, YAML, run cell, exercise |
| C35 | CI caching (added) | Covered (R1 Partial and wrong: custom paths without key) | 07/01 caching bullets and YAML; 05/02 CI step table |
| C36 | FF SDK basics (added) | Covered (R1 Partial: vendor-neutral flags only) | 07/06 "Feature Flags SDK basics" |

Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Next.js pipeline YAML | Covered (YAML corrected) | 07/01 |
| 2 | Spring Boot canary on OpenShift with CV | Covered (rounding corrected) | 07/02 |
| 3 | GitOps and Git Experience | Covered | 07/03 |
| 4 | Delegate placement | Covered | 05/01 "Delegates", 07/04 "Delegates at scale" |
| 5 | Expand/contract | Covered | 04/04 |
| 6 | Canary statistics pitfalls | Covered | 04/03 "Baseline vs canary", 06/04 failure modes |
| 7 | Comparing CI systems | Covered | 08/04 |
| 8 | GitOps drift, pull vs push | Covered | 09/01, 09/03 |
| 9 | Cache key design, poisoning | Covered | 10/02 |
| 10 | MFE independent release | Covered | 10/03 |
| 11 | Chains provenance, SLSA levels | Covered | 08/03, 11/01 |
| 12 | OPA in Harness | Covered (R1 Partial: one paragraph and one Rego rule) | 11/02, 07/05 "OPA policies on pipelines" + exercise |
| 13 | DORA gaming, CFR vs recovery | Covered | 11/03 "Pitfalls", rework vs change fail rate paragraph |
| 14 | Platform for many teams | Covered | 12/03 "Design 3" |
| 15 | Debugging scenarios | Covered | 12/02 |
| S16 | Delegates at scale (added) | Covered (R1 Partial: `replicas=2` only) | 07/04 "Delegates at scale" + HPA exercise |
| S17 | ServiceNow flow (added) | Covered (R1 Partial: approval YAML only) | 07/05 "ServiceNow change management" |
| S18 | OPA on pipelines detail (added) | Covered (R1 Partial) | 07/05 events table, severities, Policy step, gotchas |
| S19 | Canary internals (added) | Covered (R1 Partial: rounding stated as unknown) | 07/04 "Harness-managed canary, step by step"; 07/02 rounding note |
| S20 | v1 / 3.0 schema (added) | Covered (R1 Missing) | 07/06 "v0 and v1 pipelines", "Side by side" |
| S21 | GitOps PR pipeline steps (added) | Covered (R1 Partial: names only) | 07/03 step table, deprecation note |
| S22 | STO on Kubernetes/OpenShift (added) | Covered (R1 Missing) | 07/01 dind Background step and bullet |
| S23 | IDP and Gitspaces (added) | Covered (R1 Partial: one table cell) | 07/06 "IDP and Gitspaces (awareness)" |
| S24 | Tekton v1 and release facts (added) | Covered (R1 Partial: "v0.44+, LTS since then") | 08/01 opening paragraph |

Top-20 questions
| # | Question | Grade | Evidence |
|---|---|---|---|
| 1 | Delivery vs deployment | Covered | 01/01 |
| 2 | Blue-green vs canary | Covered | 04/02, 04/03 |
| 3 | Troubleshoot a failing build | Covered | 12/02 |
| 4 | Secure a pipeline | Covered | 11/01, 11/02 |
| 5 | Delivery metrics | Covered (R1 Partial: DORA grouping wrong) | 11/03 |
| 6 | Trunk vs GitFlow | Covered | 02/01 |
| 7 | Build once, deploy many | Covered | 02/03 |
| 8 | Rollback vs roll forward | Covered | 04/04 |
| 9 | Flags vs deployments | Covered | 04/04, 07/06 |
| 10 | Harness delegate | Covered | 05/01, 07/04 |
| 11 | Service vs env vs infra | Covered | 05/01 |
| 12 | Input sets and overlays | Covered | 06/01 |
| 13 | Failure strategies | Covered | 06/03 |
| 14 | Continuous Verification | Covered | 06/04 |
| 15 | Tekton Task vs Pipeline, data passing | Covered | 08/01, 08/02 |
| 16 | Tekton Chains | Covered | 08/03 |
| 17 | GitOps, push vs pull | Covered | 09/01 |
| 18 | Monorepo CI speed | Covered | 10/01, 10/02 |
| 19 | SBOM / SLSA | Covered | 11/01 |
| 20 | Design CI/CD for MFE platform | Covered | 12/03 |

Hands-on
| # | Task | Grade | Evidence |
|---|---|---|---|
| 1 | DAG executor with conditions, failure strategies, retries | Covered | 01/02 run cells, 06/03 run cell + exercise |
| 2 | Canary analysis | Covered | 04/03 judge + `runCanary` exercise |
| 3 | Blue/green switch | Covered | 04/02 run cell + exercise |
| 4 | Semver bump | Covered | 02/02 exercise |
| 5 | Affected projects | Covered | 10/01 exercise |
| 6 | DORA calculator | Covered | 11/03 run cell + exercise |
| 7 | Input set merge | Covered | 06/01 run cell + exercise |
| 8 | Tekton params/results | Covered | 08/01 run cell + exercise |
| 9 | Sync-wave ordering | Covered | 09/02 run cell + exercise |
| 10 | OPA-style policy | Covered | 11/02 run cell, 07/05 exercise |
| H11 | Overrides V2 resolution | Covered (R1 Missing) | 07/04 run cell |
| H12 | Canary pods with rounding | Covered (R1 Missing) | 07/04 `k8s-canary-plan` |
| H13 | Delegate HPA | Covered (R1 Missing) | 07/04 `delegate-hpa` |
| H14 | Barrier outcome | Covered (R1 Missing) | 07/05 `barrier-outcome` |
| H15 | Policy set evaluation | Covered (R1 Missing) | 07/05 `opa-policy-set` |
| H16 | Resource-constraint queue | Covered (R1 Missing) | 07/05 run cell |
| H17 | JEXL to CEL | Covered (R1 Missing) | 07/06 `jexl-to-cel` |
| H18 | Flag evaluation order | Covered (R1 Missing) | 07/06 `ff-evaluate` |

## Fact corrections

Harness (checked against developer.harness.io and the v0 JSON schema)

1. **`AquaTrivy` step (07/01)**: fields `mode: orchestration`, `config: default`, `target.detection: auto`, `advanced.fail_on_severity` and `privileged` were valid. Corrected: the `image` block now has `domain` (registry host) plus `name`/`tag` instead of a full registry URL in `name`; added the required **Docker-in-Docker `Background` step**, which the Harness docs require for orchestrated container-image scans on Kubernetes or Docker build infrastructure; documented the `fail_on_severity` values (`critical | high | medium | low | none`) and the OpenShift privileged-SCC consequence.
2. **`Verify` step (06/04, 06/01, 07/02)**: analysis `type` values were wrong (`Blue Green`, `Load Test`); the schema values are `Auto | Rolling | Canary | Bluegreen | LoadTest | SimpleVerification`. Removed `isMultiServicesOrEnvs` and `failOnNoAnalysis` from hand-written YAML because the published schema does not list them on the Verify step; "Fail on no analysis" is now described as the documented step option. Sensitivity values written as `Low | Medium | High` per the schema. `deploymentTag` uses the documented `<+serviceConfig.artifacts.primary.tag>`; duration must be a multiple of 5 minutes; added `SimpleVerification` to the analysis table and the documented behaviour that Verify is **skipped** when no `<service>_<environment>` monitored service exists. Template Verify step gained its `monitoredService` block.
3. **`instanceSelection` percentage rounding (07/02, 05/02)**: the run cell used `Math.round` with "check your version's behaviour". Harness docs state Harness **rounds up** (50% of 3 replicas = 2 pods). Changed to `Math.ceil`, stated it in 05/02 and 07/02, added the `harness.io/track` labels.
4. **Cache Intelligence (07/01)**: `caching: { enabled: true, paths: [node_modules, .next/cache] }` would silently disable Cache Intelligence: custom paths must be absolute (under `/harness` or declared in `sharedPaths`) and require a `key`. Fixed the YAML and documented `key`, `paths`, `policy` (`pull | push | pull-push`, default `pull-push`), `override`, default-on for new stages and the object-storage requirement on self-managed infrastructure.
5. **Docker layer caching (07/01)**: `caching: true` on `BuildAndPushDockerRegistry` switches to BuildKit/Buildx, which needs privileged pods on self-managed Kubernetes. Contradicted the same lesson's OpenShift guidance; set to `false` with an explanation.
6. **Cache steps (05/02, 07/01)**: list extended to the real step types `SaveCacheS3`/`RestoreCacheS3`, `SaveCacheGCS`/`RestoreCacheGCS` (no `region`), `SaveCache`/`RestoreCache` (Harness-hosted), with their required fields.
7. **GitOps step names (07/03)**: `GitOpsUpdateReleaseRepo`, `MergePR`, `GitOpsFetchLinkedApps`, `GitOpsSync` confirmed in the PR-pipeline docs and schema. Added `RevertPR` (rollback) and the `UpdateGitOpsApp`, `GitOpsRollback`, `GitOpsGetAppDetails` types, that Fetch Linked Apps applies to ApplicationSet workflows only, and the documented deprecation of the GitOps Deployment Repository manifest on 4 October 2026.
8. **OpenShift manifests (07/02)**: removed the unsupported claim that "canary steps take an OpenShift flag"; replaced with the real `OpenshiftTemplate` / `OpenshiftParam` manifest types.
9. **Rapid-fire (12/01)**: `failOnNoAnalysis?` row rewritten as the Fail on no analysis option.

Tekton

10. **API and releases (08/01)**: "stable API `tekton.dev/v1` (Pipelines v0.44+, LTS releases since then)" replaced with the release-note facts: v1 CRDs first served in v0.43.0 (December 2022), Pipelines 1.0 in May 2025, latest v1.17 (October 2026), LTS lines v1.15, v1.12, v1.9, v1.6 (v1.6 EOL 31 October 2026), four LTS releases a year with one-year support; v1 migration changes (no PipelineResources, `ClusterTask` deprecated for the cluster resolver, bundles resolver, `timeouts`).
11. **StepAction (08/01)**: "beta in recent releases" corrected to stable, per Tekton's `stepactions.md`.
12. **Larger results (08/01)**: described as the beta `results-from: sidecar-logs` feature with `max-result-size`.
13. **OpenShift Pipelines answer (08/01)**: "cluster tasks" corrected to the cluster resolver (ClusterTasks deprecated).

DORA

14. **Rework rate and grouping (11/03)**: dora.dev defines five metrics. Throughput: change lead time, deployment frequency, **failed deployment recovery time**. Instability: change fail rate, **deployment rework rate** ("unplanned deployments that happen as a result of an incident in production"). The lesson grouped recovery time and rework rate under "Stability" and called rework rate "added in recent reports". Corrected the table, added the history (2023 renamed MTTR to failed deployment recovery time; 2024 added rework rate and moved recovery time to throughput), and the rework vs change-fail-rate distinction; updated the interview answer and description.

Run-cell prose mismatches (coordinator's added step: every changed lesson and all other 30 lessons run with node from `scratchpad/runcells.py`, output compared with the surrounding text)

15. **06/04 CV sensitivity cell**: the prose said "the same data passes at LOW and fails at HIGH", but the cell printed FAIL for all three sensitivities (4/6 anomalous even at LOW). Changed the canary data so LOW passes (1/6) and MEDIUM/HIGH fail, and the sentence now states that. No other mismatch found in the 42 lessons' run cells.

## Expected outputs checked by hand

Worked out from how the real system behaves, not from the author's solution: `max-concurrency` (05/02), `overlay-merge` (06/01, incl. trigger inputYaml precedence confirmed in Harness docs), `canary-phases` (07/02), `scoped-refs` (05/01), `git-exp-branch` (07/03), `promotion-plan` (07/01), `tekton-results` (08/01), `tekton-failure` (08/02, Tekton "None" status for not-started tasks), `semver` next version and changelog (02/02), rollout steps (04/01, maxSurge/maxUnavailable), sync waves (09/02), `dora` (11/03), and the new `k8s-canary-plan`, `delegate-hpa` (Kubernetes HPA formula with 10% tolerance), `barrier-outcome`, `opa-policy-set`, `jexl-to-cel`, `ff-evaluate`. All matched after the fixes above; none needed a solution change.

## Lessons added

- 07/04 Harness CD on Kubernetes and OpenShift in depth
- 07/05 Harness orchestration and governance
- 07/06 Harness v1 pipeline YAML, Feature Flags SDK, IDP and Gitspaces

## Checklist additions

See "Auditor additions" in `audit/topics/cicd.md`: C31-C36, S16-S24, H11-H18.

## Open points (not counted against the score)

- The v0 schema does not show the exact YAML key for the Verify step's "Fail on no analysis" option, and no public doc example shows it, so the lesson tells learners to read it from Pipeline Studio rather than inventing a key.
- Harness docs disagree on Delegate 3.x (CD 3.0 overview: supported for v1 on Harness Cloud; platform delegate docs: closed beta). Lesson 07/06 states both.
- The ServiceNow Create step output path `.ticket.ticketNumber` comes from the original lesson and could not be confirmed on the current create-step page (the approval page documents `output.ticketNumber` for the approval step).
