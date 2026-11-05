---
title: StatefulSets
description: Stable network identity and storage, the headless Service, ordered and parallel pod management, partitioned rolling updates, and PVC retention.
minutes: 13
objectives:
  - List the three guarantees of a StatefulSet that a Deployment lacks
  - Wire a StatefulSet to a headless Service and predict Pod DNS names
  - Explain OrderedReady vs Parallel and partitioned updates
  - Know what happens to PVCs on scale-down and deletion
---

## Explain it like I'm 10

A StatefulSet runs apps that need a stable identity and their own lasting storage, like databases. Each Pod gets a fixed name, a fixed network address and its own disk that stays with it, even when the Pod is replaced.

Think of assigned lockers at school. Pupil 0 always has locker 0, pupil 1 locker 1. If pupil 1 is off sick and a substitute takes their place, the substitute is still called "pupil 1" and uses locker 1 with the same contents. A Deployment is more like shared coat hooks: any coat, any hook.

Tiny example: StatefulSet "db" with 3 replicas creates db-0, db-1, db-2, started one at a time in order. A headless Service gives each a DNS name like db-1.db.default.svc. Each has its own disk data-db-1. With partition 2 during an update, only db-2 gets the new version first.

Words to know:
- **StatefulSet**: a controller for Pods with stable identity and storage.
- **Stable network identity**: fixed Pod names and DNS names.
- **Headless Service**: a Service with no single IP, giving per-Pod DNS.
- **volumeClaimTemplates**: a template creating one disk per Pod.
- **OrderedReady / Parallel**: start in order / all at once.
- **Partition**: only Pods with an index at or above this number are updated.
- **PVC retention policy**: whether disks are kept or deleted when Pods go.

## What you get

| Guarantee | Meaning |
|---|---|
| **Stable identity** | Pods are `<sts>-0`, `<sts>-1`... and keep the name when rescheduled |
| **Stable network** | With a headless Service: `<pod>.<svc>.<ns>.svc.cluster.local` resolves to that Pod |
| **Stable storage** | `volumeClaimTemplates` create one PVC per ordinal (`data-db-0`), re-attached to the same ordinal |
| **Ordering** | Default `OrderedReady`: create 0, 1, 2 (each Ready first), and delete in reverse |

```yaml
apiVersion: v1
kind: Service
metadata: { name: pg }
spec:
  clusterIP: None              # headless: DNS returns Pod IPs, no virtual IP
  selector: { app: pg }
  ports: [{ port: 5432 }]
---
apiVersion: apps/v1
kind: StatefulSet
metadata: { name: pg }
spec:
  serviceName: pg              # the governing headless Service
  replicas: 3
  podManagementPolicy: OrderedReady   # or Parallel
  updateStrategy:
    type: RollingUpdate
    rollingUpdate: { partition: 0 }   # only ordinals >= partition get the new template
  persistentVolumeClaimRetentionPolicy:   # GA in 1.32
    whenDeleted: Retain
    whenScaled: Retain
  selector: { matchLabels: { app: pg } }
  template:
    metadata: { labels: { app: pg } }
    spec:
      containers:
        - name: pg
          image: postgres:16
          volumeMounts: [{ name: data, mountPath: /var/lib/postgresql/data }]
  volumeClaimTemplates:
    - metadata: { name: data }
      spec:
        accessModes: [ReadWriteOnce]
        storageClassName: fast-ssd
        resources: { requests: { storage: 20Gi } }
```

## Updates

The rolling update goes **from the highest ordinal down**, one Pod at a time, waiting for each to be Ready.
`partition: N` updates only ordinals `>= N`: a built-in canary. Lower it step by step. `OnDelete` updates a Pod only
when you delete it (manual control for databases). `rollingUpdate.maxUnavailable` (absolute or percentage, default 1,
cannot be 0) lets the update take down several Pods at once. It arrived as alpha in 1.24 behind the
`MaxUnavailableStatefulSet` gate and became **beta and on by default in 1.35**. The API docs warn it may not take
effect with `podManagementPolicy: OrderedReady`, so pair it with `Parallel`. Storage pitfalls of StatefulSets
(immutable `volumeClaimTemplates`, retention policies, renames) are in
[StatefulSet storage and data-loss pitfalls](/learn/kubernetes/06-config-and-storage/04-statefulset-storage-and-data-loss).

