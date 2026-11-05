---
title: Affinity, taints, topology spread, priority and preemption
description: nodeSelector and node affinity, pod affinity and anti-affinity, taints and tolerations (NoSchedule, PreferNoSchedule, NoExecute), topologySpreadConstraints, PriorityClass and preemption.
minutes: 16
objectives:
  - Choose between nodeSelector, node affinity and taints/tolerations
  - Spread replicas across zones and nodes with anti-affinity or topology spread
  - Explain the three taint effects and tolerationSeconds
  - Explain priority, preemption and why system-critical classes exist
---

## Explain it like I'm 10

You can steer where Pods run. Affinity pulls Pods towards certain nodes or other Pods. Taints push Pods away from nodes unless they tolerate it. Topology spread keeps copies evenly spread. Priority decides who gets space when the cluster is full.

Think of a lunch hall. Affinity: "I want to sit near the window" or "near my friend". Anti-affinity: "not at the same table as my brother". A taint is a "reserved for teachers" sign; only people with a pass (toleration) sit there. Spread: classes split evenly across tables. Priority: if the hall is full, a teacher may ask a pupil to move.

Tiny example: 3 web Pods with anti-affinity on hostname land on 3 different nodes. A GPU node has taint "gpu=true:NoSchedule"; only Pods tolerating it go there. topologySpreadConstraints with maxSkew 1 across 3 zones keeps the zone counts within 1 of each other. A high-priority Pod can preempt lower ones.

Words to know:
- **nodeSelector / node affinity**: simple / rich rules for choosing nodes.
- **Pod affinity / anti-affinity**: run near / away from other Pods.
- **Taint / toleration**: repel Pods / allow a Pod despite the taint.
- **NoSchedule / PreferNoSchedule / NoExecute**: block / avoid / also evict.
- **topologySpreadConstraints / maxSkew**: even spreading / allowed imbalance.
- **PriorityClass / preemption**: Pod importance / evicting lower-priority Pods.

## Attract vs repel

* **nodeSelector / node affinity**: the *Pod* says "I want nodes like X" (attraction).
* **Taints / tolerations**: the *node* says "keep away unless you tolerate me" (repulsion). A toleration permits but
  does not attract. To **dedicate** nodes you need both: a taint to keep others off, and affinity to pull the
  workload on.

```yaml
spec:
  nodeSelector: { kubernetes.io/arch: amd64 }
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        nodeSelectorTerms:                          # terms are ORed; expressions inside a term are ANDed
          - matchExpressions:
              - { key: topology.kubernetes.io/zone, operator: In, values: [eu-west-1a, eu-west-1b] }
      preferredDuringSchedulingIgnoredDuringExecution:
        - weight: 50
          preference:
            matchExpressions: [{ key: node.kubernetes.io/instance-type, operator: In, values: [m6i.large] }]
    podAntiAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        - labelSelector: { matchLabels: { app: web } }
          topologyKey: kubernetes.io/hostname        # at most one web Pod per node
  tolerations:
    - { key: dedicated, operator: Equal, value: frontend, effect: NoSchedule }
```

"IgnoredDuringExecution" means that a label change after scheduling does not evict running Pods.

## Taints

```bash
kubectl taint nodes node-7 dedicated=frontend:NoSchedule
kubectl taint nodes node-7 dedicated=frontend:NoSchedule-     # remove
kubectl cordon node-7      # adds node.kubernetes.io/unschedulable:NoSchedule
kubectl drain node-7 --ignore-daemonsets --delete-emptydir-data   # cordon + evict (respects PDBs)
```

| Effect | New Pods | Running Pods |
|---|---|---|
| `NoSchedule` | Not scheduled unless tolerated | Unaffected |
| `PreferNoSchedule` | Avoided if possible (score) | Unaffected |
| `NoExecute` | Not scheduled | **Evicted** unless tolerated. `tolerationSeconds` delays the eviction |

The node lifecycle controller taints unhealthy nodes with `node.kubernetes.io/not-ready` and `unreachable`
(`NoExecute`). Pods get default tolerations for 300 s, which is why Pods on a dead node are evicted after about 5
minutes. Lower it per workload for faster failover.

## Topology spread

Anti-affinity is all or nothing and gets expensive at scale. `topologySpreadConstraints` bound the **skew**:

```yaml
topologySpreadConstraints:
  - maxSkew: 1
    topologyKey: topology.kubernetes.io/zone
    whenUnsatisfiable: DoNotSchedule      # or ScheduleAnyway (score only)
    labelSelector: { matchLabels: { app: web } }
    minDomains: 3                          # GA 1.30
```

Skew = (Pods in this domain) - (minimum Pods in any eligible domain). The scheduler only places a Pod where the skew
after placement is `<= maxSkew`. Spreading applies at scheduling time only. The descheduler rebalances later.

## Priority and preemption

```yaml
apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata: { name: business-critical }
value: 100000
preemptionPolicy: PreemptLowerPriority   # or Never
globalDefault: false
```

If a high-priority Pod cannot be scheduled, the scheduler finds a node where **evicting lower-priority Pods** would
make it fit, and gracefully deletes them. PDBs are respected on a best-effort basis only. `system-cluster-critical` and
`system-node-critical` (about 2 billion) protect CoreDNS, CNI and similar components. Restrict who may use high classes
with ResourceQuota scopes.

## Simulation: topology spread

