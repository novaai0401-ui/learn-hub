---
title: How the scheduler picks a node
description: The scheduling cycle (queue, filter, score, reserve, bind), the main filter and score plugins, why Pods stay Pending, and a JS filter/score scheduler.
minutes: 15
objectives:
  - Describe the scheduling framework's phases
  - Name the main filter plugins and score plugins
  - Read a FailedScheduling event and know what each part means
  - Implement a filter/score scheduler over a node list
---

## Explain it like I'm 10

The scheduler decides which node each new Pod runs on. It first filters out nodes that cannot fit the Pod at all, then scores the rest and picks the best.

Think of seating a new pupil. First, cross out tables that are full, do not have a left-handed desk if needed, or are in the wrong classroom (filter). Then, among the tables left, give points: near friends, near the board, balanced numbers (score). The highest score wins.

Tiny example: a Pod requests 2 CPU. Node A has 1 CPU free: filtered out. Node B has 3 free, node C has 6 free. Scoring prefers spreading load, so C scores higher and wins. If every node is filtered out, the Pod stays Pending, and its events say why, like "0/5 nodes are available: 3 Insufficient cpu, 2 node(s) had untolerated taint".

Words to know:
- **Scheduling queue**: Pods waiting to be placed.
- **Filter**: remove nodes that cannot run the Pod.
- **Score**: rank the remaining nodes.
- **Reserve / bind**: hold resources / record the chosen node.
- **Plug-in**: a module providing a filter or score rule.
- **Pending**: a Pod not yet placed on any node.
- **FailedScheduling event**: the message explaining why.

## The scheduling cycle

```text
activeQ (by priority) --> PreFilter --> Filter (in parallel over nodes) --> PostFilter (preemption if none fit)
                       --> PreScore --> Score (0-100 per plugin, weighted) --> NormalizeScore
                       --> Reserve --> Permit --> [binding cycle, async] PreBind (e.g. volume attach) --> Bind
```

* **Filter** = hard constraints: can this Pod run here at all?
* **Score** = soft preferences among feasible nodes. The highest total wins, with ties broken randomly.
* For large clusters it stops after finding enough feasible nodes (`percentageOfNodesToScore`, adaptive by default).

| Filter plugin | Rejects a node when |
|---|---|
| NodeResourcesFit | Sum of requests on the node + this Pod's requests > allocatable |
| NodeName / NodeUnschedulable | Wrong `nodeName`, or the node is cordoned |
| TaintToleration | The node has a `NoSchedule`/`NoExecute` taint the Pod does not tolerate |
| NodeAffinity | `nodeSelector` or required node affinity does not match |
| InterPodAffinity | Required pod (anti-)affinity violated |
| PodTopologySpread | `whenUnsatisfiable: DoNotSchedule` skew exceeded |
| VolumeBinding / VolumeZone / NodeVolumeLimits | The PV is in another zone, or too many volumes are attached |

| Score plugin | Prefers |
|---|---|
| NodeResourcesFit (`LeastAllocated` default, or `MostAllocated` for bin-packing) | Emptier nodes (spread) or fuller nodes (pack) |
| NodeResourcesBalancedAllocation | Balanced CPU vs memory utilisation |
| ImageLocality | Nodes that already have the image |
| InterPodAffinity, NodeAffinity (preferred), TaintToleration (PreferNoSchedule), PodTopologySpread (ScheduleAnyway) | Soft rules |

## A Pending Pod tells you why

```bash
kubectl describe pod web-7d9f8c6b5-x2x9z
```

Sample output (events):

```text
Warning  FailedScheduling  default-scheduler  0/6 nodes are available: 2 Insufficient memory,
  1 node(s) had untolerated taint {node-role.kubernetes.io/control-plane: }, 3 node(s) didn't match
  Pod's node affinity/selector. preemption: 0/6 nodes are available: 3 Preemption is not helpful for scheduling,
  3 No preemption victims found for incoming pod.
```

Each phrase maps to a filter plugin. **"Insufficient memory" is about requests vs allocatable, not usage.** A node
at 10% real usage can be "full".

## Simulation: filter and score

