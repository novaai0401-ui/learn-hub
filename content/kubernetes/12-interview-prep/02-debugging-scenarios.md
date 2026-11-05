---
title: Scenario and debugging questions
description: Eight realistic incidents with the symptoms an interviewer gives you, the questions to ask back, the commands to run and the root cause, plus a scenario-matching exercise.
minutes: 18
objectives:
  - Work an incident aloud with a structured approach
  - Map symptoms to root causes across scheduling, networking, resources and deploys
  - Show senior judgement on mitigation vs fix vs prevention
---

## Explain it like I'm 10

This lesson gives eight realistic Kubernetes incidents the way an interviewer describes them, with the questions you should ask back, the commands to run and the real cause.

Think of a detective game. You get a clue, such as "users get errors during every deploy". A good detective does not jump to an answer; they ask questions, collect evidence and narrow it down.

Tiny example: "During each deploy, about 1 percent of requests fail." You ask: does the app handle SIGTERM? Is there a preStop delay? What is the grace period? Evidence: no preStop hook, and the app exits immediately on SIGTERM. Cause: the termination race, old Pods stop before routers notice. Fix: add a preStop sleep and graceful shutdown.

Words to know:
- **Scenario**: a described production problem.
- **Symptom**: what is observed.
- **Clarifying question**: a question you ask before guessing.
- **Evidence**: output from describe, logs, events and metrics.
- **Root cause**: the main reason the problem happens.
- **Mitigation / fix**: a quick action to reduce harm / the lasting solution.

## How to answer a scenario

1. **Clarify scope:** one Pod, one service, one node, one zone, or everything? Since when, and what changed?
2. **Mitigate first:** roll back, scale out, shift traffic. Then investigate.
3. **Narrate the commands** and what each output tells you.
4. **Root cause, fix, and prevention** (alert, policy, test, runbook).

## Scenarios

**1. "After the release, all Pods are in CrashLoopBackOff."**
Ask what changed: image, config or Secret. Run `kubectl rollout history`, then `kubectl rollout undo` to mitigate
(or a Git revert under GitOps). `describe` gives the exit code and `logs --previous` the stack trace. A typical cause
is a new required env var or Secret key missing in prod. Prevention: config schema validation at startup,
staging parity, and `rollout status` gating with automatic rollback (`--atomic`, Argo Rollouts).

**2. "p99 latency doubled, CPU usage is only 40%."**
Suspect **CFS throttling**: check `container_cpu_cfs_throttled_periods_total`. The limit is too close to bursty
multi-threaded demand (GC, a thread pool). Fix: raise or remove the CPU limit and keep accurate requests. Also check
for noisy neighbours, the GC log, and whether HPA is pinned at max.

**3. "Pods restart every few hours, exit 137, the heap looks fine."**
Check `lastState.reason: OOMKilled` and `working_set` against the limit. JVM non-heap (metaspace, threads, direct
buffers) or Node RSS outside the V8 heap. Fix with `MaxRAMPercentage`, `--max-old-space-size`, native memory tracking,
and a larger limit. If the reason is not OOMKilled, it is a liveness timeout during GC pauses.

**4. "502s for 5-10 seconds on every deploy."**
The termination race (module 11). Add a preStop sleep, graceful shutdown, a grace period larger than both, and
`maxUnavailable: 0`. For gRPC or keep-alive connections, also make sure clients reconnect.

**5. "New Pods stuck Pending after a node pool upgrade."**
`describe pod` shows FailedScheduling: an untolerated taint on the new nodes, missing labels that the nodeSelector or
affinity needs, or a PVC zonal conflict. Fix the labels or taints in the node pool template.

**6. "Service A cannot reach Service B since Tuesday."**
Check endpoints (the selector), then DNS from a debug Pod, then NetworkPolicy (did someone add default-deny? is DNS
egress allowed?), then `targetPort`. Use `kubectl run curl --rm -it ...` from A's namespace with A's labels to
reproduce under the same policies.

**7. "A node drain has been hanging for an hour."**
`kubectl get pdb -A`: a PDB with `ALLOWED DISRUPTIONS 0`, either `minAvailable` equal to replicas, or Pods already
unhealthy. Fix the PDB (`maxUnavailable: 1`, `unhealthyPodEvictionPolicy: AlwaysAllow`) or scale up first. Do not
force-delete StatefulSet Pods casually.

**8. "HPA does not scale up although traffic tripled."**
`kubectl describe hpa`: `<unknown>` metrics (metrics-server down, or no CPU requests), already at `maxReplicas`, or
the metric is not proportional to load (memory). New Pods may also be Pending, which makes it a cluster-autoscaler or
quota problem.

