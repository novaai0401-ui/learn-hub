---
title: Consumer groups and partition assignors
description: How a group splits partitions among members, and exactly how the range, round-robin, sticky and cooperative-sticky assignors decide.
minutes: 16
objectives:
  - Explain the one-partition-one-consumer rule inside a group
  - Compute range and round-robin assignments by hand
  - Explain why sticky assignment minimises movement on rebalance
---

## Explain it like I'm 10

A consumer group is a team of programs sharing the reading work of a topic. Each partition is given to exactly one member at a time. An assignor is the rule for deciding who gets which partitions.

Think of a class splitting 6 chapters of a book among 3 readers so each chapter is read by exactly one person. One rule gives each reader a neat block (chapters 1 and 2, 3 and 4, 5 and 6). Another deals chapters out like cards. A "sticky" rule, when a new reader joins, moves as few chapters as possible so people do not lose their place.

Tiny example: 6 partitions, 3 consumers, range assignor: A gets 0 and 1, B 2 and 3, C 4 and 5. A fourth consumer joins; sticky moves just one partition to it. A seventh consumer with only 6 partitions would sit idle.

Words to know:
- **Consumer group**: consumers with the same group id sharing a topic.
- **Member**: one consumer in the group.
- **Assignor**: the strategy that assigns partitions to members.
- **Range / round-robin**: blocks per topic / dealt out evenly.
- **Sticky / cooperative-sticky**: minimise movement / do it without stopping everyone.

## The group contract

* Consumers with the same `group.id` form a **group**. Each partition of the subscribed topics is assigned to **exactly one** member.
* More members than partitions: extras sit idle (hot standbys).
* Different groups are independent and each get every record.
* The **group coordinator** (a broker, chosen by hashing `group.id` onto a partition of `__consumer_offsets`) manages membership and stores commits.

In the classic protocol the coordinator picks a **group leader** (a consumer), sends it the member list and subscriptions, and that client runs the **assignor** named by `partition.assignment.strategy`. With the KIP-848 protocol (module 05/02) the broker computes assignments itself.

## The assignors

| Assignor | How | Weakness |
|---|---|---|
| `RangeAssignor` | Per topic: sort partitions and members; each gets a contiguous range, first `P % M` get one extra | Skews to the first members across many topics |
| `RoundRobinAssignor` | All partitions of all topics sorted, dealt round-robin across members | Reshuffles everything on change |
| `StickyAssignor` | Balanced like round-robin, but keeps previous owners where possible | Still eager (stop-the-world) |
| `CooperativeStickyAssignor` | Sticky + incremental cooperative protocol | Needs two rebalance rounds to move partitions |

Java default since 3.0: `[RangeAssignor, CooperativeStickyAssignor]`, meaning range is used, but the list allows a rolling upgrade to cooperative by removing range in a second bounce.

```js run
const topics = { orders: 3, payments: 3 };
const members = ["c1", "c2"];
function range(topics, members) {
  const out = Object.fromEntries(members.map(m => [m, []]));
  const ms = [...members].sort();
  for (const [t, n] of Object.entries(topics)) {
    const per = Math.floor(n / ms.length), extra = n % ms.length;
    let p = 0;
    ms.forEach((m, i) => { const take = per + (i < extra ? 1 : 0); for (let k = 0; k < take; k++) out[m].push(`${t}-${p++}`); });
  }
  return out;
}
function roundRobin(topics, members) {
  const out = Object.fromEntries(members.map(m => [m, []]));
  const ms = [...members].sort();
  const all = Object.entries(topics).sort().flatMap(([t, n]) => Array.from({ length: n }, (_, p) => `${t}-${p}`));
  all.forEach((tp, i) => out[ms[i % ms.length]].push(tp));
  return out;
}
console.log("range:", JSON.stringify(range(topics, members)));
console.log("roundRobin:", JSON.stringify(roundRobin(topics, members)));
```

Range gave `c1` four partitions and `c2` two, because each topic's odd partition goes to the first member. Round-robin balances 3/3.

## Sticky: minimise movement