**Simplifications:** two score plugins (LeastAllocated on CPU and memory, ImageLocality) with equal weight, no
preemption, and ties go to the first node, not a random one.

```js run
const nodes = [
  { name: "n1", alloc: { cpu: 4000, mem: 8192 }, used: { cpu: 3500, mem: 4096 }, labels: { zone: "a" }, taints: [], images: ["web:1.4"] },
  { name: "n2", alloc: { cpu: 4000, mem: 8192 }, used: { cpu: 1000, mem: 2048 }, labels: { zone: "b" }, taints: [], images: [] },
  { name: "n3", alloc: { cpu: 8000, mem: 16384 }, used: { cpu: 1000, mem: 1024 }, labels: { zone: "a" },
    taints: [{ key: "gpu", value: "true", effect: "NoSchedule" }], images: ["web:1.4"] },
  { name: "n4", alloc: { cpu: 4000, mem: 8192 }, used: { cpu: 2000, mem: 6144 }, labels: { zone: "a" }, taints: [], images: ["web:1.4"] },
];
const pod = { req: { cpu: 500, mem: 1024 }, image: "web:1.4", nodeSelector: {}, tolerations: [] };

const filters = {
  NodeResourcesFit: (p, n) => n.used.cpu + p.req.cpu <= n.alloc.cpu && n.used.mem + p.req.mem <= n.alloc.mem,
  TaintToleration: (p, n) => n.taints.filter(t => t.effect !== "PreferNoSchedule")
    .every(t => p.tolerations.some(tol => tol.key === t.key && (tol.operator === "Exists" || tol.value === t.value))),
  NodeAffinity: (p, n) => Object.entries(p.nodeSelector).every(([k, v]) => n.labels[k] === v),
};
const scores = {
  LeastAllocated: (p, n) => Math.round((
    (n.alloc.cpu - n.used.cpu - p.req.cpu) / n.alloc.cpu +
    (n.alloc.mem - n.used.mem - p.req.mem) / n.alloc.mem) / 2 * 100),
  ImageLocality: (p, n) => (n.images.includes(p.image) ? 100 : 0),
};

function schedule(pod, nodes) {
  const feasible = [];
  for (const n of nodes) {
    const failed = Object.entries(filters).find(([, f]) => !f(pod, n));
    if (failed) console.log(`filter ${n.name}: rejected by ${failed[0]}`);
    else feasible.push(n);
  }
  if (!feasible.length) return "Pending: 0 nodes available";
  const ranked = feasible.map(n => {
    const s = Object.fromEntries(Object.entries(scores).map(([k, f]) => [k, f(pod, n)]));
    const total = Object.values(s).reduce((a, b) => a + b, 0);
    console.log(`score  ${n.name}: ${JSON.stringify(s)} total=${total}`);
    return { n, total };
  }).sort((a, b) => b.total - a.total);
  return `bind to ${ranked[0].n.name}`;
}
console.log(schedule(pod, nodes));
```

## Exercise: add a zone nodeSelector and a toleration

Reuse the scheduler. Schedule a Pod that requires `zone: a`, tolerates `gpu=true:NoSchedule`, and requests 2000m CPU
and 2048 Mi. Print only the final decision for that Pod, then for a Pod requesting 9000m CPU.

```js exercise id=scheduler-exercise
const nodes = [
  { name: "n1", alloc: { cpu: 4000, mem: 8192 }, used: { cpu: 3500, mem: 4096 }, labels: { zone: "a" }, taints: [], images: [] },
  { name: "n2", alloc: { cpu: 4000, mem: 8192 }, used: { cpu: 1000, mem: 2048 }, labels: { zone: "b" }, taints: [], images: [] },
  { name: "n3", alloc: { cpu: 8000, mem: 16384 }, used: { cpu: 1000, mem: 1024 }, labels: { zone: "a" },
    taints: [{ key: "gpu", value: "true", effect: "NoSchedule" }], images: [] },
  { name: "n4", alloc: { cpu: 4000, mem: 8192 }, used: { cpu: 2000, mem: 6144 }, labels: { zone: "a" }, taints: [], images: [] },
];
function schedule(pod, nodes) {
  // TODO: filter (resources, taints, nodeSelector) then score with LeastAllocated; return "bind to X" or "Pending"
  return "Pending";
}
console.log(schedule({ req: { cpu: 2000, mem: 2048 }, nodeSelector: { zone: "a" },
  tolerations: [{ key: "gpu", value: "true" }] }, nodes));
console.log(schedule({ req: { cpu: 9000, mem: 1024 }, nodeSelector: {}, tolerations: [{ key: "gpu", operator: "Exists" }] }, nodes));
```

