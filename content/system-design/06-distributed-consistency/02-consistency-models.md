---
title: Consistency models
description: Linearizability, sequential, causal, read-your-writes, monotonic reads and eventual consistency, with vector clocks and CRDT basics.
minutes: 15
objectives:
  - Order the main consistency models from strongest to weakest
  - Detect concurrent writes with vector clocks
  - Choose session guarantees for user-facing features
---

## Explain it like I'm 10

A consistency model is a promise about what you will see when you read data that lives in several copies. Some promises are strong (always the newest), some are weak (it will catch up eventually), and there are useful ones in between.

Think of a class group chat. The strongest promise is that everyone sees every message in the same order the instant it is sent. A gentler one is "you always see your own messages" (read-your-writes). Another is "a reply never shows up before the question it answers" (causal). The weakest is "everyone will see everything sooner or later" (eventual).

Tiny example: Ali and Ben both edit a note while offline. Ali's copy has counts Ali:2, Ben:1 and Ben's has Ali:1, Ben:2. Neither is ahead on both, so the edits happened at the same time and must be merged.

Words to know:
- **Consistency model**: the rule for which versions of data reads may return.
- **Eventual consistency**: copies agree eventually if writes stop.
- **Causal consistency**: things that depend on each other are seen in order.
- **Read-your-writes**: you always see your own changes.
- **Monotonic reads**: you never see data go back in time.
- **Vector clock**: a small set of counters, one per machine, used to tell order from same-time edits.
- **CRDT**: a data type designed so copies can be merged automatically with no conflicts.

## The ladder

```text
strongest
  linearizable      single-copy illusion, respects real time (etcd, Spanner)
  sequential        one global order consistent with each client's order, not real time
  causal            causally related ops seen in order; concurrent ops may differ
  session guarantees: read-your-writes, monotonic reads, monotonic writes, writes-follow-reads
  eventual          replicas converge if writes stop; no ordering promises
weakest
```

Note: **ACID "C"** (invariants) is a different idea from distributed consistency. **Serializability** is about transactions (isolation); linearizability is about single objects in real time. Strict serializability = both (Spanner).

## Session guarantees in products

| Guarantee | Broken looks like | Typical fix |
|---|---|---|
| Read-your-writes | "I posted a comment and it vanished" | read own data from leader / sticky session |
| Monotonic reads | refreshing shows newer then older data | pin user to a replica |
| Causal | reply visible before the message it answers | carry dependencies (vector clocks, LSNs) |

## Detecting concurrency: vector clocks

Each replica keeps a counter per node. Compare two clocks: if every entry of A ≤ B, A happened-before B; if neither dominates, they are **concurrent** and must be merged or resolved.

```js run
const compare = (a, b) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  let le = true, ge = true;
  for (const k of keys) { const x = a[k] || 0, y = b[k] || 0; if (x > y) le = false; if (x < y) ge = false; }
  return le && ge ? "equal" : le ? "before" : ge ? "after" : "concurrent";
};
console.log(compare({ A: 1 }, { A: 2 }));
console.log(compare({ A: 2, B: 1 }, { A: 1, B: 1 }));
console.log(compare({ A: 2, B: 0 }, { A: 1, B: 1 }));
```

## CRDTs

Conflict-free replicated data types merge concurrent updates deterministically without coordination: G-Counter (per-node counts, merge = max), PN-Counter, OR-Set, LWW-register, and sequence CRDTs used in collaborative editors (Yjs, Automerge). They give **strong eventual consistency**: replicas that received the same updates are in the same state.

```js run
// G-Counter: each node increments only its own slot; merge takes the max per slot.
const inc = (c, node) => ({ ...c, [node]: (c[node] || 0) + 1 });
const merge = (a, b) => { const r = { ...a }; for (const k in b) r[k] = Math.max(r[k] || 0, b[k]); return r; };
const value = c => Object.values(c).reduce((s, x) => s + x, 0);
let a = {}, b = {};
a = inc(a, "A"); a = inc(a, "A"); b = inc(b, "B");  // concurrent increments
console.log(value(merge(a, b)), value(merge(b, a)), value(merge(merge(a, b), b))); // commutative, idempotent
```

## Exercise: merge vector clocks and pick siblings

Given versions with vector clocks, keep only those not dominated by another (the "siblings" a Dynamo-style store returns to the client). Print the surviving values sorted.

```js exercise id=sd-siblings
const versions = [
  { v: "cart[a]", clock: { A: 1 } },
  { v: "cart[a,b]", clock: { A: 2 } },
  { v: "cart[a,c]", clock: { A: 1, B: 1 } },
  { v: "cart[a,b,d]", clock: { A: 3 } },
];
function dominates(x, y) {
  // TODO true if x >= y everywhere and x != y
  return false;
}
const siblings = versions.filter(a => !versions.some(b => dominates(b.clock, a.clock)));
console.log(siblings.map(s => s.v).sort());
```

```text expect id=sd-siblings
[
  "cart[a,b,d]",
  "cart[a,c]"
]
```

```js solution id=sd-siblings
const versions = [
  { v: "cart[a]", clock: { A: 1 } },
  { v: "cart[a,b]", clock: { A: 2 } },
  { v: "cart[a,c]", clock: { A: 1, B: 1 } },
  { v: "cart[a,b,d]", clock: { A: 3 } },
];
function dominates(x, y) {
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  let strictly = false;
  for (const k of keys) {
    const a = x[k] || 0, b = y[k] || 0;
    if (a < b) return false;
    if (a > b) strictly = true;
  }
  return strictly;
}
const siblings = versions.filter(a => !versions.some(b => dominates(b.clock, a.clock)));
console.log(siblings.map(s => s.v).sort());
```

## Interview check

**Q: Linearizability vs serializability?**
> Linearizability: single-object operations appear atomic and in real-time order. Serializability: transactions appear to run in some serial order, not necessarily real-time. Strict serializability combines them.

**Q: Why not use last-write-wins everywhere?**
> LWW silently drops concurrent writes, and relies on clocks that skew. Fine for caches or presence; wrong for carts, counters or documents, where you want CRDTs or explicit merge.

**Q: What does eventual consistency actually promise?**
> Only that if writes stop, replicas converge eventually. No bound on time and no ordering, so applications usually need session guarantees on top.

**Q: How would you provide causal consistency for comments?**
> Attach the dependency (parent comment id / version) and have readers or replicas delay showing an item until its dependencies are visible, or route both reads to the same up-to-date replica.

**Q: What do CRDTs require?**
> Merge must be commutative, associative and idempotent (a join semilattice), so order and duplication of delivery do not matter. Costs are metadata growth (tombstones, per-node state).
