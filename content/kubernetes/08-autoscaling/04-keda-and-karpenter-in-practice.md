---
title: KEDA and Karpenter in practice
description: The replica maths behind a KEDA ScaledObject (activation, targets, partitions, multiple triggers), and how Karpenter's NodePools, consolidation, disruption budgets and do-not-disrupt work, with simulations of both.
minutes: 16
objectives:
  - Compute the replicas KEDA's generated HPA will ask for, including activation and partition caps
  - Configure a ScaledObject safely for Kafka and for cron-based scale-down
  - Explain Karpenter's provisioning and consolidation decisions and what blocks them
  - Simulate a consolidation pass with a disruption budget
---

## Explain it like I'm 10

This lesson puts two autoscalers to work. KEDA decides how many Pods to run based on events like queue lag. Karpenter decides which nodes to buy and when to remove or replace them to save money, without breaking apps.

KEDA: like a post office hiring more sorters when the pile of letters grows. Each sorter can handle 100 letters, so 1,000 waiting letters means 10 sorters; but there are only 6 sorting tables (partitions), so hiring more than 6 is pointless.

Karpenter: like a school ordering the right size of bus for today's trip, and swapping two half-empty buses for one full one when it is safe.

Tiny example: Kafka lag 1,200, lagThreshold 100, topic has 6 partitions: KEDA wants 12 but caps at 6. With activationLagThreshold 10, a lag of 5 keeps it at zero. Karpenter consolidates two nodes at 30 percent into one, but a disruption budget limits it to 1 node at a time and Pods marked do-not-disrupt are left alone.

Words to know:
- **ScaledObject**: KEDA's object linking a workload to triggers.
- **Trigger / target value**: the event source / the amount each Pod should handle.
- **Activation threshold**: the level needed to scale from zero to one.
- **NodePool**: Karpenter's rules for what nodes it may create.
- **Consolidation**: replacing or removing nodes to reduce cost.
- **Disruption budget**: a limit on how many nodes may be disrupted at once.
- **do-not-disrupt**: an annotation protecting a Pod from voluntary disruption.

## KEDA: what actually decides the replica count

KEDA's operator turns a `ScaledObject` into an HPA with an **External** metric per trigger, served by KEDA's metrics
adapter. Two separate decisions:

* **Activation (0 to 1 and 1 to 0)** is KEDA's own loop (every `pollingInterval`, default 30 s). If every trigger is at
  or below its `activation...` threshold and `minReplicaCount` is 0, KEDA scales the workload to 0 after
  `cooldownPeriod` (default 300 s). Above activation, it scales to at least 1 and hands over to the HPA.
* **1 to N** is the HPA formula with an `AverageValue` target: `desired = ceil(metricTotal / target)`, clamped to
  `[max(minReplicaCount, 1), maxReplicaCount]`, and the **maximum** across triggers. HPA `behavior` (stabilization,
  policies) still applies, set through `advanced.horizontalPodAutoscalerConfig`.

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata: { name: orders-consumer, namespace: shop }
spec:
  scaleTargetRef: { name: orders-consumer }
  minReplicaCount: 0
  maxReplicaCount: 30
  pollingInterval: 15
  cooldownPeriod: 300
  advanced:
    horizontalPodAutoscalerConfig:
      behavior:
        scaleDown: { stabilizationWindowSeconds: 120 }
  triggers:
    - type: kafka
      metadata:
        bootstrapServers: kafka:9092
        consumerGroup: orders
        topic: orders
        lagThreshold: "100"              # target lag per replica
        activationLagThreshold: "10"     # below this, scale to zero is allowed
        allowIdleConsumers: "false"      # never more replicas than partitions
    - type: cron                         # keep 3 warm in business hours
      metadata: { timezone: Europe/London, start: "0 8 * * 1-5", end: "0 19 * * 1-5", desiredReplicas: "3" }