```text expect id=scheduler-exercise
bind to n3
Pending: 0/4 nodes are available
```

```js solution id=scheduler-exercise
const nodes = [
  { name: "n1", alloc: { cpu: 4000, mem: 8192 }, used: { cpu: 3500, mem: 4096 }, labels: { zone: "a" }, taints: [], images: [] },
  { name: "n2", alloc: { cpu: 4000, mem: 8192 }, used: { cpu: 1000, mem: 2048 }, labels: { zone: "b" }, taints: [], images: [] },
  { name: "n3", alloc: { cpu: 8000, mem: 16384 }, used: { cpu: 1000, mem: 1024 }, labels: { zone: "a" },
    taints: [{ key: "gpu", value: "true", effect: "NoSchedule" }], images: [] },
  { name: "n4", alloc: { cpu: 4000, mem: 8192 }, used: { cpu: 2000, mem: 6144 }, labels: { zone: "a" }, taints: [], images: [] },
];
function schedule(pod, nodes) {
  const fits = n => n.used.cpu + pod.req.cpu <= n.alloc.cpu && n.used.mem + pod.req.mem <= n.alloc.mem;
  const tolerates = n => n.taints.every(t => pod.tolerations.some(tol => tol.key === t.key && (tol.operator === "Exists" || tol.value === t.value)));
  const affinity = n => Object.entries(pod.nodeSelector).every(([k, v]) => n.labels[k] === v);
  const feasible = nodes.filter(n => fits(n) && tolerates(n) && affinity(n));
  if (!feasible.length) return `Pending: 0/${nodes.length} nodes are available`;
  const score = n => ((n.alloc.cpu - n.used.cpu - pod.req.cpu) / n.alloc.cpu + (n.alloc.mem - n.used.mem - pod.req.mem) / n.alloc.mem) / 2;
  feasible.sort((a, b) => score(b) - score(a));
  return `bind to ${feasible[0].name}`;
}
console.log(schedule({ req: { cpu: 2000, mem: 2048 }, nodeSelector: { zone: "a" },
  tolerations: [{ key: "gpu", value: "true" }] }, nodes));
console.log(schedule({ req: { cpu: 9000, mem: 1024 }, nodeSelector: {}, tolerations: [{ key: "gpu", operator: "Exists" }] }, nodes));
```

## Interview check

**Q: Walk me through how the scheduler chooses a node.**
> It takes the Pod from the priority queue and runs Filter plugins to get the feasible nodes: resources, taints, affinity, topology spread, volumes. If none fit, PostFilter tries preemption. Otherwise Score plugins rank the feasible nodes and the scores are normalised and weighted. The best node is reserved, and the binding cycle writes a Binding to the API server.

**Q: A node shows 20% CPU usage but Pods get "Insufficient cpu". Why?**
> The scheduler compares requests with allocatable, not usage. The node's Pods have reserved their requests, so over-requesting wastes capacity. Right-size requests, for example with VPA recommendations.

**Q: How do you make the scheduler pack nodes tightly instead of spreading?**
> Configure the `NodeResourcesFit` score strategy to `MostAllocated` (or `RequestedToCapacityRatio`) in a scheduler profile. That pairs well with cluster-autoscaler scale-down.

**Q: Can you run more than one scheduler?**
> Yes. Deploy another scheduler, or another profile, and set `spec.schedulerName` on the Pods. Batch systems such as Volcano and Kueue integrate this way.

**Q: What is the difference between the scheduler and kubelet admission?**
> The scheduler decides placement from its cache. kubelet re-checks on the node (resources, node affinity, taints) and can reject a Pod with `OutOfcpu` or `NodeAffinity` if the scheduler's view was stale or the Pod set `nodeName` directly, which bypasses the scheduler.