When `c3` joins, round-robin recomputes from scratch and may move most partitions. Sticky keeps each member's existing partitions up to its fair share and only moves the surplus.

## Exercise: implement a sticky assignor

`sticky(partitions, members, previous)` must produce a balanced assignment (each member gets `floor(P/M)` or `ceil(P/M)`; members earlier in sorted order get the extra ones) while keeping as many previous owners as possible. Algorithm:

1. Compute quotas: sorted members, first `P % M` get `ceil`, rest `floor`.
2. For each member still present, keep its previous partitions (in their previous order) up to its quota.
3. Hand out the remaining partitions (sorted) to members below quota, in sorted member order.

Print the assignment and how many partitions moved.

```js exercise id=sticky-assign
function sticky(partitions, members, previous) {
  const out = {};
  // TODO
  return out;
}
const parts = ["t-0", "t-1", "t-2", "t-3", "t-4", "t-5"];
const prev = { c1: ["t-0", "t-2", "t-4"], c2: ["t-1", "t-3", "t-5"] };
const next = sticky(parts, ["c1", "c2", "c3"], prev);
console.log(JSON.stringify(next));
const moved = parts.filter(p => !Object.entries(prev).some(([m, ps]) => ps.includes(p) && (next[m] || []).includes(p))).length;
console.log(`moved: ${moved}`);
```

```text expect id=sticky-assign
{"c1":["t-0","t-2"],"c2":["t-1","t-3"],"c3":["t-4","t-5"]}
moved: 2
```

```js solution id=sticky-assign
function sticky(partitions, members, previous) {
  const ms = [...members].sort();
  const P = partitions.length, M = ms.length;
  const quota = Object.fromEntries(ms.map((m, i) => [m, Math.floor(P / M) + (i < P % M ? 1 : 0)]));
  const out = Object.fromEntries(ms.map(m => [m, []]));
  const taken = new Set();
  for (const m of ms) for (const p of previous[m] || []) {
    if (out[m].length < quota[m] && partitions.includes(p)) { out[m].push(p); taken.add(p); }
  }
  const free = [...partitions].sort().filter(p => !taken.has(p));
  for (const m of ms) while (out[m].length < quota[m]) out[m].push(free.shift());
  return out;
}
const parts = ["t-0", "t-1", "t-2", "t-3", "t-4", "t-5"];
const prev = { c1: ["t-0", "t-2", "t-4"], c2: ["t-1", "t-3", "t-5"] };
const next = sticky(parts, ["c1", "c2", "c3"], prev);
console.log(JSON.stringify(next));
const moved = parts.filter(p => !Object.entries(prev).some(([m, ps]) => ps.includes(p) && (next[m] || []).includes(p))).length;
console.log(`moved: ${moved}`);
```

Only 2 of 6 partitions moved. Round-robin from scratch would have given `c1: t-0,t-3`, `c2: t-1,t-4`, `c3: t-2,t-5`, moving 4. The real `StickyAssignor` uses a more elaborate balancing loop and also handles members subscribed to different topics, but the goal is identical.

## Interview check

**Q: What happens with 10 partitions and 12 consumers in one group?**
> 10 consumers get one partition each and 2 are idle. Partitions cap a group's parallelism. The idle ones take over on failure.

**Q: Why can RangeAssignor be unbalanced?**
> It assigns per topic, and the first members in sorted order get the extra partition of every topic. With many topics whose counts are not divisible by the member count, the first members get much more.

**Q: Who computes the assignment?**
> In the classic protocol, the group leader consumer runs the configured assignor client-side and sends the result via SyncGroup. In the KIP-848 consumer protocol (GA in 4.0), the group coordinator broker computes it with a server-side assignor (`uniform` or `range`).

**Q: What is the default assignor in the Java client?**
> `[RangeAssignor, CooperativeStickyAssignor]` since 3.0: range is used, and cooperative is listed so you can migrate with a rolling bounce.

**Q: Why does sticky assignment matter beyond performance?**
> Consumers with local state (caches, Kafka Streams state stores) keep their partitions, so less state must be rebuilt and less data is re-read after a rebalance.
