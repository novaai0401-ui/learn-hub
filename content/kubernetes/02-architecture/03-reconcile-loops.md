---
title: The declarative model and reconcile loops
description: Level-triggered control loops, watches and informers, ownerReferences and garbage collection, resourceVersion conflicts, and a ReplicaSet reconcile loop in JS.
minutes: 15
objectives:
  - Explain level-triggered vs edge-triggered reconciliation and why K8s chose level
  - Describe informers, work queues and resync
  - Explain ownerReferences, cascading deletion and finalizers
  - Implement a ReplicaSet reconcile loop with adoption and deletion ranking
---

## Explain it like I'm 10

Kubernetes works through control loops: small programs that keep comparing what you asked for with what really exists, and act to close the gap. They also track which objects own which, so cleaning up a parent cleans up its children.

Think of a thermostat. You set 21 degrees. It keeps checking the room and turns the heater on or off. It does not need to know why the room got cold; it just looks at the current temperature. That is "level-triggered".

Tiny example: a ReplicaSet wants 3 Pods and sees 2. It creates 1. Someone deletes 1; it creates another. If you delete the ReplicaSet, its Pods have an ownerReference pointing to it, so the garbage collector deletes them too. If two controllers update the same object at once, the second gets a conflict because the resourceVersion has changed, and must retry with fresh data.

Words to know:
- **Control loop / controller**: code that reconciles desired and actual state.
- **Level-triggered**: acting on current state, not individual events.
- **Watch / informer**: a stream of changes / a cached, watched copy of objects.
- **ownerReference**: a link from a child object to its owner.
- **Garbage collection**: deleting children whose owner is gone.
- **resourceVersion**: a version number used to detect conflicting updates.

## Control loops

Every controller is the same loop:

```text
   watch (informer cache) ---> enqueue key "ns/name" ---> reconcile(key):
                                                            read desired (spec)
                                                            read observed (cache)
                                                            act to close the gap
                                                            write status
                                                            requeue on error (with back-off)
```

* **Level-triggered:** reconcile looks at the *current* state, not at the event that woke it. If events are missed or
  merged, the next reconcile still converges. That is why controllers are robust to restarts.
* **Informers** keep a local cache fed by a `LIST` and then a `WATCH` from a `resourceVersion`. Controllers read the cache,
  not the API server, so reads are cheap.
* **Optimistic concurrency:** every object has a `resourceVersion`. An update with a stale one fails with **409
  Conflict**. The controller re-reads and retries. There are no locks.

## Ownership and garbage collection

A ReplicaSet's Pods carry:

```yaml
metadata:
  ownerReferences:
    - apiVersion: apps/v1
      kind: ReplicaSet
      name: web-7d9f8c6b5
      uid: 3f1c...
      controller: true
      blockOwnerDeletion: true
```

* Deleting the owner **cascades**: `--cascade=background` (default), `foreground` (children first, owner waits),
  or `orphan` (children kept).
* **Adoption:** a ReplicaSet adopts matching Pods that have no controller owner. **Orphans** with matching labels get
  counted. This is why overlapping selectors are dangerous.
* **Finalizers** (`metadata.finalizers`) block actual deletion until a controller removes them. That is how PVC
  protection and cloud load-balancer cleanup work. A stuck `Terminating` namespace usually means a finalizer whose
  controller is gone.

## Simulation: ReplicaSet reconcile

What the real controller does: count active Pods that match the selector (it ignores Pods being deleted and terminal
ones), adopt orphans, create the shortfall, or delete the surplus. When deleting it prefers, in order: **unscheduled
before scheduled, Pending before Running, not-ready before ready**, then newer before older. **Simplifications:** no
slow-start batching (the real controller creates in batches of 1, 2, 4...), and a reduced ranking.

