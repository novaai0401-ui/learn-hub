---
title: Design questions - design a CI/CD pipeline for X
description: A framework for pipeline design interviews, worked designs for a micro-frontend platform, a Spring Boot service on OpenShift and a CI platform for 200 teams, and runner capacity maths.
minutes: 22
objectives:
  - Structure a pipeline design answer from requirements to trade-offs
  - Present complete designs for common prompts
  - Size CI runner capacity with back-of-envelope maths
---

## Explain it like I'm 10

This lesson teaches a framework for answering "design a pipeline" interview questions, then works three full examples: micro-frontends with a Next.js shell, a Java payments service on OpenShift with formal change approval, and a CI platform for 200 teams. It ends with maths for sizing build machines.

Think of planning a school sports day. First you ask questions: how many children, how many fields, any rules? Then you plan the events, who referees, what happens if it rains, and how many buses you need. A design interview follows the same steps out loud.

Tiny example: runner capacity. 200 teams make 1,000 pipeline runs a day, mostly in an 8-hour window, so about 125 runs per hour. Each run uses one runner for 12 minutes, so each runner handles 5 runs an hour. You need about 25 runners at average load, and more like 50 for peaks.

Words to know:
- **Design framework**: clarify, outline, detail, trade-offs, metrics.
- **Requirement**: something the system must do.
- **Trade-off**: a gain that costs something else.
- **Change management**: formal approval for production changes.
- **Runner capacity**: how many build machines are needed.
- **Peak load**: the busiest period, which you size for.

## A framework (say it out loud)

1. **Clarify**: what is deployed (web app, service, mobile, library), where (Kubernetes/OpenShift, CDN), how many teams/services, release cadence, compliance (SOX, PCI, change management), existing tools.
2. **Goals**: lead time target (e.g. merge to prod < 1 hour), safety (automatic rollback, CFR < 15%), cost, developer experience.
3. **Flow**: PR -> main -> artifact -> environments -> production; what runs where; what gates.
4. **Deployment strategy** and verification.
5. **Security and supply chain**: identities, secrets, scanning, signing, policies.
6. **Platform concerns**: templates, multi-tenancy, runners, caching, observability of the pipeline, DORA.
7. **Trade-offs and evolution**: what you would do first, what you defer.

## Design 1: "Design CI/CD for 15 micro-frontends and a Next.js shell"

```text
Monorepo (Nx) or polyrepo + shared template
PR:   affected lint/type/unit (remote cache) -> build affected MFEs -> deploy previews (PR env per MFE)
      -> shell e2e with manifest override -> contract + shared-dep compatibility checks -> visual tests of changed components
main: build once per affected MFE -> upload /<mfe>/<version>/ (immutable) -> sign + SBOM
      -> dev manifest update -> e2e -> qa manifest -> canary cohort in prod (5% via edge cookie)
      -> RUM error rate + Web Vitals + conversion by MFE version (CV-style analysis) -> prod manifest
Rollback: revert one manifest entry (seconds); shell rollback via its own Deployment
```

Key points to defend: runtime composition for independent deploys, manifests not cached, shared singletons checked, per-MFE ownership via CODEOWNERS, platform-owned Harness templates, Feature Flags for user-facing releases, DORA per MFE.

## Design 2: "Spring Boot payments service on OpenShift with change management"

```text
PR: build (Gradle/Maven cache) -> unit + Testcontainers integration -> Pact provider verification -> SAST/SCA -> image (Buildah)
main: image + SBOM + Chains/SCS provenance -> deploy dev (rolling) -> integration/e2e -> perf smoke
      -> ServiceNow change auto-created with evidence -> approval (CAB for major, auto for standard)
      -> prod: Flyway expand migration job -> Harness canary 1 pod -> CV (errors, p99, DB pool) -> 50% -> full
      -> failure strategy: Verification -> StageRollback; contract migration in a later release
Admission: only signed images from the trusted builder; OPA: prod stages must use the canary template
```

## Design 3: "A CI/CD platform for 200 teams"

- **Golden paths**: versioned pipeline templates per stack (Next.js, Spring Boot, library), stored in Git with semver; teams consume with input sets.
- **Guardrails, not gates**: OPA policies (approved templates for prod, signed images, no `latest`), RBAC by environment type, secrets in Vault via connectors.
- **Execution**: ephemeral Kubernetes build pods per team namespace with quotas, autoscaled; remote caches; delegates per network zone.
- **Self-service**: an Internal Developer Portal template (Backstage/Harness IDP) creates a repo, pipeline and environments.
- **Measure**: DORA per service, pipeline duration p50/p90, queue time, flaky rate, cost per pipeline run.
- **Evolve**: deprecate old template versions with dashboards showing adoption.

## Capacity maths for runners

