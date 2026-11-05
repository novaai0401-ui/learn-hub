---
title: Rapid-fire CI/CD, Harness and Tekton questions
description: Forty short questions with crisp answers across the whole track, plus a pipeline anti-pattern linter to practise reviewing configs.
minutes: 20
objectives:
  - Answer common CI/CD, Harness, Tekton and GitOps questions in one or two sentences
  - Spot pipeline anti-patterns quickly in a review
---

## Explain it like I'm 10

This lesson is a quick review of the whole CI/CD track: forty short questions with crisp answers, and a small linter that spots common mistakes in pipeline configs.

Think of flash cards before an exam. Each card has one question and a short exact answer. Going through them fast shows what you know well and what needs another look. The linter is like a teacher with a red pen marking common errors.

Tiny example: "Delivery versus deployment?" Delivery keeps every change releasable, released by a person; deployment releases automatically. "Why digests, not tags?" Digests cannot move. The linter flags a pipeline that uses image tag "latest" and deploys to prod without an approval.

Words to know (quick reminders):
- **CI / CD**: frequent integration / always releasable, or auto-released.
- **DAG**: the dependency graph of jobs.
- **Build once, promote**: the same artifact through every environment.
- **Canary / blue-green / rolling**: small slice first / switch environments / gradual replace.
- **Harness delegate**: the agent that runs tasks in your network.
- **Tekton Task**: steps as containers in one pod.
- **GitOps**: Git as source of truth, reconciled.
- **Anti-pattern**: a common but harmful practice.

## How to use this lesson

Cover the answer, say yours out loud in under 30 seconds, then compare. A strict interviewer interrupts long answers; lead with the distinction, then one example.

## Fundamentals

| Question | Answer |
|---|---|
| CI in one sentence? | Everyone integrates small changes into mainline at least daily, each verified by an automated build and tests, and a red mainline is fixed immediately. |
| Delivery vs deployment? | Delivery keeps every green commit releasable with a decision before prod; deployment ships every green commit automatically. |
| Build once, deploy many? | One immutable artifact (by digest) promoted through all environments; only config differs. |
| Why trunk-based? | Small batches integrate continuously, avoiding merge hell; incomplete work hides behind flags. |
| Merge queue? | Tests each PR on top of main plus PRs ahead of it so semantic conflicts never land. |
| semver major/minor/patch? | Breaking / backward-compatible feature / backward-compatible fix; pre-releases sort before the release. |
| Conventional commit for a breaking fix? | `fix(api)!: ...` or a `BREAKING CHANGE:` footer -> major bump. |
| Tag vs digest? | Tag is a mutable pointer; digest is the content hash - deploy and sign digests. |
| `NEXT_PUBLIC_` vars and build once? | Inlined at build time, so per-env values break build-once; read config at runtime instead. |
| Testing pyramid anti-pattern? | Ice-cream cone: mostly slow, flaky e2e and manual tests. |
| Contract testing? | Consumer-driven contracts (Pact) verified in provider CI; `can-i-deploy` gates releases. |
| Flaky test? | Passes and fails on the same commit; quarantine with owner and expiry, fix root cause. |

## Deployment strategies

| Question | Answer |
|---|---|
| maxSurge 25% / maxUnavailable 25% on 10 replicas? | At most 13 pods (surge rounds up), at least 8 available (unavailable rounds down). |
| Does Kubernetes auto-rollback? | No; it reports ProgressDeadlineExceeded. The pipeline or Argo Rollouts rolls back. |
| Blue/green cost and benefit? | Instant switch and rollback, at 2x capacity and with shared-database constraints. |
| Canary baseline? | Fresh pods of the old version sized like the canary, compared against it to avoid age/traffic bias. |
| Deploy vs release? | Deploy installs code; release exposes it, often through feature flags. |
| Expand/contract? | Add new schema, dual write, backfill, switch reads, then remove old - every step backward compatible. |
| Rollback or roll forward? | Roll back first when users hurt unless the change is irreversible; flags give a third option. |

## Harness

