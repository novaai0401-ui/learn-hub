# Topic checklist: CI/CD with Harness & Tekton (`cicd`)

Acceptance test for `content/cicd/`. Each item maps to the lesson that covers it.

## Sources consulted

- Harness Developer Hub, Kubernetes canary strategy and step reference: https://developer.harness.io/docs/continuous-delivery/deploy-srv-diff-platforms/kubernetes/cd-k8s-ref/canary-deployment-step and https://developer.harness.io/continuous-delivery/3.0/use-deployments/kubernetes/kubernetes-deployment-strategies/canary
- Harness input sets and overlays: https://developer.harness.io/docs/platform/pipelines/input-sets
- Tekton docs (Tasks, Pipelines, Triggers, Chains): https://tekton.dev/docs/
- Argo CD docs (sync waves, app of apps): https://argo-cd.readthedocs.io/en/stable/
- DORA metrics and rework rate: https://cd.foundation/blog/2025/10/16/dora-5-metrics/ and https://www.thoughtworks.com/radar/techniques/four-key-metrics and https://dora.dev/guides/dora-metrics-four-keys/
- SLSA spec v1.0: https://slsa.dev/spec/v1.0/
- Interview question lists: https://www.datacamp.com/blog/devops-interview-questions , https://offerzen.com/blog/devops-engineer-interview-questions , https://www.designgurus.io/answers/detail/deployment-strategies-for-zero-downtime-system-updates-and-cicd-pipelines

## Core topics

| Topic | Lesson |
|---|---|
| CI vs continuous delivery vs continuous deployment | 01/01 |
| Pipeline anatomy: stages, jobs, DAG, fan-out/fan-in | 01/02 |
| Trunk-based development vs GitFlow, short-lived branches | 02/01 |
| PR checks, required status checks, merge queues | 02/01 |
| Semver, conventional commits, changelog generation | 02/02 |
| Build once, deploy many; immutable artifacts; promotion by digest | 02/03 |
| Environments and config per environment (12-factor) | 02/03 |
| Testing pyramid and stage ordering (fail fast) | 03/01 |
| Contract testing (Pact), visual regression | 03/02 |
| Flaky tests, quarantine, test sharding | 03/03 |
| Rolling update maths (maxSurge/maxUnavailable) | 04/01 |
| Blue/green traffic switch and rollback | 04/02 |
| Canary with automated metric analysis | 04/03 |
| Feature flags, dark launches, rollback vs roll forward | 04/04 |
| Harness modules (CI, CD, FF, CCM, STO) | 05/01 |
| Harness services, environments, infrastructure definitions, connectors, delegates, secrets | 05/01 |
| Harness pipelines, stages, steps, step groups, execution strategies (looping: matrix/repeat/parallelism) | 05/02 |
| Harness expressions and runtime inputs | 05/03 |
| Harness templates, input sets, overlay input sets | 06/01 |
| Harness triggers and approvals (manual, Jira, ServiceNow) | 06/02 |
| Harness failure strategies | 06/03 |
| Harness Continuous Verification | 06/04 |
| Tekton Task/TaskRun/Pipeline/PipelineRun, params, results | 08/01 |
| Tekton workspaces, when expressions, finally | 08/02 |
| Tekton Triggers (EventListener, TriggerBinding, TriggerTemplate) and Chains | 08/03 |
| Argo CD Application, app of apps, sync waves, drift and self-heal | 09/01-03 |
| Nx/Turborepo affected builds and remote caching | 10/01-02 |
| SLSA, SBOM, signing (cosign), provenance | 11/01 |
| Dependency and secrets scanning, policy as code (OPA) | 11/02 |
| DORA metrics | 11/03 |

## Senior topics

| Topic | Lesson |
|---|---|
| Harness pipeline YAML for Next.js app (CI + CD) | 07/01 |
| Harness canary for Spring Boot on Kubernetes/OpenShift with CV | 07/02 |
| Harness GitOps and Git Experience (pipelines as code, remote entities) | 07/03 |
| Delegate placement and network topology | 05/01 |
| Database migrations in zero-downtime releases (expand/contract) | 04/04 |
| Canary statistics pitfalls (low traffic, baseline vs control) | 04/03, 06/04 |
| Comparing Harness, Tekton, Jenkins, GitHub Actions, GitLab CI | 08/04 |
| GitOps drift, pull vs push deploys | 09/03 |
| Remote cache poisoning and cache key design | 10/02 |
| Micro-frontend independent release, version skew, import maps | 10/03 |
| Tekton Chains provenance and SLSA build levels | 08/03, 11/01 |
| OPA policies in Harness (Policy as Code) | 11/02 |
| DORA metric gaming and change failure rate vs MTTR (failed deployment recovery time) | 11/03 |
| Designing a CI/CD platform for many teams | 12/03 |
| Pipeline debugging scenarios | 12/02 |

## Top 20 asked questions