```js run
function matches(sel, labels) { return Object.entries(sel).every(([k, v]) => labels[k] === v); }

function rank(p) { // lower = delete first
  return [p.node ? 1 : 0, p.phase === "Running" ? 1 : 0, p.ready ? 1 : 0, -p.age];
}
function cmp(a, b) { const ra = rank(a), rb = rank(b); for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i]; return 0; }

function reconcile(rs, pods) {
  const actions = [];
  const mine = pods.filter(p => !p.deleting && matches(rs.selector, p.labels) && (!p.owner || p.owner === rs.name));
  for (const p of mine) if (!p.owner) { p.owner = rs.name; actions.push(`adopt ${p.name}`); }
  const diff = rs.replicas - mine.length;
  if (diff > 0) for (let i = 0; i < diff; i++) actions.push(`create ${rs.name}-new${i}`);
  if (diff < 0) mine.sort(cmp).slice(0, -diff).forEach(p => actions.push(`delete ${p.name}`));
  return actions;
}

const rs = { name: "web", replicas: 2, selector: { app: "web" } };
const pods = [
  { name: "a", labels: { app: "web" }, owner: "web", node: "n1", phase: "Running", ready: true, age: 100 },
  { name: "b", labels: { app: "web" }, owner: "web", node: "n2", phase: "Running", ready: false, age: 50 },
  { name: "c", labels: { app: "web" }, node: null, phase: "Pending", ready: false, age: 5 },
  { name: "d", labels: { app: "web" }, owner: "web", node: "n1", phase: "Running", ready: true, age: 10 },
  { name: "e", labels: { app: "db" }, node: "n1", phase: "Running", ready: true, age: 300 },
];
console.log(reconcile(rs, pods));
```

`c` was an orphan and got adopted. Then 4 > 2, so the unscheduled `c` and the not-ready `b` go first.

## Exercise: converge in a loop

Run reconcile repeatedly against a world that changes: start with 0 Pods for `replicas: 3`, simulate that a node
crash deletes one Pod after the first pass, then scale to 1. Implement `step(rs, pods)` that returns the new pod list
(created Pods are Running, ready, age 0) and print the Pod count after each phase.

```js exercise id=rs-converge
function step(rs, pods) {
  // TODO: create Pods named `${rs.name}-${counter}` if short; delete the youngest if surplus
  return pods;
}
let n = 0;
const rs = { name: "web", replicas: 3 };
let pods = [];
pods = step(rs, pods); console.log("after create:", pods.map(p => p.name).join(","));
pods = pods.filter(p => p.name !== "web-1"); // node crash
pods = step(rs, pods); console.log("after heal:", pods.map(p => p.name).join(","));
rs.replicas = 1;
pods = step(rs, pods); console.log("after scale:", pods.map(p => p.name).join(","));
```

```text expect id=rs-converge
after create: web-0,web-1,web-2
after heal: web-0,web-2,web-3
after scale: web-2
```

```js solution id=rs-converge
function step(rs, pods) {
  pods = pods.map(p => ({ ...p, age: p.age + 1 }));
  while (pods.length < rs.replicas) pods.push({ name: `${rs.name}-${n++}`, age: 0 });
  if (pods.length > rs.replicas) {
    pods.sort((a, b) => a.age - b.age);           // youngest first
    pods = pods.slice(pods.length - rs.replicas);  // keep the oldest
    pods.sort((a, b) => a.name.localeCompare(b.name));
  }
  return pods;
}
let n = 0;
const rs = { name: "web", replicas: 3 };
let pods = [];
pods = step(rs, pods); console.log("after create:", pods.map(p => p.name).join(","));
pods = pods.filter(p => p.name !== "web-1"); // node crash
pods = step(rs, pods); console.log("after heal:", pods.map(p => p.name).join(","));
rs.replicas = 1;
pods = step(rs, pods); console.log("after scale:", pods.map(p => p.name).join(","));
```

## Interview check

**Q: Level-triggered vs edge-triggered: why does it matter?**
> An edge-triggered system reacts to events, so a missed event means permanent drift. A level-triggered one reacts to current state, so any wake-up converges. That makes controllers safe across restarts, dropped watches and merged events.

**Q: How do two controllers avoid clobbering each other's writes?**
> Through optimistic concurrency on `resourceVersion`. A stale update gets 409 Conflict, and the controller re-reads and retries. Server-side apply adds per-field ownership on top.

**Q: You delete a Deployment with `--cascade=orphan`. What happens?**
> The Deployment goes away, but its ReplicaSets and Pods keep running without an owner. A new Deployment with a matching selector would adopt them.

**Q: A namespace is stuck in Terminating. Why?**
> Some object in it, or the namespace itself, has a finalizer that no controller is removing. A common cause is an uninstalled operator or an unavailable aggregated API. Find it with `kubectl api-resources --verbs=list --namespaced` and `get -n ns`. Remove the finalizer only once you understand what cleanup you are skipping.

**Q: Which Pods does a ReplicaSet delete first on scale-down?**
> Unscheduled before scheduled, Pending before Running, not-ready before ready. Then it considers pod-deletion-cost and spreading across nodes, and prefers newer Pods over older ones.