| Question | Answer |
|---|---|
| Delegate? | In-network worker, outbound HTTPS to Harness, executes tasks; routed via selectors. |
| Service / environment / infra definition? | What / logical where (Production or PreProduction) / concrete cluster + namespace. |
| Connector scope prefix? | `account.` / `org.` / none = project; no automatic fallback. |
| Harness K8s canary? | `<name>-canary` Deployment with count/percentage pods, verify, canary delete, rolling deploy. |
| Blue/green steps? | `K8sBlueGreenDeploy` then `K8sBGSwapServices`. |
| Looping strategies? | matrix, repeat, parallelism; `<+strategy.iteration>`. |
| Pass a CI value to CD? | Output variable + fully qualified `<+pipeline.stages...output.outputVariables.X>`. |
| Overlay input set precedence? | Ordered list; last set defining a field wins. Trigger inputYaml beats input sets. |
| Failure strategy precedence? | Step, then step group, then stage; specific error type beats All Errors. |
| CV analysis types? | Canary (vs stable), Rolling/Blue Green (vs pre-deploy), Load Test (vs previous run), Auto. |
| Fail on no analysis? | Verify step option that fails the step when no data arrives; turn it on in prod. |
| Git Experience? | Remote pipelines/templates/input sets in Git, loaded per branch, edits become commits. |
| Harness GitOps? | Managed Argo CD via GitOps Agent, with PR pipelines (update release repo, merge PR, sync). |
| Policy as Code? | OPA Rego policy sets evaluated on save/run with warn/error. |
| Canary percentage rounding? | Rounded up: 50% of 3 replicas = 2 canary pods. |
| Kubernetes vs Native Helm type? | `helm template` + `kubectl apply` with Harness versioning and rollback vs real `helm upgrade` with hooks and `helm rollback`. |
| Overrides V2 priority? | Service & Infra > Infra > Service > Global Environment; then project > org > account. |
| Pipeline chaining limits? | `type: Pipeline` stage; no nested chaining; pre-flight skips the child; execute rights on both. |
| Barrier vs resource constraint vs Queue? | Sync parallel stages in one pipeline / automatic one-deploy-per-service+infra / custom-key mutex across pipelines. |
| ServiceNow flow? | `ServiceNowCreate` -> `ServiceNowApproval` (criteria + change window) -> deploy -> `ServiceNowUpdate`. |
| GitOps PR pipeline step types? | `GitOpsUpdateReleaseRepo`, `MergePR`, `GitOpsFetchLinkedApps`, `GitOpsSync`, `RevertPR`. |
| Harness v1 YAML? | New Experience schema: flat stages/steps, `uses:` step templates, CEL `${{ }}`, typed inputs; runs beside v0. |

## Tekton and GitOps

| Question | Answer |
|---|---|
| TaskRun = ? | One pod; steps are sequential containers via the injected entrypoint. |
| Results limit? | Small: termination message (4096 bytes per container); use workspaces for files. |
| when-skipped task's dependents? | runAfter dependents still run; result consumers are skipped. |
| finally? | Runs after all tasks finish or one fails; sees `$(tasks.status)`. |
| Triggers chain? | EventListener -> interceptors -> TriggerBinding -> TriggerTemplate -> PipelineRun. |
| Chains? | Controller that signs provenance and images for completed runs. |
| Argo CD prune / selfHeal? | Delete resources removed from Git / revert live drift. |
| Sync order? | Phase, wave, kind, name; wait for healthy between waves. |
| HPA vs Argo replicas fight? | Drop replicas from Git or ignoreDifferences `/spec/replicas` with RespectIgnoreDifferences. |
| GitOps rollback? | `git revert` the promotion commit. |

## Exercise: pipeline anti-pattern linter

`lint(p)` returns findings in this order: `uses mutable tag <tag>` for any deploy whose image ends in `:latest`; `rebuilds image in <stage>` for any stage after the first with `build: true`; `prod deploy without approval` if a stage with `env: "prod"` has no earlier `type: "Approval"` stage; `secret echoed in <stage>` if a stage's script contains `echo $` followed by a name ending in `TOKEN` or `PASSWORD`. Return `["clean"]` if none.

