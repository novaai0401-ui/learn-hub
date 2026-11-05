---
title: Rapid-fire Q&A
description: Thirty short senior-level questions across the whole track, with one-line model answers, and a self-quiz drill.
minutes: 15
objectives:
  - Answer core Kubernetes questions in one or two crisp sentences
  - Spot the traps interviewers set (RWO, CrashLoopBackOff, PDBs, Secrets)
  - Self-test with a deterministic quiz runner
---

## Explain it like I'm 10

This lesson is a fast review of the whole Kubernetes track: thirty short senior-level questions, each with a one-line answer, and a self-quiz drill.

Think of flash cards before a test. Each card asks one thing, and you should answer in one sentence without looking. The ones where you hesitate show you which lessons to revisit.

Tiny example: "What does a readiness probe failure do?" It removes the Pod from Service endpoints, without restarting it. "What QoS class is evicted first?" BestEffort. "Why might a Pod stay Pending?" No node passes the filters, for example not enough CPU or an untolerated taint.

Words to know (quick reminders):
- **Control plane**: API server, etcd, scheduler, controllers.
- **Reconcile loop**: compare desired and actual state, then fix.
- **Probes**: startup, liveness and readiness checks.
- **Requests / limits**: reserved / maximum resources.
- **Service / EndpointSlice**: stable address / list of ready Pods.
- **HPA**: scales replicas from usage.
- **RBAC**: who can do what.
- **GitOps**: Git-driven reconciliation.

## How to use this

Cover the answer, say yours out loud in under 20 seconds, then compare. Interviewers at senior level want the
**mechanism and the trade-off**, not a definition.

| # | Question | Model answer |
|---|---|---|
| 1 | What does the API server do that nothing else does? | It is the only component that talks to etcd. It authenticates, authorizes, admits, validates and serves watches |
| 2 | etcd with 5 members tolerates? | 2 failures (quorum 3) |
| 3 | Level-triggered means? | Reconcile from current state, not events, so missed events still converge |
| 4 | Pod vs container? | A Pod is co-scheduled containers sharing network and volumes, the unit of scheduling |
| 5 | Native sidecar? | An init container with `restartPolicy: Always`. On by default 1.29, GA 1.33 |
| 6 | Readiness fails, what happens? | Removed from endpoints. No restart |
| 7 | Liveness checks the DB: why bad? | A DB blip restarts every replica at once |
| 8 | CrashLoopBackOff back-off? | 10s doubling to a 5 min cap, reset after 10 min running (the cap is tunable per node, beta since 1.35) |
| 9 | Exit 137? | SIGKILL: OOMKilled or killed after the grace period |
| 10 | 10 replicas, 25%/25%: bounds? | At most 13 Pods, at least 8 available |
| 11 | Rollback mechanism? | Re-applies an old ReplicaSet's template as a new revision |
| 12 | StatefulSet guarantees? | Stable name, DNS, and per-ordinal PVC. Ordered rollout |
| 13 | Headless Service? | `clusterIP: None`. DNS returns Pod IPs |
| 14 | Why EndpointSlices? | Sharded endpoints with conditions. Endpoints is deprecated in 1.33 |
| 15 | ndots:5 cost? | Extra search-domain lookups for external names |
| 16 | Why gRPC load imbalance? | kube-proxy balances connections, not requests |
| 17 | Ingress vs Gateway API? | Gateway API: role split, typed features, weights, more protocols |
| 18 | ingress-nginx status? | The community controller was retired in March 2026. The Ingress API stays |
| 19 | NetworkPolicy default? | Allow-all until a policy selects the Pod for that direction |
| 20 | Are Secrets encrypted? | Base64 only. Plain in etcd unless an EncryptionConfiguration (ideally KMS v2) is set |
| 21 | ConfigMap as env changes? | Not seen until restart. Volumes update (not subPath) |
| 22 | RWO means? | One node, not one Pod. RWOP is one Pod |
| 23 | Scheduler uses? | Requests vs allocatable, never usage |
| 24 | CPU over limit? | Throttled (CFS). Memory over limit: OOMKilled |
| 25 | Guaranteed QoS? | Every container has requests equal to limits for CPU and memory |
| 26 | HPA formula? | ceil(current x metric / target), 0.1 tolerance, max across metrics |
| 27 | HPA + VPA? | Not on the same CPU or memory metric |
| 28 | `create pods` RBAC risk? | Run as any SA and mount any Secret in the namespace |
| 29 | PSP replacement? | Pod Security Admission (GA 1.25) with privileged, baseline and restricted |
| 30 | PDB scope? | Voluntary evictions only. Not rollouts, deletes or crashes |

