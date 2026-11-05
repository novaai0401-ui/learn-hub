---
title: VPA, Cluster Autoscaler and Karpenter
description: Vertical Pod Autoscaler modes and recommendations, in-place resize, Cluster Autoscaler scale-up and scale-down rules, Karpenter, and how the layers interact.
minutes: 13
objectives:
  - Explain VPA's components and update modes
  - Explain when Cluster Autoscaler adds and removes nodes, and what blocks scale-down
  - Compare Cluster Autoscaler with Karpenter
  - Simulate a scale-up decision for Pending Pods
---

## Explain it like I'm 10

There are several layers of autoscaling. The HPA changes how many Pods you have. The Vertical Pod Autoscaler changes how big each Pod's requests are. The Cluster Autoscaler, or Karpenter, changes how many nodes you have.

Think of a bakery. Hiring more bakers is horizontal scaling. Giving each baker a bigger oven is vertical scaling. Building a bigger kitchen when there is no room left for bakers is cluster scaling. Each answers a different problem, and they must not fight each other.

Tiny example: VPA watches a Pod that requests 1 Gi but uses 300 Mi and recommends 400 Mi. In "Off" mode it only suggests; in "Auto" it applies, sometimes by restarting, or in-place where supported. A new Pod is Pending because no node has room; the Cluster Autoscaler adds a node from the right node group. A node that stays mostly empty is drained and removed.

Words to know:
- **VPA**: Vertical Pod Autoscaler, adjusts requests.
- **VPA modes**: Off, Initial, Recreate, Auto or InPlaceOrRecreate.
- **In-place resize**: changing a running Pod's resources without restarting it.
- **Cluster Autoscaler**: adds and removes nodes from node groups.
- **Node group**: a set of similar nodes the cloud can grow or shrink.
- **Karpenter**: a node autoscaler that picks instance types on the fly.
- **Scale-down**: removing underused nodes after moving their Pods.

## Vertical Pod Autoscaler

VPA (a separate project in `kubernetes/autoscaler`) has three parts: the **recommender** (watches usage history), the
**updater** (evicts Pods whose requests are far off), and an **admission controller** (rewrites requests on new Pods).

```yaml
apiVersion: autoscaling.k8s.io/v1
kind: VerticalPodAutoscaler
metadata: { name: api }
spec:
  targetRef: { apiVersion: apps/v1, kind: Deployment, name: api }
  updatePolicy: { updateMode: "Off" }     # Off | Initial | Recreate | Auto (| InPlaceOrRecreate in newer VPA)
  resourcePolicy:
    containerPolicies:
      - containerName: api
        minAllowed: { cpu: 100m, memory: 256Mi }
        maxAllowed: { cpu: "2", memory: 4Gi }
```

* `Off` gives recommendations only (`kubectl describe vpa`): the safest way to right-size.
* `Auto`/`Recreate` evict Pods to apply new requests, so you need enough replicas and a PDB.
* **In-place Pod resize** (`resize` subresource; alpha 1.27, beta and on by default in 1.33, **GA in 1.35**) lets
  kubelet change a running container's CPU and memory requests and limits, usually without a restart
  (`resizePolicy` per resource can demand `RestartContainer`). In 1.35, memory-limit decreases are allowed with a
  best-effort check against current usage, and deferred resizes are retried by priority. VPA's `InPlaceOrRecreate`
  mode uses it.
* Do not combine VPA with HPA on the same CPU or memory metric.

## Cluster Autoscaler

CA watches for **Pending Pods that failed scheduling due to resources**, simulates which node group would fit them,
and grows that group (an ASG, MIG or VMSS). Every 10 s by default.

Scale-down: a node is a candidate when the sum of requests is below **50%** of allocatable
(`--scale-down-utilization-threshold`) for **10 minutes** (`--scale-down-unneeded-time`) **and** all its Pods can be
rescheduled elsewhere. Scale-down is blocked by:

* Pods without a controller (bare Pods)
* Pods with local storage (`emptyDir`, unless configured otherwise)
* PDBs that would be violated
* Pods with `cluster-autoscaler.kubernetes.io/safe-to-evict: "false"`
* kube-system Pods without a PDB (by default)
* restrictive affinity or node selectors that no other node satisfies

CA reacts to **requests**, not usage. A Pending Pod with a 64Gi request on a cluster of 32Gi nodes never triggers a
useful scale-up ("pod didn't trigger scale-up: ... Insufficient memory").

**Karpenter** (AWS-born, now also Azure; a CNCF/SIG Autoscaling subproject) skips node groups: it reads the Pending
Pods' constraints and launches a right-sized instance directly (`NodePool`, `EC2NodeClass`), and **consolidates**
actively by replacing several underused nodes with fewer, cheaper ones.

## The layers

```text
 load up -> HPA adds Pods -> Pods Pending (no room) -> CA/Karpenter adds nodes -> Pods scheduled
 load down -> HPA removes Pods -> nodes underutilised -> CA drains and removes nodes (respecting PDBs)
 VPA keeps each Pod's requests honest, so both HPA (utilisation) and CA (bin-packing) work from true numbers
```

## Simulation: which node group scales?

**Simplifications:** a single resource dimension check (CPU and memory), the cheapest fitting group wins (like the
`least-waste`/`price` expanders), and no taints.