```js exercise id=antipattern-lint
function lint(p) {
  // TODO
  return ["clean"];
}
const bad = { stages: [
  { name: "ci", build: true, script: "npm ci && npm test" },
  { name: "qa", env: "qa", build: true, image: "shop-web:latest", script: "echo $NPM_TOKEN > .npmrc" },
  { name: "prod", env: "prod", image: "shop-web:latest" },
] };
const good = { stages: [
  { name: "ci", build: true },
  { name: "qa", env: "qa", image: "shop-web@sha256:9f2c" },
  { name: "approve", type: "Approval" },
  { name: "prod", env: "prod", image: "shop-web@sha256:9f2c" },
] };
console.log(lint(bad));
console.log(lint(good));
```

```text expect id=antipattern-lint
[
  "uses mutable tag shop-web:latest",
  "uses mutable tag shop-web:latest",
  "rebuilds image in qa",
  "prod deploy without approval",
  "secret echoed in qa"
]
[
  "clean"
]
```

```js solution id=antipattern-lint
function lint(p) {
  const f = [];
  p.stages.forEach(s => { if (s.image && s.image.endsWith(":latest")) f.push(`uses mutable tag ${s.image}`); });
  p.stages.slice(1).forEach(s => { if (s.build) f.push(`rebuilds image in ${s.name}`); });
  p.stages.forEach((s, i) => { if (s.env === "prod" && !p.stages.slice(0, i).some(x => x.type === "Approval")) f.push("prod deploy without approval"); });
  p.stages.forEach(s => { if (/echo \$\w*(TOKEN|PASSWORD)\b/.test(s.script || "")) f.push(`secret echoed in ${s.name}`); });
  return f.length ? f : ["clean"];
}
const bad = { stages: [
  { name: "ci", build: true, script: "npm ci && npm test" },
  { name: "qa", env: "qa", build: true, image: "shop-web:latest", script: "echo $NPM_TOKEN > .npmrc" },
  { name: "prod", env: "prod", image: "shop-web:latest" },
] };
const good = { stages: [
  { name: "ci", build: true },
  { name: "qa", env: "qa", image: "shop-web@sha256:9f2c" },
  { name: "approve", type: "Approval" },
  { name: "prod", env: "prod", image: "shop-web@sha256:9f2c" },
] };
console.log(lint(bad));
console.log(lint(good));
```

## Self-check runner

```js run
const deck = [
  ["Which Harness step swaps services in blue/green?", "K8sBGSwapServices"],
  ["Tekton object that maps webhook payload to params?", "TriggerBinding"],
  ["Argo CD annotation that orders resources?", "argocd.argoproj.io/sync-wave"],
  ["DORA metric renamed from MTTR in 2023?", "failed deployment recovery time"],
  ["SLSA level requiring non-forgeable provenance?", "Build L3"],
];
// Deterministic shuffle (seeded LCG) so the order is stable between runs.
let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
deck.map(c => [rnd(), c]).sort((a, b) => a[0] - b[0]).forEach(([, [q, a]], i) => console.log(`${i + 1}. ${q}\n   -> ${a}`));
```

## Interview check

**Q: In one sentence, why do small batches make releases safer?**
> Fewer changes per deploy means fewer ways to fail, a smaller blast radius and an obvious suspect when something breaks.

**Q: What are the three questions you ask about any deployment strategy?**
> How much traffic sees the new version before we know it is good, how fast can we get back, and can both versions run at the same time against the same data.

**Q: Harness vs Argo CD for progressive delivery?**
> Harness has canary, blue/green and CV as pipeline steps with rollback; Argo CD needs Argo Rollouts for that and gives pull-based reconciliation and drift detection.

**Q: Tekton results vs workspaces in one line?**
> Results are small strings with implicit ordering; workspaces are shared volumes for files.

**Q: What proves an image came from your pipeline?**
> A signature and SLSA provenance attached to its digest, made by the build platform (not a user step), verified at admission against an expected builder, repo and ref.