```

Kafka specifics: the lag is summed over partitions, and with `allowIdleConsumers: false` the replica count is capped
at the **partition count**, because a consumer group never gives one partition to two consumers. More replicas than
partitions just sit idle.

Pitfalls: scaling a consumer to zero means the first message waits for a Pod start (see the
[pod-start lesson](/learn/kubernetes/03-pods/04-pod-startup-latency)); only one adapter can own
`external.metrics.k8s.io`; and if you also create your own HPA for the same Deployment, KEDA's and yours fight.
**ScaledJob** is the variant for "one Job per message batch" instead of a long-running Deployment.

## Simulation: a day of Kafka lag

**Simplifications:** one Kafka trigger, no cooldown or stabilization timing, 12 partitions.

```js run
const lagThreshold = 100, activation = 10, partitions = 12, maxReplicas = 30;
const day = [["02:00", 0], ["07:00", 8], ["08:00", 40], ["09:00", 450], ["12:00", 2600], ["18:00", 120], ["23:00", 3]];
for (const [time, lag] of day) {
  const replicas = lag <= activation ? 0 : Math.min(maxReplicas, partitions, Math.max(1, Math.ceil(lag / lagThreshold)));
  console.log(`${time} lag=${String(lag).padStart(4)} -> ${replicas} replicas${replicas === partitions ? " (capped at partitions)" : ""}`);
}
```

At 08:00 a lag of 40 is above activation, so KEDA wakes the consumer to 1 replica. At noon the lag asks for 26
replicas but the topic has only 12 partitions.

## Exercise: KEDA replica maths

Implement `kedaReplicas(so, metrics, current)`. `metrics` maps trigger names to their current totals. Rules:

1. If `so.min === 0` and every trigger is `<= activation`, return 0.
2. Otherwise each trigger proposes `ceil(value / target)`; a Kafka trigger with `partitions` set is capped at it.
3. Take the max across triggers, then clamp to `[max(so.min, 1), so.max]`.

```js exercise id=keda-replicas
function kedaReplicas(so, metrics) {
  // TODO
  return 0;
}
const so = { min: 0, max: 30, triggers: [
  { name: "kafka", target: 100, activation: 10, partitions: 12 },
  { name: "cron", target: 1, activation: 0 },
] };
console.log(kedaReplicas(so, { kafka: 5, cron: 0 }));      // night, almost no lag
console.log(kedaReplicas(so, { kafka: 5, cron: 3 }));      // business hours, cron wants 3
console.log(kedaReplicas(so, { kafka: 750, cron: 0 }));
console.log(kedaReplicas(so, { kafka: 4000, cron: 3 }));   // huge lag, capped at partitions
console.log(kedaReplicas({ ...so, min: 2 }, { kafka: 0, cron: 0 }));
```

```text expect id=keda-replicas
0
3
8
12
2
```

```js solution id=keda-replicas
function kedaReplicas(so, metrics) {
  if (so.min === 0 && so.triggers.every(t => metrics[t.name] <= t.activation)) return 0;
  const proposals = so.triggers.map(t => {
    const r = Math.ceil(metrics[t.name] / t.target);
    return t.partitions ? Math.min(r, t.partitions) : r;
  });
  return Math.min(so.max, Math.max(Math.max(so.min, 1), ...proposals));
}
const so = { min: 0, max: 30, triggers: [
  { name: "kafka", target: 100, activation: 10, partitions: 12 },
  { name: "cron", target: 1, activation: 0 },
] };
console.log(kedaReplicas(so, { kafka: 5, cron: 0 }));      // night, almost no lag
console.log(kedaReplicas(so, { kafka: 5, cron: 3 }));      // business hours, cron wants 3
console.log(kedaReplicas(so, { kafka: 750, cron: 0 }));
console.log(kedaReplicas(so, { kafka: 4000, cron: 3 }));   // huge lag, capped at partitions
console.log(kedaReplicas({ ...so, min: 2 }, { kafka: 0, cron: 0 }));
```

**Simplifications:** no tolerance, no stabilization and no cooldown timing. The real cron scaler reports its desired
replica count as the metric, which is why its target here is 1.

## Karpenter

Karpenter (v1 API since August 2024) watches **unschedulable Pods** directly, computes a set of instance types that
fit their requests and constraints (zones, architectures, capacity type), and launches nodes through the cloud API. No
node groups.

```yaml
apiVersion: karpenter.sh/v1
kind: NodePool
metadata: { name: general }
spec:
  template:
    spec:
      requirements:
        - { key: karpenter.sh/capacity-type, operator: In, values: [spot, on-demand] }
        - { key: kubernetes.io/arch, operator: In, values: [amd64, arm64] }
        - { key: karpenter.k8s.aws/instance-category, operator: In, values: [c, m, r] }
      nodeClassRef: { group: karpenter.k8s.aws, kind: EC2NodeClass, name: default }
      expireAfter: 720h                 # replace nodes monthly (patching, drift)
  limits: { cpu: "1000" }               # cap the pool
  disruption:
    consolidationPolicy: WhenEmptyOrUnderutilized   # or WhenEmpty
    consolidateAfter: 5m
    budgets:
      - nodes: "10%"                    # at most 10% of nodes disrupted at once
      - nodes: "0"
        schedule: "0 9 * * 1-5"         # no voluntary disruption 09:00-17:00 on weekdays
        duration: 8h
```

**Disruption** is how Karpenter saves money and keeps nodes fresh:

* **Consolidation:** delete an empty node; delete an underused node if its Pods fit on other nodes; or **replace**
  several nodes with one cheaper node. It drains through the Eviction API, so **PDBs are respected**.
* **Drift:** nodes whose NodePool or NodeClass changed (new AMI, new requirements) are replaced.
* **Expiration:** `expireAfter` forces replacement.
* Blocked by: the Pod annotation `karpenter.sh/do-not-disrupt: "true"`, PDBs with no allowed disruptions, Pods that
  fit nowhere else, and the **budgets**.
* Spot interruptions are handled from the interruption queue: Karpenter cordons and drains before the reclaim.

## Exercise: one consolidation pass

Implement `consolidate(nodes, budget)`. Consider nodes in order of **fewest requested CPU first**. A node is removable
if no Pod on it has `doNotDisrupt` and all its Pods fit (greedy, first fit) into the free CPU of the **other remaining
nodes**. Remove at most `budget` nodes. Print each decision: `"<node>: delete"`, `"<node>: blocked by do-not-disrupt
<pod>"`, `"<node>: keep (pods do not fit elsewhere)"`, or `"<node>: skipped (budget)"`.