1. Difference between continuous delivery and continuous deployment? (datacamp) - 01/01
2. Blue-green vs canary: when each? (datacamp, designgurus) - 04/02, 04/03
3. How do you troubleshoot a failing build? (offerzen) - 12/02
4. How do you secure a CI/CD pipeline? (offerzen) - 11/01, 11/02
5. Which metrics do you track for delivery? (offerzen, dora.dev) - 11/03
6. Trunk-based vs GitFlow? (datacamp) - 02/01
7. What does "build once, deploy many" mean? - 02/03
8. How do you roll back? Rollback vs roll forward? (designgurus) - 04/04
9. How do feature flags differ from deployments? - 04/04
10. What is a Harness delegate and where does it run? (developer.harness.io) - 05/01
11. Harness service vs environment vs infrastructure definition? - 05/01
12. What are input sets and overlays? (developer.harness.io) - 06/01
13. Failure strategies in Harness? - 06/03
14. What is Continuous Verification? - 06/04
15. Tekton Task vs Pipeline; how data passes between tasks? (tekton.dev) - 08/01, 08/02
16. What does Tekton Chains do? (tekton.dev) - 08/03
17. What is GitOps; push vs pull? (argo-cd docs) - 09/01
18. How do you speed up CI in a monorepo? - 10/01, 10/02
19. What is an SBOM / SLSA? (slsa.dev) - 11/01
20. Design a CI/CD pipeline for a micro-frontend platform - 12/03

## Hands-on tasks (JS simulations)

1. Pipeline DAG executor with conditions, failure strategies and retries - 01/02, 06/03
2. Canary analysis decision - 04/03
3. Blue/green traffic switch - 04/02
4. Semver bump from conventional commits - 02/02
5. Monorepo affected-projects calculator - 10/01
6. DORA metrics calculator - 11/03
7. Harness input set/overlay merge - 06/01
8. Tekton param/result resolution - 08/01
9. Argo CD sync-wave ordering - 09/02
10. OPA-style policy evaluation - 11/02

## Auditor additions

Added 2026-10-26 by the independent audit. Sources checked against the list above: Harness Developer Hub pages (Canary Deployment step, Create a Kubernetes Canary deployment, Cache Intelligence, Save and Restore Cache from S3/GCS, Docker layer caching, Aqua Trivy step reference, Verify step, PR pipelines basics, Overrides V2, Pipeline chaining, Barriers, Resource constraints, ServiceNow approvals and create steps, Harness Policy as Code overview, Native Helm and Helm CD quickstarts, Delegate requirements, metrics and upgrades, Delegate 3.x overview, Node.js FF SDK reference, IDP overview, CD 3.0 overview and step library, Harness 3.0 getting started), the Harness v0 JSON schema (github.com/harness/harness-schema `v0/pipeline.json`), the `harness-delegate-ng` Helm chart values, Tekton `releases.md`, `migrating-v1beta1-to-v1.md`, `stepactions.md` and `additional-configs.md`, dora.dev (DORA metrics guide and metrics history), plus the datacamp, offerzen and designgurus question lists already cited.

Core (new)

| # | Topic | Lesson |
|---|---|---|
| C31 | Kubernetes vs Native Helm deployment types; manifest types incl. OpenShift templates | 07/04 |
| C32 | Overrides V2: four override types, priority, scope order, merge vs replace | 07/04 |
| C33 | Pipeline chaining: Pipeline stage YAML, inputs/outputs, limits and permissions | 07/05 |
| C34 | Barriers, resource constraints and Queue steps | 07/05 |
| C35 | Harness CI caching: Cache Intelligence fields, Docker layer caching, Save/Restore cache steps | 07/01, 05/02 |
| C36 | Harness Feature Flags SDK basics (server SDK, targets, defaults, streaming, Relay Proxy) | 07/06 |

Senior (new)

| # | Topic | Lesson |
|---|---|---|
| S16 | Delegate sizing, HA, HPA, metrics, upgrader, Delegate 3.x status | 07/04 |
| S17 | ServiceNow change-management flow: create, approve with change window, close | 07/05 |
| S18 | OPA on pipelines: entities, events (On Save/On Run/On Step Start), severities, Policy step, unresolved expressions | 07/05 |
| S19 | Harness-managed canary internals: percentage rounding, track labels, canary HPA, traffic routing, Progressive type | 07/04, 07/02 |
| S20 | Harness v1 (New Experience / 3.0) pipeline schema vs v0, status and migration costs | 07/06 |
| S21 | Harness GitOps PR pipeline step types (incl. RevertPR) and the ApplicationSet requirement | 07/03 |
| S22 | STO scans on Kubernetes/OpenShift build infra (Docker-in-Docker, privileged) | 07/01 |
| S23 | Harness IDP and Gitspaces (awareness) | 07/06 |
| S24 | Tekton v1 API migration facts and release/LTS cadence | 08/01 |

Hands-on (new)

| # | Task | Lesson |
|---|---|---|
| H11 | Overrides V2 resolution (run cell) | 07/04 |
| H12 | Canary pod count with Harness rounding and deployment-type choice | 07/04 (exercise), 07/02 |
| H13 | Delegate HPA replica calculation | 07/04 |
| H14 | Barrier outcome | 07/05 |
| H15 | Harness policy set evaluation with events and severities | 07/05 |
| H16 | Resource-constraint queue (run cell) | 07/05 |
| H17 | JEXL to CEL expression conversion | 07/06 |
| H18 | Harness-style flag evaluation order with targets, rules and rollout | 07/06 |

The DORA core item now means the five metrics as defined on dora.dev (2024 grouping), and senior item "DORA metric gaming and change failure rate vs MTTR" includes rework rate vs change fail rate.
