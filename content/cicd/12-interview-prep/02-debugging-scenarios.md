---
title: Scenario and debugging questions
description: Realistic pipeline and deployment incidents with the reasoning interviewers expect, plus bisecting deployments to find the bad change.
minutes: 20
objectives:
  - Work through pipeline and deployment incidents systematically
  - Localise a regression across deployments with binary search
  - Present a diagnosis with evidence, mitigation and prevention
---

## Explain it like I'm 10

This lesson walks through realistic pipeline and deployment problems the way an interviewer would ask them, with a method for reasoning out loud. It ends with a technique for finding which deploy introduced a problem.

Think of being a doctor. A patient says "I feel ill since Tuesday". You ask what changed, look at test results, and narrow the cause step by step, rather than guessing a medicine straight away.

Tiny example: "Our pipeline got twice as slow last week." Method: clarify, gather evidence, form a hypothesis, test it, fix, prevent. Evidence shows the cache hit rate fell from 90 to 5 percent after a change to the cache key that included a timestamp. Fix the key. Separately, if errors started sometime across 16 deploys, test the middle one, then the middle of the remaining half, finding the bad one in about 4 checks.

Words to know:
- **Scenario**: a described real-world problem.
- **Hypothesis**: a guess about the cause that you then test.
- **Evidence**: logs, metrics and history that confirm or rule out a cause.
- **Cache hit rate**: how often a cache is reused.
- **Bisecting deployments**: halving the range of deploys to find the bad one.
- **Prevention**: changes so it does not happen again.

## A method that interviewers like

1. **Stabilise first**: is production hurting? Roll back or flip the flag, then debug.
2. **Scope**: what changed (deploys, config, infra, dependencies, traffic)? When did it start? Which services, regions, versions?
3. **Hypothesise and test** with evidence: logs, metrics by version label, diff of manifests, pipeline logs.
4. **Fix and prevent**: a guard in the pipeline so it cannot recur (test, policy, alert, verification metric).

## Scenarios

**1. "It works on my machine" - CI fails `npm ci` with `ERESOLVE` or lockfile mismatch.**
> The lockfile is out of date with package.json, or a different npm major is used in CI (lockfile v3 vs v2 behaviour). Pin Node/npm in CI (`engines`, `.nvmrc`, image tag), commit the regenerated lockfile, and run `npm ci` locally. `npm ci` deliberately fails instead of rewriting the lockfile.

**2. Harness deploy step times out at `K8sRollingDeploy` with "Wait for steady state".**
> Pods never become Ready: check `kubectl describe pod` and events. Common causes: readiness probe path wrong (Spring `/actuator/health/readiness` not enabled), image pull errors (registry secret missing in the namespace), OpenShift SCC rejecting a root UID, resource quota exceeded, or the JVM slower to start than probe thresholds (add a startup probe). The failure strategy should roll back.

**3. Canary passed CV but errors spiked at 100%.**
> Load-dependent failure: connection pool exhaustion, DB lock contention, downstream rate limits. The canary saw 1/7 of traffic. Add saturation metrics (pool usage, DB latency) to CV, add an intermediate 50% phase, and load test in staging.

**4. Production serves the staging API URL from the Next.js front end.**
> A `NEXT_PUBLIC_` variable inlined at build time, the artifact built once and promoted, or a remote cache hit from a build with another value. Move per-env config to runtime and declare build-time env vars as cache inputs.

**5. After a release, some users get `ChunkLoadError`.**
> Version skew: browsers with the old HTML request chunks that the new pods do not serve. Keep previous builds' static assets on the CDN, add a reload-on-chunk-error handler, and use Next.js `deploymentId`/skew protection where supported.

**6. Argo CD app flips between Synced and OutOfSync every few minutes.**
> Two controllers own the same field (HPA vs `replicas`, a mutating webhook adding sidecars or annotations, an operator writing defaults). Remove the field from Git or add ignoreDifferences with RespectIgnoreDifferences; consider server-side diff.

**7. Tekton PipelineRun stuck with pods Pending.**
> Workspace PVC with ReadWriteOnce bound on another node, affinity assistant placement, no storage class / quota, or node selectors. Check `kubectl describe pod` and the PVC events; use a volumeClaimTemplate per run and ensure capacity.

