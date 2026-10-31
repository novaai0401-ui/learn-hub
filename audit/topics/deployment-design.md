# Deployment design principles track: topic checklist (acceptance test)

Sources consulted:
- DORA metrics and history (https://dora.dev/insights/quickcheck-updates/, https://cd.foundation/blog/2025/10/16/dora-5-metrics/, https://redmonk.com/rstephens/2025/12/18/dora2025/)
- SLSA specification v1.1, security levels (https://slsa.dev/spec/v1.1/levels)
- Splunk burn-rate alerts, restating the SRE Workbook table (https://help.splunk.com/en/splunk-observability-cloud/create-alerts-detectors-and-service-level-objectives/create-service-level-objectives-slos/burn-rate-alerts); burn-rate windows otherwise from the Google SRE Workbook, not re-opened
- AWS Well-Architected pillars summary (https://www.corestack.io/blog/aws-6-pillars)
- Interview lists: cs-fundamentals deployment strategies (https://cs-fundamentals.pages.dev/sections/senior/deployment-strategies/), Design Gurus (https://www.designgurus.io/answers/detail/deployment-strategies-for-zero-downtime-system-updates-and-cicd-pipelines), startup.jobs senior DevOps (https://startup.jobs/interview-questions/senior-devops-specialist)
- Written from established knowledge, not re-checked online in this pass: AWS DR strategies, Terraform BSL/OpenTofu and `use_lockfile`, cosign/Sigstore, OpenGitOps principles, Kubernetes preStop sleep action

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/deployment-design/<module>/<lesson>`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Deploy vs release, blast radius | 01/01 | Covered |
| 2 | Immutable infrastructure, build once deploy many | 01/02 | Covered |
| 3 | Config separate from code | 01/03 | Covered |
| 4 | Automation, reversibility, small batches, progressive delivery | 01/04 | Covered |
| 5 | Strategy comparison, recreate | 02/01 | Covered |
| 6 | Rolling update availability | 02/02 | Covered |
| 7 | Blue-green | 02/03 | Covered |
| 8 | Canary analysis | 03/01 | Covered |
| 9 | A/B and shadow | 03/02 | Covered |
| 10 | Feature flags and rings | 03/03 | Covered |
| 11 | Zero-downtime compatibility, expand/contract | 04/01, 04/02 | Covered |
| 12 | Rollback vs roll forward | 04/04 | Covered |
| 13 | GitOps | 05/01 | Covered |
| 14 | Environments and promotion | 05/02 | Covered |
| 15 | Terraform | 06/01, 06/02 | Covered |
| 16 | Secrets | 07/01 | Covered |
| 17 | Health checks, graceful shutdown, autoscaling | 08/01-08/03 | Covered |
| 18 | RPO, RTO, DR | 09/02 | Covered |
| 19 | SLI, SLO, error budgets | 10/01, 10/02 | Covered |
| 20 | DORA metrics | 11/04 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Canary statistics, peeking, baselines | 03/01 | Covered |
| 2 | Online DDL, locks, backfills, gh-ost | 04/03 | Covered |
| 3 | SBOM, VEX, triage | 07/02 | Covered |
| 4 | Signing, provenance, SLSA, admission | 07/03 | Covered |
| 5 | IaC state, drift, blast radius | 06/02 | Covered |
| 6 | Availability maths | 09/01 | Covered |
| 7 | Active-active, data patterns, cells | 09/03 | Covered |
| 8 | Burn-rate alerts, budget policy | 10/02 | Covered |
| 9 | Toil and on-call | 10/03 | Covered |
| 10 | Incident response, postmortems | 10/04, 10/05 | Covered |
| 11 | Cost, FinOps | 11/01 | Covered |
| 12 | Compliance, separation of duties | 11/02 | Covered |
| 13 | Well-Architected frameworks | 11/03 | Covered |

## Top 20 interview questions
All 20 are answered in 12/01, each with a follow-up, pointing back to its module.

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | Canary analysis | 03/01 |
| 2 | Rolling update availability | 02/02 |
| 3 | Error budget burn | 10/02 |
| 4 | Blue-green switch | 02/03 |
| 5 | Expand/contract state machine | 04/02 |
| 6 | DORA calculation | 11/04 |
| 7 | Terraform plan, state lock | 06/01, 06/02 |
| 8 | Reconcile plan, promotion gate | 05/01, 05/02 |
| 9 | Admission policy, secret rotation | 07/03, 07/01 |
| 10 | DR tier choice, region sizing | 09/02, 09/03 |

## Auditor additions
Sources added by the auditor: Google SRE Workbook, Alerting on SLOs (https://sre.google/workbook/alerting-on-slos/); AWS DR whitepaper (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html); Terraform S3 backend docs and 1.11 changelog; Terraform LICENSE; HashiCorp BSL announcement; Kubernetes lifecycle hooks docs and KEP-3960; OpenGitOps (https://opengitops.dev/); DORA metrics guide (https://dora.dev/guides/dora-metrics/); SLSA v1.2; Sigstore docs and cosign release notes; Azure and Google Cloud framework docs; interview lists from Gravitee, techinterview.org, Design Gurus and cs-fundamentals.

| # | Added senior topic | Lesson |
|---|---|---|
| 14 | Probe timing, startup allowance, readiness gates | 08/01 |
| 15 | preStop sleep semantics, 2 s extension, hook failure, serving/terminating | 08/02 |
| 16 | HPA stabilisation, rollout rounding, PDB not applying to rollouts | 08/03 |
| 17 | MTBF/MTTR, common-cause fraction | 09/01 |
| 18 | Hot standby, data plane vs control plane, static stability, manual failover | 09/02 |
| 19 | Write global/local/partitioned, fencing, load shedding | 09/03 |
| 20 | Request vs time SLIs, rolling vs calendar | 10/01 |
| 21 | Threshold derivation, detection time, Prometheus rule, low-traffic options | 10/02 |
| 22 | On-call 25% cap and rota size | 10/03 |
| 23 | Three Cs, generic mitigations, handover | 10/04 |
| 24 | Limits of aggregate MTTR | 10/05 |
| 25 | SOC 2 Type I/II, PCI 4.0.1, evidence | 11/02 |
| 26 | DORA throughput/instability grouping | 11/04 |
| 27 | Stateful rollouts, StatefulSet partition | 12/01 |
| 28 | Late NOT NULL in PostgreSQL | 04/03 |
| 29 | Cosign identity pinning, attestations, v3 bundle, SLSA tracks | 07/03 |
| 30 | BUSL terms, OpenTofu divergence, use_lockfile detail | 06/01, 06/02 |

| # | Added hands-on task | Lesson |
|---|---|---|
| 11 | Dependency blast radius | 08/01 `removed` |
| 12 | Termination timeline | 08/02 `term` |
| 13 | Stabilisation and connection budget | 08/03 `stab`, `conn` |
| 14 | MTTR trade-off | 09/01 `mttr` |
| 15 | DR classification | 09/02 `drclass` |
| 16 | Fencing and shedding | 09/03 `fence`, `shed` |
| 17 | SLI type, thresholds, detection | 10/01 `windows`, 10/02 `thresh`, `detect` |
| 18 | Pager load, roles, action items | 10/03 `oncall`, 10/04 `roles`, 10/05 `item` |
| 19 | Tier cost, evidence, DORA trend | 11/01 `tiers`, 11/02 `evid`, 11/04 `trend` |
| 20 | StatefulSet partition | 12/01 `sts` |