If builds arrive at rate `lambda` per hour and each takes `S` minutes, the offered load is `lambda * S / 60` runner-busy-hours per hour = **average busy runners**. Peaks matter: size for the peak hour, and keep utilisation below ~70-80% or queueing delay grows sharply (queueing theory: waiting time rises steeply as utilisation approaches 100%).

```js run
function runnersNeeded({ peakBuildsPerHour, minutesPerBuild, targetUtilisation }) {
  const busy = peakBuildsPerHour * minutesPerBuild / 60;
  return { averageBusyRunners: +busy.toFixed(1), runners: Math.ceil(busy / targetUtilisation) };
}
console.log(runnersNeeded({ peakBuildsPerHour: 240, minutesPerBuild: 12, targetUtilisation: 0.7 }));
console.log(runnersNeeded({ peakBuildsPerHour: 240, minutesPerBuild: 6, targetUtilisation: 0.7 })); // halve build time via caching
```

## Exercise: pipeline cost and lead time budget

Implement `budget(stages)` where each stage has `{ name, minutes, parallelGroup? }`. Stages with the same `parallelGroup` run concurrently (group time = max), other stages run sequentially in order (a group counts once, at the position of its first member). Return `{ wallMinutes, computeMinutes, longest }` where compute is the sum of all minutes and `longest` is the name of the single slowest stage.

```js exercise id=pipeline-budget
function budget(stages) {
  // TODO
  return {};
}
const stages = [
  { name: "install", minutes: 2 },
  { name: "lint", minutes: 1, parallelGroup: "checks" },
  { name: "unit", minutes: 4, parallelGroup: "checks" },
  { name: "typecheck", minutes: 2, parallelGroup: "checks" },
  { name: "build-image", minutes: 5 },
  { name: "e2e-1", minutes: 7, parallelGroup: "e2e" },
  { name: "e2e-2", minutes: 6, parallelGroup: "e2e" },
  { name: "deploy-qa", minutes: 3 },
];
console.log(budget(stages));
```

```text expect id=pipeline-budget
{
  "wallMinutes": 21,
  "computeMinutes": 30,
  "longest": "e2e-1"
}
```

```js solution id=pipeline-budget
function budget(stages) {
  const groups = new Map();
  const order = [];
  for (const s of stages) {
    const key = s.parallelGroup ?? `__${s.name}`;
    if (!groups.has(key)) { groups.set(key, 0); order.push(key); }
    groups.set(key, Math.max(groups.get(key), s.minutes));
  }
  const wallMinutes = order.reduce((a, k) => a + groups.get(k), 0);
  const computeMinutes = stages.reduce((a, s) => a + s.minutes, 0);
  const longest = stages.reduce((a, s) => (s.minutes > a.minutes ? s : a)).name;
  return { wallMinutes, computeMinutes, longest };
}
const stages = [
  { name: "install", minutes: 2 },
  { name: "lint", minutes: 1, parallelGroup: "checks" },
  { name: "unit", minutes: 4, parallelGroup: "checks" },
  { name: "typecheck", minutes: 2, parallelGroup: "checks" },
  { name: "build-image", minutes: 5 },
  { name: "e2e-1", minutes: 7, parallelGroup: "e2e" },
  { name: "e2e-2", minutes: 6, parallelGroup: "e2e" },
  { name: "deploy-qa", minutes: 3 },
];
console.log(budget(stages));
```

Wall time 21 = 2 + 4 + 5 + 7 + 3; parallelism costs compute (30 minutes) to save wall time. Rebalancing the e2e shards (6.5 each) would save half a minute; caching install and the image build would save more.

## Interview check

**Q: Design a CI/CD pipeline for a Next.js app on OpenShift. Give the 60-second version.**
> Trunk-based with PR checks (lint, types, unit, build, preview deploy and smoke e2e, scans); on main build one image with SBOM and provenance; deploy by digest to QA with rolling update and e2e; approval or automated evidence; prod canary with verification on SSR errors, latency and RUM; automatic rollback; per-environment config at runtime; templates and OPA for governance; DORA to measure.

**Q: How do you get merge-to-production under one hour?**
> Fast PR checks with caching and sharding, no rebuilds after merge, automated verification instead of manual approval for standard changes, progressive delivery with automatic rollback, and small changes.

**Q: How do you support 200 teams without becoming a bottleneck?**
> Golden-path templates with versioning, self-service creation through a developer portal, policy guardrails instead of manual reviews, ephemeral autoscaled runners, and metrics showing adoption and pipeline health.

**Q: Where would you use Harness, Tekton and Argo CD together?**
> Tekton (OpenShift Pipelines) for in-cluster CI with Chains provenance, Argo CD for GitOps of platform and app config, and Harness for orchestrating promotions with approvals, CV and governance - or Harness GitOps to manage the Argo CD side.

**Q: How many runners for 240 builds in the peak hour at 12 minutes each?**
> Average busy runners = 240 x 12 / 60 = 48; at 70% target utilisation, about 69 runners. Halving build time with caching halves that.
