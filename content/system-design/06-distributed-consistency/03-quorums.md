---
title: Quorums - N, R and W
description: Dynamo-style quorum reads and writes, the R + W > N rule, sloppy quorums, hinted handoff, read repair and anti-entropy.
minutes: 14
objectives:
  - Explain why R + W > N makes reads see the latest acknowledged write
  - Simulate quorum reads with stale replicas and read repair
  - Explain why quorums alone are not linearizable
---

## Explain it like I'm 10

A quorum is "enough copies agreeing" before you count a write or trust a read. With several copies of data, you do not need all of them every time; you just need the writers and readers to overlap.

Think of three teachers keeping copies of the class score. To record a new score, at least 2 teachers must write it down. To read the score, you ask at least 2 teachers. Because 2 plus 2 is more than 3, any 2 you ask always include at least one teacher who heard the latest score.

Tiny example: N = 3 copies, W = 2, R = 2. One teacher is off sick, and both reading and writing still work. With W = 1 and R = 1, it is faster, but you might ask the one teacher who missed the update.

Words to know:
- **N**: the number of copies of each piece of data.
- **W**: how many copies must confirm a write.
- **R**: how many copies a read asks.
- **R + W > N**: the overlap rule that makes reads see the latest confirmed write.
- **Read repair**: fixing an out-of-date copy noticed during a read.
- **Hinted handoff**: another node holds a write temporarily for a copy that is down.
- **Anti-entropy**: a background job comparing copies and fixing differences.

Where the picture stops working: even with overlap, edge cases (failed partial writes, reads during a write) mean quorums alone are not the strongest "one copy" consistency.

## The rule

With **N** replicas, a write waits for **W** acks and a read queries **R** replicas. If `R + W > N`, every read set overlaps every write set in at least one replica, so a read sees the latest acknowledged write (given versions to choose the newest).

| N, R, W | Behaviour |
|---|---|
| 3, 2, 2 | balanced; tolerates 1 node down for both reads and writes |
| 3, 1, 3 | fast reads, writes fail if any replica is down |
| 3, 3, 1 | fast writes, reads need all replicas |
| 3, 1, 1 | eventual consistency, fastest, `R+W = 2 ≤ 3` |

```text
Cassandra (Sample) - consistency per request in cqlsh
cqlsh> CONSISTENCY QUORUM;
Consistency level set to QUORUM.
cqlsh> SELECT balance FROM accounts WHERE id = 42;
```

## Simulation: quorum read with read repair

```js run
// 3 replicas; one missed the last write. Read with R replicas, return newest version, repair stale ones.
const replicas = [
  { id: "r1", v: 2, val: "blue" },
  { id: "r2", v: 2, val: "blue" },
  { id: "r3", v: 1, val: "red" },   // stale (was down during write)
];
function quorumRead(order, R) {
  const asked = order.slice(0, R).map(i => replicas[i]);
  const newest = asked.reduce((a, b) => (b.v > a.v ? b : a));
  const repaired = [];
  for (const r of asked) if (r.v < newest.v) { r.v = newest.v; r.val = newest.val; repaired.push(r.id); }
  return { value: newest.val, repaired };
}
console.log("R=1 asking r3:", quorumRead([2], 1));
console.log("R=2 asking r3,r1:", quorumRead([2, 0], 2));
console.log("r3 now:", replicas[2]);
```

## Sloppy quorums, hinted handoff, anti-entropy

- **Sloppy quorum:** if home replicas are unreachable, write to other nodes that hold a **hint** and forward it later (**hinted handoff**). Improves write availability but breaks the overlap guarantee.
- **Read repair:** fix stale replicas seen during reads (above).
- **Anti-entropy:** background Merkle-tree comparison to repair replicas that are never read (Cassandra `nodetool repair`).

## Why quorums are not linearizable

Edge cases: a write that reached fewer than W replicas (failed to the client) can still be read by some readers and not others; concurrent read during a write can return new then old to two readers; LWW with skewed clocks drops writes. Linearizable reads need read repair to complete synchronously before returning, or consensus.

## Exercise: tolerance table

For N=5 and each (R, W), print whether reads see the latest write (`R+W>N`), and how many nodes may be down while reads still work (`N-R`) and writes still work (`N-W`).

```js exercise id=sd-quorum-table
const N = 5;
const combos = [[3, 3], [1, 5], [2, 2], [4, 2]];
for (const [R, W] of combos) {
  // TODO
  console.log(`R=${R} W=${W} strong=? readDown=? writeDown=?`);
}
```

```text expect id=sd-quorum-table
R=3 W=3 strong=true readDown=2 writeDown=2
R=1 W=5 strong=true readDown=4 writeDown=0
R=2 W=2 strong=false readDown=3 writeDown=3
R=4 W=2 strong=true readDown=1 writeDown=3
```

```js solution id=sd-quorum-table
const N = 5;
const combos = [[3, 3], [1, 5], [2, 2], [4, 2]];
for (const [R, W] of combos) {
  console.log(`R=${R} W=${W} strong=${R + W > N} readDown=${N - R} writeDown=${N - W}`);
}
```

## Exercise: does every read set overlap every write set?

Brute-force the guarantee: for N=4, enumerate all subsets of size W and R and print whether every pair intersects, for (R,W) = (2,2), (2,3), (1,4).

```js exercise id=sd-quorum-overlap
const N = 4;
function subsets(n, k) {
  const out = [];
  const rec = (start, cur) => { if (cur.length === k) { out.push(cur); return; } for (let i = start; i < n; i++) rec(i + 1, [...cur, i]); };
  rec(0, []); return out;
}
function alwaysOverlap(R, W) {
  // TODO
  return false;
}
for (const [R, W] of [[2, 2], [2, 3], [1, 4]]) console.log(R, W, alwaysOverlap(R, W));
```

```text expect id=sd-quorum-overlap
2 2 false
2 3 true
1 4 true
```

```js solution id=sd-quorum-overlap
const N = 4;
function subsets(n, k) {
  const out = [];
  const rec = (start, cur) => { if (cur.length === k) { out.push(cur); return; } for (let i = start; i < n; i++) rec(i + 1, [...cur, i]); };
  rec(0, []); return out;
}
function alwaysOverlap(R, W) {
  return subsets(N, R).every(r => subsets(N, W).every(w => r.some(x => w.includes(x))));
}
for (const [R, W] of [[2, 2], [2, 3], [1, 4]]) console.log(R, W, alwaysOverlap(R, W));
```

## Interview check

**Q: Why does R + W > N give fresh reads?**
> Any R-set and any W-set must share at least one replica, so the read contacts at least one replica holding the latest acknowledged write; versions (timestamps or vector clocks) pick it.

**Q: What does a sloppy quorum trade?**
> Write availability during failures for consistency: writes land on non-home nodes, so a strict R-set of home replicas may not see them until hinted handoff completes.

**Q: Why are quorum systems still not linearizable?**
> Partial failed writes, concurrent reads during writes, and LWW clock issues can produce non-linearizable histories. Linearizability needs synchronous read repair or a consensus protocol.

**Q: What is anti-entropy and why is it needed?**
> Background comparison of replicas (via Merkle trees) to repair divergence for data that is rarely read, since read repair only fixes what is read.

**Q: N=3, you need low-latency writes but strong reads. What settings?**
> W=1, R=3 satisfies R+W>N, but any replica down blocks reads. Usually QUORUM/QUORUM (2/2) is the practical balance; or LOCAL_QUORUM in multi-DC Cassandra to avoid cross-region latency.