## What StatefulSets do not do

They do not make an app clustered. Replication, leader election and failover are the **application's or operator's**
job (Patroni, CloudNativePG, Strimzi for Kafka). PVCs are **retained** by default on scale-down and deletion, which is
safe but leaks storage. A Pod on a dead node is **not** replaced automatically until the node is confirmed gone,
because two `pg-0`s must never run at once.

## Simulation: names, DNS and partitioned update

```js run
function plan(sts, ns, newImage) {
  const pods = [...Array(sts.replicas).keys()].map(i => ({
    pod: `${sts.name}-${i}`,
    dns: `${sts.name}-${i}.${sts.serviceName}.${ns}.svc.cluster.local`,
    pvc: `data-${sts.name}-${i}`,
    image: i >= sts.partition ? newImage : sts.image,
  }));
  return pods;
}
const sts = { name: "pg", serviceName: "pg", replicas: 3, partition: 2, image: "postgres:16.3" };
plan(sts, "db", "postgres:16.4").forEach(p => console.log(`${p.pod}  ${p.image}  ${p.dns}  ${p.pvc}`));
```

## Exercise: update order

Return the order in which a `RollingUpdate` StatefulSet updates Pods for a given `replicas` and `partition`
(highest ordinal first, only ordinals `>= partition`). Also return the creation order for `OrderedReady`.

```js exercise id=sts-order
function updateOrder(name, replicas, partition) { /* TODO */ return []; }
function createOrder(name, replicas) { /* TODO */ return []; }
console.log(createOrder("kafka", 3).join(" -> "));
console.log(updateOrder("kafka", 5, 0).join(" -> "));
console.log(updateOrder("kafka", 5, 3).join(" -> "));
```

```text expect id=sts-order
kafka-0 -> kafka-1 -> kafka-2
kafka-4 -> kafka-3 -> kafka-2 -> kafka-1 -> kafka-0
kafka-4 -> kafka-3
```

```js solution id=sts-order
function updateOrder(name, replicas, partition) {
  const out = [];
  for (let i = replicas - 1; i >= partition; i--) out.push(`${name}-${i}`);
  return out;
}
function createOrder(name, replicas) { return [...Array(replicas).keys()].map(i => `${name}-${i}`); }
console.log(createOrder("kafka", 3).join(" -> "));
console.log(updateOrder("kafka", 5, 0).join(" -> "));
console.log(updateOrder("kafka", 5, 3).join(" -> "));
```

## Interview check

**Q: StatefulSet vs Deployment: when and why?**
> Use a StatefulSet when each replica needs a stable identity or its own persistent volume: databases, Kafka, ZooKeeper, Elasticsearch. Use a Deployment for interchangeable stateless replicas such as web front ends and APIs.

**Q: Why does a StatefulSet need a headless Service?**
> To give each Pod a stable DNS record (`pg-0.pg.ns.svc`), so peers and clients can address a specific member. A normal ClusterIP would load-balance across them.

**Q: What happens to the PVCs when you scale a StatefulSet from 3 to 1?**
> By default they are retained. `data-pg-1` and `data-pg-2` stay, and are re-attached if you scale back up. `persistentVolumeClaimRetentionPolicy` (GA 1.32) can delete them instead.

**Q: How do you canary a new database image on a StatefulSet?**
> Set `rollingUpdate.partition` to `replicas-1`, so only the highest ordinal updates. Verify, then lower the partition. Or use `OnDelete` and roll Pods by hand.

**Q: The node running `pg-0` dies. Is `pg-0` recreated elsewhere immediately?**
> No. The StatefulSet controller will not create a second `pg-0` while the old one might still be running. It waits until the Pod is actually deleted, which happens when the node is removed, force-deleted, or marked with the `out-of-service` taint. This is at-most-one semantics.
