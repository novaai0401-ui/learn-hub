---
title: Cost optimisation
description: Where Kubernetes money goes (requests, idle capacity, storage, network, load balancers), rightsizing from usage, bin-packing and consolidation, spot capacity, scheduling non-production to zero, and cost allocation per team.
minutes: 15
objectives:
  - Explain why requests, not usage, drive cluster cost
  - Rightsize requests from usage percentiles with headroom
  - List the cost levers in order of typical savings and risk
  - Allocate cluster cost to namespaces including idle capacity
---

## Explain it like I'm 10

Running Kubernetes costs money, mainly for the computers in the cluster. This lesson shows where the money goes and the main ways to spend less without hurting reliability.

Think of booking tables at a restaurant for a party. If you book 20 seats but only 8 friends come, you still pay for 20 (requests far above usage). Booking a huge room that is half empty is idle capacity. Squeezing guests onto fewer tables is bin-packing. Cheap last-minute tables that might be taken back are spot instances.

Tiny example: a service requests 2 CPU but uses 0.3: rightsizing to 0.5 frees 1.5 CPU per Pod. Across 40 Pods that is 60 CPU, several nodes. Scaling non-production workloads to zero at night and at weekends often saves about a third of non-production spend. Labels like "team" let you show each team its own bill.

Words to know:
- **Requests vs usage**: what is reserved / what is used.
- **Slack**: reserved but unused capacity.
- **Idle capacity**: node capacity nobody has requested.
- **Rightsizing**: setting requests close to real usage.
- **Bin-packing / consolidation**: fitting Pods onto fewer nodes.
- **Spot instances**: cheaper machines that can be reclaimed.
- **Cost allocation**: splitting the bill by team or app.

## Where the money goes

You pay for **nodes**, and nodes are sized by **requests**: the scheduler packs by requests, autoscalers add nodes for
Pending requests and remove nodes only when requests are low. So the two big kinds of waste are:

* **Slack:** requested but unused (a Pod requests 2 CPU and uses 0.3). Fixed by rightsizing.
* **Idle:** allocatable capacity no Pod has requested (fragmented or underused nodes). Fixed by bin-packing,
  consolidation and better autoscaling.

Then the smaller bills that surprise people: one cloud **load balancer per LoadBalancer Service** (share a Gateway
instead), **cross-zone traffic** (prefer same-zone endpoints with `trafficDistribution: PreferClose`, GA in 1.33),
**NAT gateway egress** for image pulls (use a registry mirror or VPC endpoints), **orphaned disks and snapshots**
(Retain policies leave Released PVs), and **log and metrics volume** (high-cardinality labels, debug logging).

## Levers, roughly in order

| Lever | Typical effect | Risk |
|---|---|---|
| Rightsize requests from usage (VPA in `Off` mode, Goldilocks-style reports) | Large: many clusters run at 20-40% of requested CPU | Too-tight requests mean throttling, evictions and noisy neighbours |
| Autoscale replicas (HPA, KEDA) and nodes (CA, Karpenter) | Pay for peak only at peak | Scale-up lag; needs good probes and graceful shutdown |
| Consolidation and bin-packing (`MostAllocated` scoring, Karpenter `WhenEmptyOrUnderutilized`) | Fewer, fuller nodes | More disruption; keep PDBs and headroom |
| Spot / preemptible capacity for stateless and batch | 60-90% cheaper compute | Reclaims at short notice: diversify instance types, PDBs, graceful shutdown |
| Scale non-production to zero at night and weekends (KEDA cron, HPA scale to zero, a downscaler) | Often a third of non-prod spend | Morning cold start |
| Commitments (reserved instances, savings plans) for the steady baseline | 30-60% on the committed part | Lock-in to a size and region |
| Architecture: ARM nodes, smaller images, shared Gateways, same-zone routing | Steady percentage savings | Multi-arch builds, testing |

**Do not** remove memory limits or set requests far below usage to "save money": the scheduler then overcommits nodes,
and you pay in OOMKills and evictions. Keep memory request equal to the limit for most services and size from real
peaks.

## Simulation: slack and idle

```js run
const nodes = { count: 10, cpu: 8, pricePerHour: 0.40 };
const workloads = [
  { ns: "shop", requested: 30, used: 9 },
  { ns: "search", requested: 20, used: 15 },
  { ns: "batch", requested: 10, used: 8 },
];
const capacity = nodes.count * nodes.cpu;
const requested = workloads.reduce((s, w) => s + w.requested, 0);
const used = workloads.reduce((s, w) => s + w.used, 0);
const cost = nodes.count * nodes.pricePerHour * 730;
console.log(`capacity ${capacity} CPU, requested ${requested}, used ${used}`);
console.log(`idle (unrequested) ${capacity - requested} CPU = ${((capacity - requested) / capacity * 100).toFixed(0)}%`);
console.log(`slack (requested, unused) ${requested - used} CPU = ${((requested - used) / capacity * 100).toFixed(0)}%`);
console.log(`monthly cost $${cost.toFixed(0)}, of which used ${(used / capacity * 100).toFixed(0)}%`);
```

Only 40% of what you pay for does work. `shop` alone requests 21 CPU more than it uses.

## Exercise: rightsize

For each container, recommend a CPU request of `p95 * (1 + headroom)` rounded **up** to the next 50m, and a memory
request of `max * (1 + headroom)` rounded up to the next 64Mi (memory sizes from the peak, because running out of
memory kills the process, while CPU only throttles). Print the recommendation and the CPU saved per replica in
millicores (negative means "increase").