```js exercise id=karpenter-consolidate
function consolidate(nodes, budget) {
  const out = [];
  // TODO
  return out;
}
const nodes = [
  { name: "n1", cpu: 4000, pods: [{ name: "a", cpu: 3000 }] },
  { name: "n2", cpu: 4000, pods: [{ name: "b", cpu: 500 }] },
  { name: "n3", cpu: 4000, pods: [{ name: "c", cpu: 300, doNotDisrupt: true }] },
  { name: "n4", cpu: 4000, pods: [] },
  { name: "n5", cpu: 4000, pods: [{ name: "d", cpu: 2500 }, { name: "e", cpu: 1000 }] },
];
consolidate(nodes, 2).forEach(l => console.log(l));
```

```text expect id=karpenter-consolidate
n4: delete
n3: blocked by do-not-disrupt c
n2: delete
n1: skipped (budget)
n5: skipped (budget)
```

```js solution id=karpenter-consolidate
function consolidate(nodes, budget) {
  const out = [];
  const used = n => n.pods.reduce((s, p) => s + p.cpu, 0);
  let remaining = [...nodes];
  let removed = 0;
  for (const node of [...nodes].sort((a, b) => used(a) - used(b))) {
    if (removed >= budget) { out.push(`${node.name}: skipped (budget)`); continue; }
    const pinned = node.pods.find(p => p.doNotDisrupt);
    if (pinned) { out.push(`${node.name}: blocked by do-not-disrupt ${pinned.name}`); continue; }
    const others = remaining.filter(n => n !== node).map(n => ({ n, free: n.cpu - used(n) }));
    const moves = [];
    const fits = node.pods.every(p => {
      const t = others.find(o => o.free >= p.cpu);
      if (!t) return false;
      t.free -= p.cpu; moves.push([t.n, p]); return true;
    });
    if (!fits) { out.push(`${node.name}: keep (pods do not fit elsewhere)`); continue; }
    moves.forEach(([t, p]) => t.pods.push(p));
    remaining = remaining.filter(n => n !== node);
    removed++;
    out.push(`${node.name}: delete`);
  }
  return out;
}
const nodes = [
  { name: "n1", cpu: 4000, pods: [{ name: "a", cpu: 3000 }] },
  { name: "n2", cpu: 4000, pods: [{ name: "b", cpu: 500 }] },
  { name: "n3", cpu: 4000, pods: [{ name: "c", cpu: 300, doNotDisrupt: true }] },
  { name: "n4", cpu: 4000, pods: [] },
  { name: "n5", cpu: 4000, pods: [{ name: "d", cpu: 2500 }, { name: "e", cpu: 1000 }] },
];
consolidate(nodes, 2).forEach(l => console.log(l));
```

The order is n4 (0m), n3 (300m), n2 (500m), n1 (3000m), n5 (3500m). `b` moves to n1, which has 1000m free. After two
deletions the budget stops the pass. **Simplifications:** CPU only, no replacement with a cheaper instance type, no
PDBs, and no `consolidateAfter` timing.

## Interview check

**Q: How does KEDA decide how many replicas a Kafka consumer gets?**
> KEDA exposes the consumer-group lag as an external metric and its generated HPA uses an average-value target equal to `lagThreshold`, so replicas are `ceil(totalLag / lagThreshold)`, capped at the partition count unless idle consumers are allowed, and at `maxReplicaCount`. Below `activationLagThreshold`, with `minReplicaCount: 0`, KEDA itself scales to zero after the cooldown.

**Q: What does KEDA add now that HPA can scale to zero (beta in 1.37)?**
> Dozens of event-source scalers without writing a metrics adapter, activation thresholds, cron-based schedules, ScaledJobs, and support for older clusters. Plain HPA scale to zero needs you to provide an Object or External metric yourself.

**Q: Cluster Autoscaler vs Karpenter, in one sentence each?**
> Cluster Autoscaler grows and shrinks predefined node groups when Pods are Pending or nodes are underused. Karpenter launches right-sized instances directly from the Pending Pods' requirements and continuously consolidates, replacing nodes with fewer or cheaper ones.

**Q: Karpenter keeps evicting a long-running batch Pod. How do you stop that?**
> Annotate the Pod `karpenter.sh/do-not-disrupt: "true"`, give the workload a PDB, or restrict consolidation to `WhenEmpty` for that NodePool. Use disruption budgets with schedules to block voluntary disruption during business hours.

**Q: What are the risks of aggressive consolidation?**
> More Pod churn: every consolidation is a drain, so apps need graceful shutdown, PDBs and spare replicas. Spot capacity can be reclaimed at short notice. Bin-packing tightly removes headroom, so the next spike waits for node launch. Balance it with budgets, `consolidateAfter`, and a small overprovisioning buffer.