## Drill

```js run
const deck = [
  ["Which component alone talks to etcd?", "kube-apiserver"],
  ["Native sidecars GA in which version?", "1.33"],
  ["maxSurge percentages round which way?", "up"],
  ["maxUnavailable percentages round which way?", "down"],
  ["Default HPA tolerance?", "0.1"],
  ["Default scale-down stabilization (s)?", "300"],
];
// deterministic shuffle (seeded LCG) so the order is the same every run
let seed = 42;
const rand = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const order = deck.map((c, i) => [rand(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
order.forEach((i, n) => console.log(`${n + 1}. ${deck[i][0]}  ->  ${deck[i][1]}`));
```

## Exercise: grade yourself

Write `grade(deck, answers)` that compares answers case-insensitively, ignoring surrounding whitespace, and prints
`score x/y` and the questions you missed.

```js exercise id=rapid-grade
const deck = [
  ["Pod IPs per Pod?", "1"],
  ["Service type that only creates a DNS CNAME?", "ExternalName"],
  ["Default terminationGracePeriodSeconds?", "30"],
  ["Access mode for one Pod cluster-wide?", "ReadWriteOncePod"],
];
const answers = ["1", " externalname ", "60", "ReadWriteOncePod"];
function grade(deck, answers) {
  // TODO
}
grade(deck, answers);
```

```text expect id=rapid-grade
score 3/4
missed: Default terminationGracePeriodSeconds? (answer: 30)
```

```js solution id=rapid-grade
const deck = [
  ["Pod IPs per Pod?", "1"],
  ["Service type that only creates a DNS CNAME?", "ExternalName"],
  ["Default terminationGracePeriodSeconds?", "30"],
  ["Access mode for one Pod cluster-wide?", "ReadWriteOncePod"],
];
const answers = ["1", " externalname ", "60", "ReadWriteOncePod"];
function grade(deck, answers) {
  const norm = s => String(s).trim().toLowerCase();
  const missed = deck.filter(([, a], i) => norm(a) !== norm(answers[i]));
  console.log(`score ${deck.length - missed.length}/${deck.length}`);
  missed.forEach(([q, a]) => console.log(`missed: ${q} (answer: ${a})`));
}
grade(deck, answers);
```

## Interview check

**Q: In one sentence, what is a controller?**
> A loop that watches some resources and keeps acting to make the observed state match the declared spec, writing progress into status.

**Q: What happens, end to end, when you scale a Deployment from 3 to 5?**
> The Deployment controller updates the current ReplicaSet's replicas to 5. The ReplicaSet controller creates 2 Pods. The scheduler binds them. kubelets start them. When they become Ready, the EndpointSlice controller adds them and kube-proxy and the Ingress route to them.

**Q: Name three things that make a rollout stall.**
> New Pods never become Ready (probe, crash or config). Surge Pods cannot be scheduled (capacity, quota, affinity). Admission rejects the new Pods (Pod Security, quota, policy), which shows on the ReplicaSet.

**Q: Three reasons a Service has no endpoints.**
> The selector does not match the Pod labels. The Pods are not Ready. The Pods are in a different namespace. A wrong `targetPort` gives endpoints but connections fail.

**Q: Three ways to leak a secret in Kubernetes.**
> Plain Secrets in Git. Broad `get/list secrets` or `create pods` RBAC. No encryption at rest. Env vars echoed by debug endpoints or crash dumps are a fourth.