```js run
const groups = [
  { name: "general-m", cpu: 4000, mem: 16384, price: 0.19, max: 10, size: 10 },
  { name: "general-l", cpu: 8000, mem: 32768, price: 0.38, max: 10, size: 2 },
  { name: "highmem",   cpu: 4000, mem: 32768, price: 0.26, max: 5,  size: 0 },
];
function scaleUp(pending) {
  return pending.map(p => {
    const fit = groups.filter(g => g.size < g.max && p.cpu <= g.cpu && p.mem <= g.mem).sort((a, b) => a.price - b.price)[0];
    if (!fit) return `${p.name}: no node group fits (NotTriggerScaleUp)`;
    fit.size++;
    return `${p.name}: scale ${fit.name} to ${fit.size}`;
  });
}
scaleUp([
  { name: "api-x", cpu: 1000, mem: 2048 },
  { name: "cache-y", cpu: 1000, mem: 24576 },
  { name: "ml-z", cpu: 16000, mem: 8192 },
]).forEach(l => console.log(l));
```

`general-m` is at max, so `api-x` goes to the next cheapest group that fits.

## Exercise: can this node be removed?

Implement `removable(node, pods, others)`. A node is removable if utilisation (sum of Pod CPU requests / allocatable)
is < 0.5, and **every** Pod is evictable (has an owner, no `safeToEvict: false`, no `emptyDir` unless
`skipLocalStorage` is set) and fits on some other node (with CPU headroom `alloc - used`, packing greedily in order).
Return `"removable"` or the first blocking reason.

```js exercise id=ca-scaledown
function removable(node, pods, others, opts = {}) {
  // TODO
  return "removable";
}
const others = [{ name: "n2", alloc: 4000, used: 3000 }, { name: "n3", alloc: 4000, used: 3500 }];
const node = { name: "n1", alloc: 4000 };
console.log(removable(node, [{ name: "a", cpu: 800, owner: "rs" }, { name: "b", cpu: 600, owner: "rs" }], others));
console.log(removable(node, [{ name: "a", cpu: 800, owner: "rs" }, { name: "c", cpu: 200 }], others));
console.log(removable(node, [{ name: "a", cpu: 800, owner: "rs", emptyDir: true }], others));
console.log(removable(node, [{ name: "a", cpu: 800, owner: "rs", emptyDir: true }], others, { skipLocalStorage: true }));
console.log(removable(node, [{ name: "a", cpu: 1900, owner: "rs" }], others));
console.log(removable(node, [{ name: "a", cpu: 1200, owner: "rs" }, { name: "b", cpu: 900, owner: "rs" }], others));
```

```text expect id=ca-scaledown
b: no place to go
c: not replicated
a: has local storage
removable
a: no place to go
utilization 0.53 >= 0.5
```

```js solution id=ca-scaledown
function removable(node, pods, others, opts = {}) {
  const util = pods.reduce((s, p) => s + p.cpu, 0) / node.alloc;
  if (util >= 0.5) return `utilization ${util.toFixed(2)} >= 0.5`;
  for (const p of pods) {
    if (!p.owner) return `${p.name}: not replicated`;
    if (p.safeToEvict === false) return `${p.name}: safe-to-evict=false`;
    if (p.emptyDir && !opts.skipLocalStorage) return `${p.name}: has local storage`;
  }
  const free = others.map(o => ({ name: o.name, free: o.alloc - o.used }));
  for (const p of pods) {
    const target = free.find(f => f.free >= p.cpu);
    if (!target) return `${p.name}: no place to go`;
    target.free -= p.cpu;
  }
  return "removable";
}
const others = [{ name: "n2", alloc: 4000, used: 3000 }, { name: "n3", alloc: 4000, used: 3500 }];
const node = { name: "n1", alloc: 4000 };
console.log(removable(node, [{ name: "a", cpu: 800, owner: "rs" }, { name: "b", cpu: 600, owner: "rs" }], others));
console.log(removable(node, [{ name: "a", cpu: 800, owner: "rs" }, { name: "c", cpu: 200 }], others));
console.log(removable(node, [{ name: "a", cpu: 800, owner: "rs", emptyDir: true }], others));
console.log(removable(node, [{ name: "a", cpu: 800, owner: "rs", emptyDir: true }], others, { skipLocalStorage: true }));
console.log(removable(node, [{ name: "a", cpu: 1900, owner: "rs" }], others));
console.log(removable(node, [{ name: "a", cpu: 1200, owner: "rs" }, { name: "b", cpu: 900, owner: "rs" }], others));
```

## Interview check

**Q: HPA vs VPA vs Cluster Autoscaler?**
> HPA changes the number of Pods. VPA changes each Pod's requests and limits. Cluster Autoscaler (or Karpenter) changes the number of nodes, reacting to Pending Pods and to underused nodes.

**Q: What triggers a Cluster Autoscaler scale-up?**
> Pods that are Pending because no node has room for their requests, and that would fit on a new node from some node group. It does not look at CPU usage.

**Q: Why won't Cluster Autoscaler remove an almost empty node?**
> Something blocks eviction: a bare Pod, `safe-to-evict: false`, local storage, a PDB at its limit, a kube-system Pod without a PDB, or Pods that fit nowhere else because of affinity or zone constraints. Check the CA status ConfigMap and logs.

**Q: What does VPA `updateMode: Off` give you?**
> Recommendations (target, lower and upper bounds) without touching Pods. It is ideal for right-sizing requests in Git and for avoiding HPA conflicts.

**Q: Karpenter vs Cluster Autoscaler?**
> CA scales predefined node groups and simulates fit per group. Karpenter provisions individual instances chosen to fit the Pending Pods, across many instance types and spot or on-demand, and actively consolidates. It is faster and cheaper, but node shapes are less predictable.