**8. Pipeline got 3x slower over six months.**
> Measure the critical path per stage over time. Usual culprits: caches no longer hitting (key includes something volatile), test suite growth without sharding, Docker build without layer caching, serialised stages, approval waits. Fix the top item on the critical path, not the easiest one.

**9. A secret appeared in pipeline logs.**
> Rotate it immediately. It leaked because the value was transformed (base64, substring) so masking did not match, or printed by a tool in debug mode. Remove the echo, use files or env injection, and scan logs.

**10. Two services deployed together; one failed; the other is now incompatible.**
> Coupled releases: the change was not backward compatible. Use expand/contract and contract tests so services deploy in any order, or a Rollback Pipeline failure strategy if they must move together.

## Simulation: find the bad deploy

```js run
// Error rate observed after each deploy (one deploy per hour). Regression introduced at some point.
const deploys = ["d101", "d102", "d103", "d104", "d105", "d106", "d107", "d108"];
const errorRate = { d101: 0.2, d102: 0.3, d103: 0.2, d104: 0.25, d105: 2.9, d106: 3.1, d107: 3.0, d108: 3.2 };
const bad = d => errorRate[d] > 1;
let lo = 0, hi = deploys.length - 1, checks = 0; // invariant: deploys[lo] good, deploys[hi] bad
while (hi - lo > 1) { const mid = (lo + hi) >> 1; checks++; if (bad(deploys[mid])) hi = mid; else lo = mid; }
console.log(`first bad deploy: ${deploys[hi]} after ${checks} checks`);
```

## Exercise: first bad commit with git-bisect semantics

Implement `bisect(commits, isBad)` where `commits[0]` is known good and the last is known bad. Return `{ firstBad, tested }` where `tested` lists the commits you evaluated in order, choosing `mid = (lo + hi) >> 1` each time.

```js exercise id=bisect
function bisect(commits, isBad) {
  // TODO
  return { firstBad: null, tested: [] };
}
const commits = ["a1", "b2", "c3", "d4", "e5", "f6", "g7", "h8", "i9", "j10", "k11"];
const badFrom = "g7";
console.log(bisect(commits, c => commits.indexOf(c) >= commits.indexOf(badFrom)));
```

```text expect id=bisect
{
  "firstBad": "g7",
  "tested": [
    "f6",
    "h8",
    "g7"
  ]
}
```

```js solution id=bisect
function bisect(commits, isBad) {
  let lo = 0, hi = commits.length - 1;
  const tested = [];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    tested.push(commits[mid]);
    if (isBad(commits[mid])) hi = mid; else lo = mid;
  }
  return { firstBad: commits[hi], tested };
}
const commits = ["a1", "b2", "c3", "d4", "e5", "f6", "g7", "h8", "i9", "j10", "k11"];
const badFrom = "g7";
console.log(bisect(commits, c => commits.indexOf(c) >= commits.indexOf(badFrom)));
```

Small deploys make this trivial: if each deploy has one change, the first bad deploy **is** the culprit.

## Interview check

**Q: Production error rate doubled 20 minutes ago. First three actions?**
> Check what changed (deploy markers, config, flags, infra), roll back or disable the suspect change if correlated, and confirm recovery on the same metric; then investigate with logs and metrics split by version.

**Q: How do you make deployment-caused incidents faster to diagnose?**
> Deploy markers in dashboards, version labels on metrics and logs, small changes per deploy, automatic linking of incidents to deployments, and CV that compares versions.

**Q: The pipeline is green but the app is broken in prod. What does that tell you?**
> The tests and verification do not cover the failure mode; add the missing check (smoke test, metric in CV, contract) to the pipeline as part of the fix.

**Q: How do you debug an intermittent CI failure?**
> Collect history by commit to confirm flakiness, reproduce with the same image and resources, look for timing, shared state and external calls, and quarantine with an owner while fixing.

**Q: How do you avoid coupled releases between front end and API?**
> Backward-compatible APIs (additive changes, expand/contract), consumer-driven contract tests with can-i-deploy, and feature flags so the front end can ship before the API feature is enabled.