**Simplification:** only one constraint, `DoNotSchedule`, and every zone is eligible.

```js run
function spreadOK(counts, zone, maxSkew) {
  const after = { ...counts, [zone]: counts[zone] + 1 };
  const min = Math.min(...Object.values(after));
  return after[zone] - min <= maxSkew;
}
let counts = { a: 0, b: 0, c: 0 };
const order = ["a", "a", "a", "b", "c", "a", "b"];   // scheduler's preferred zone for each new replica
for (const z of order) {
  const zone = spreadOK(counts, z, 1) ? z : Object.keys(counts).find(k => spreadOK(counts, k, 1));
  counts[zone]++;
  console.log(`wanted ${z} -> placed in ${zone}`, JSON.stringify(counts));
}
```

## Exercise: does the Pod tolerate the node?

Implement the real toleration matching. A toleration matches a taint if the keys match (an empty key with `Exists`
matches every key), the operator is `Exists` or the values are equal (`Equal` is the default), and the effect matches
(an empty effect matches all effects). Return `"schedulable"`, `"blocked by <key>"` (for an untolerated NoSchedule or
NoExecute taint) or `"evict after <n>s"` (NoExecute tolerated with `tolerationSeconds`).

```js exercise id=tolerations
function matches(tol, taint) { /* TODO */ return false; }
function check(taints, tolerations) {
  // TODO
  return "schedulable";
}
const taints = [{ key: "dedicated", value: "frontend", effect: "NoSchedule" },
                { key: "node.kubernetes.io/unreachable", effect: "NoExecute" }];
console.log(check(taints, []));
console.log(check(taints, [{ key: "dedicated", value: "frontend", effect: "NoSchedule" }]));
console.log(check(taints, [{ key: "dedicated", operator: "Exists" },
  { key: "node.kubernetes.io/unreachable", operator: "Exists", effect: "NoExecute", tolerationSeconds: 30 }]));
console.log(check(taints, [{ operator: "Exists" }]));
console.log(check([{ key: "spot", value: "true", effect: "PreferNoSchedule" }], []));
```

```text expect id=tolerations
blocked by dedicated
blocked by node.kubernetes.io/unreachable
evict after 30s
schedulable
schedulable
```

```js solution id=tolerations
function matches(tol, taint) {
  const op = tol.operator ?? "Equal";
  const keyOk = (!tol.key && op === "Exists") || tol.key === taint.key;
  const valOk = op === "Exists" || tol.value === taint.value;
  const effOk = !tol.effect || tol.effect === taint.effect;
  return keyOk && valOk && effOk;
}
function check(taints, tolerations) {
  let evict = null;
  for (const t of taints) {
    if (t.effect === "PreferNoSchedule") continue;
    const tol = tolerations.find(x => matches(x, t));
    if (!tol) return `blocked by ${t.key}`;
    if (t.effect === "NoExecute" && tol.tolerationSeconds !== undefined) evict = tol.tolerationSeconds;
  }
  return evict !== null ? `evict after ${evict}s` : "schedulable";
}
const taints = [{ key: "dedicated", value: "frontend", effect: "NoSchedule" },
                { key: "node.kubernetes.io/unreachable", effect: "NoExecute" }];
console.log(check(taints, []));
console.log(check(taints, [{ key: "dedicated", value: "frontend", effect: "NoSchedule" }]));
console.log(check(taints, [{ key: "dedicated", operator: "Exists" },
  { key: "node.kubernetes.io/unreachable", operator: "Exists", effect: "NoExecute", tolerationSeconds: 30 }]));
console.log(check(taints, [{ operator: "Exists" }]));
console.log(check([{ key: "spot", value: "true", effect: "PreferNoSchedule" }], []));
```

## Interview check

**Q: Taints/tolerations vs node affinity?**
> Taints repel: nodes keep Pods away unless the Pods tolerate them. Affinity attracts: Pods choose nodes. A toleration alone does not place a Pod on the tainted node. Dedicated node pools need a taint plus a matching affinity or nodeSelector.

**Q: How do you make sure 3 replicas never share a zone failure?**
> Use `topologySpreadConstraints` on `topology.kubernetes.io/zone` with `maxSkew: 1` and `DoNotSchedule` (plus `minDomains`). Or use required pod anti-affinity on the zone key, which blocks a fourth replica in 3 zones. Add a PDB for voluntary disruptions.

**Q: What is NoExecute and why do Pods on a dead node take about 5 minutes to move?**
> NoExecute evicts running Pods that do not tolerate the taint. Unreachable and not-ready nodes get NoExecute taints, and Pods carry default tolerations with `tolerationSeconds: 300`. Lower it for faster failover, at the cost of flapping on short network blips.

**Q: What does preemption do, and what are the risks?**
> When a high-priority Pod is unschedulable, the scheduler evicts lower-priority Pods on a node to make room. The risks are evicting important workloads if classes are misused, and PDBs only being honoured best-effort. Gate PriorityClass usage with quota scopes, and use `preemptionPolicy: Never` for "high priority in queue but do not evict".

**Q: Why might required pod anti-affinity hurt at scale?**
> It is expensive to evaluate (O(Pods x nodes)) and it is hard: with more replicas than nodes or zones, the extra Pods stay Pending forever. Topology spread with `maxSkew` is cheaper and degrades gracefully with `ScheduleAnyway`.