```js run
const symptoms = {
  "exit 137 OOMKilled": "memory limit / heap sizing",
  "exit 137 no OOMKilled": "liveness kill or ignored SIGTERM",
  "FailedScheduling Insufficient": "requests exceed allocatable: right-size or add nodes",
  "ALLOWED DISRUPTIONS 0": "PDB blocks drain",
  "Endpoints <none>": "selector or readiness",
  "502 only during deploys": "termination race: preStop + graceful shutdown",
  "latency up, CPU low": "CFS throttling",
};
for (const [s, c] of Object.entries(symptoms)) console.log(`${s.padEnd(32)} => ${c}`);
```

## Exercise: match scenarios to causes

Write `classify(signals)` that returns the most specific root cause for a set of observed signals, using these rules
in priority order:
1. `oomKilled` gives `"memory"`.
2. `exitCode === 137` without `oomKilled` gives `"liveness-or-sigterm"`.
3. `pending && insufficient` gives `"capacity-requests"`.
4. `pending && taint` gives `"taints"`.
5. `endpoints === 0` gives `"selector-or-readiness"`.
6. `errorsOnlyDuringDeploy` gives `"termination-race"`.
7. `throttledRatio > 0.25` gives `"cpu-throttling"`.
8. Otherwise `"unknown"`.

```js exercise id=scenario-classify
function classify(s) {
  // TODO
  return "unknown";
}
const incidents = [
  { exitCode: 137, oomKilled: true },
  { exitCode: 137 },
  { pending: true, insufficient: true },
  { pending: true, taint: true },
  { endpoints: 0 },
  { endpoints: 3, errorsOnlyDuringDeploy: true },
  { endpoints: 3, throttledRatio: 0.4 },
  { endpoints: 3, throttledRatio: 0.1 },
];
incidents.forEach(i => console.log(classify(i)));
```

```text expect id=scenario-classify
memory
liveness-or-sigterm
capacity-requests
taints
selector-or-readiness
termination-race
cpu-throttling
unknown
```

```js solution id=scenario-classify
function classify(s) {
  if (s.oomKilled) return "memory";
  if (s.exitCode === 137) return "liveness-or-sigterm";
  if (s.pending && s.insufficient) return "capacity-requests";
  if (s.pending && s.taint) return "taints";
  if (s.endpoints === 0) return "selector-or-readiness";
  if (s.errorsOnlyDuringDeploy) return "termination-race";
  if ((s.throttledRatio ?? 0) > 0.25) return "cpu-throttling";
  return "unknown";
}
const incidents = [
  { exitCode: 137, oomKilled: true },
  { exitCode: 137 },
  { pending: true, insufficient: true },
  { pending: true, taint: true },
  { endpoints: 0 },
  { endpoints: 3, errorsOnlyDuringDeploy: true },
  { endpoints: 3, throttledRatio: 0.4 },
  { endpoints: 3, throttledRatio: 0.1 },
];
incidents.forEach(i => console.log(classify(i)));
```

## Interview check

**Q: Production is down after a deploy. What are your first three actions?**
> Confirm the scope and that the deploy correlates. Mitigate by rolling back: a Git revert or `rollout undo` (or a traffic shift). Only then dig into `describe`, logs and events on the failed version. Communicate status throughout.

**Q: A single node keeps getting Pods evicted. How do you investigate?**
> `kubectl describe node` for conditions (MemoryPressure, DiskPressure) and allocatable. Check which Pods use more than their requests (BestEffort or Burstable). Look at disk use from logs, images or emptyDir. Fix requests, eviction thresholds, image GC or log rotation, or isolate the noisy workload.

**Q: DNS lookups intermittently time out cluster-wide. Ideas?**
> CoreDNS under-provisioned or throttled, conntrack races on UDP (a known Linux issue), or ndots:5 multiplying queries. Scale CoreDNS, add NodeLocal DNSCache, use FQDNs, and check the CoreDNS metrics.

**Q: Your rollout is 50% done and error rates rise. What do you do?**
> Pause or abort: `kubectl rollout undo`, or abort in Argo Rollouts or Harness. Old and new versions served together, so check for incompatibilities such as schema, API contract or cache format. Fix forward only after mitigation.

**Q: A Pod works with port-forward but not via the Ingress. Where is the problem?**
> Between the edge and the Service. Check the Ingress or HTTPRoute host and path match and `pathType`, the backend Service name and port, TLS secrets, controller logs, the NetworkPolicy from the ingress controller's namespace, and the timeouts and body size limits in the controller.