```js exercise id=rightsize
function recommend(c, headroom = 0.15) {
  // TODO: { cpu, mem, cpuSaved }
  return {};
}
const containers = [
  { name: "web", cpuReq: 1000, p95Cpu: 220, memReq: 1024, maxMem: 610 },
  { name: "api", cpuReq: 500, p95Cpu: 610, memReq: 1024, maxMem: 980 },
];
for (const c of containers) {
  const r = recommend(c);
  console.log(`${c.name}: cpu ${c.cpuReq}m -> ${r.cpu}m (saved ${r.cpuSaved}m), memory ${c.memReq}Mi -> ${r.mem}Mi`);
}
```

```text expect id=rightsize
web: cpu 1000m -> 300m (saved 700m), memory 1024Mi -> 704Mi
api: cpu 500m -> 750m (saved -250m), memory 1024Mi -> 1152Mi
```

```js solution id=rightsize
function recommend(c, headroom = 0.15) {
  const up = (v, step) => Math.ceil(v / step) * step;
  const cpu = up(c.p95Cpu * (1 + headroom), 50);
  const mem = up(c.maxMem * (1 + headroom), 64);
  return { cpu, mem, cpuSaved: c.cpuReq - cpu };
}
const containers = [
  { name: "web", cpuReq: 1000, p95Cpu: 220, memReq: 1024, maxMem: 610 },
  { name: "api", cpuReq: 500, p95Cpu: 610, memReq: 1024, maxMem: 980 },
];
for (const c of containers) {
  const r = recommend(c);
  console.log(`${c.name}: cpu ${c.cpuReq}m -> ${r.cpu}m (saved ${r.cpuSaved}m), memory ${c.memReq}Mi -> ${r.mem}Mi`);
}
```

`api` was **under**-requested: its p95 is above its request, so it lived on borrowed CPU and was the first to suffer
under contention. Rightsizing is not only cutting.

## Exercise: allocate the bill

Allocate a monthly cluster cost to namespaces. Each namespace is charged for `max(request, usage)` CPU (what it
reserved or actually consumed). The unallocated remainder is **idle**, shared out in proportion to each namespace's
charged CPU. Print each namespace's direct cost, idle share and total, rounded to whole dollars.

```js exercise id=cost-allocation
function allocate(totalCost, capacity, namespaces) {
  // TODO: return [{ ns, direct, idle, total }]
  return [];
}
const rows = allocate(2920, 80, [
  { ns: "shop", request: 30, usage: 9 },
  { ns: "search", request: 20, usage: 24 },
  { ns: "batch", request: 10, usage: 8 },
]);
rows.forEach(r => console.log(`${r.ns}: direct $${r.direct} + idle $${r.idle} = $${r.total}`));
```

```text expect id=cost-allocation
shop: direct $1095 + idle $274 = $1369
search: direct $876 + idle $219 = $1095
batch: direct $365 + idle $91 = $456
```

```js solution id=cost-allocation
function allocate(totalCost, capacity, namespaces) {
  const perCpu = totalCost / capacity;
  const charged = namespaces.map(n => ({ ns: n.ns, cpu: Math.max(n.request, n.usage) }));
  const chargedTotal = charged.reduce((s, c) => s + c.cpu, 0);
  const idleCost = (capacity - chargedTotal) * perCpu;
  return charged.map(c => {
    const direct = c.cpu * perCpu;
    const idle = idleCost * c.cpu / chargedTotal;
    return { ns: c.ns, direct: Math.round(direct), idle: Math.round(idle), total: Math.round(direct + idle) };
  });
}
const rows = allocate(2920, 80, [
  { ns: "shop", request: 30, usage: 9 },
  { ns: "search", request: 20, usage: 24 },
  { ns: "batch", request: 10, usage: 8 },
]);
rows.forEach(r => console.log(`${r.ns}: direct $${r.direct} + idle $${r.idle} = $${r.total}`));
```

This is roughly how OpenCost and Kubecost allocate: they also price memory, GPUs, storage and network, and let you
choose whether idle is shared or shown separately. Showing each team its cost, including the idle it causes, is what
makes rightsizing happen.

## Interview check

**Q: Our cluster costs keep growing but average CPU use is 15%. Where do you start?**
> Measure slack and idle. Compare requests with p95 usage per workload and rightsize the biggest gaps using VPA recommendations, then enable bin-packing and consolidation so nodes actually go away, autoscale replicas and nodes, move stateless and batch work to spot, and scale non-production down out of hours. Show teams their cost per namespace so the changes stick.

**Q: Why do requests, not usage, determine cost?**
> The scheduler places Pods by requests and autoscalers add or remove nodes by requests. A Pod requesting 2 CPU blocks 2 CPU on a node whether it uses them or not, so overstated requests buy idle nodes.

**Q: What are the risks of running production on spot instances?**
> Nodes can be reclaimed with short notice, so you need several replicas spread across instance types and zones, PDBs, graceful shutdown inside the notice window, an interruption handler (Karpenter or the provider's), and on-demand fallback for the baseline. Keep stateful and singleton workloads off spot.

**Q: Which non-compute costs do people miss on Kubernetes?**
> A cloud load balancer per LoadBalancer Service, cross-zone data transfer between Pods, NAT egress for image pulls and external calls, retained disks and snapshots, and observability volume. Shared Gateways, same-zone routing, registry mirrors and retention policies address them.

**Q: How do you allocate a shared cluster's cost to teams?**
> Label namespaces by team and cost centre, charge each for the larger of what it requests and what it uses, priced per CPU, GB and GPU hour, add storage and network, and either distribute idle capacity proportionally or report it separately. OpenCost or Kubecost implement this.
