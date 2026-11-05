---
title: CAP and PACELC
description: What CAP actually says, why "pick two" is misleading, and how PACELC adds the latency-consistency trade-off of normal operation.
minutes: 13
objectives:
  - State CAP precisely, including the definitions of C and A it uses
  - Classify systems with PACELC (PA/EL, PC/EC and mixes)
  - Reason about what your design does during a partition
---

## Explain it like I'm 10

CAP is a rule about copies of data on different machines. If the network between them breaks, each machine must choose: keep answering with what it has (and maybe be out of date), or refuse to answer until it can be sure. PACELC adds that even on a normal day, being perfectly up to date costs extra waiting.

Picture two shops of the same bakery sharing one cake count by phone. The phone line goes dead. A customer asks shop B for the last cake. Shop B can sell it (available, but shop A might sell it too) or say "sorry, I cannot check right now" (consistent, but unhelpful). On a normal day, phoning before every sale is safe but slower.

Tiny example: three replicas, the network splits them 2 and 1. A system needing a majority of 2 keeps writing on the side with 2 and refuses writes on the lonely side.

Words to know:
- **Partition**: a network break that splits machines into groups that cannot talk.
- **Consistency (in CAP)**: every read sees the latest write, as if there were one copy.
- **Availability (in CAP)**: every working machine still answers.
- **CP / AP**: choosing consistency / availability during a partition.
- **PACELC**: during a Partition choose A or C; Else choose Latency or Consistency.
- **Linearizability**: the strongest "one copy, real time" kind of consistency.

Where the picture stops working: CAP is not "pick any two of three"; partitions happen anyway, so the choice is only what to do when one occurs.

## CAP, precisely

Brewer's conjecture (2000), proved by Gilbert and Lynch (2002): in an asynchronous network that can **partition**, a system cannot provide both

- **C = linearizability:** every read sees the latest completed write, as if one copy existed;
- **A = availability:** every request to a non-failed node gets a non-error response.

Partitions are not optional in real networks, so the real choice is: **during a partition, refuse some requests (CP) or answer with possibly stale/divergent data (AP).** "CA" only describes a single-node system.

```text
     client 1           |  partition  |          client 2
   write x=2 -> [node A] X------------X [node B] <- read x
                                         CP: error/timeout (stay consistent)
                                         AP: return x=1 (stay available)
```

## PACELC (Abadi, 2010 blog, 2012 IEEE Computer paper)

**If Partition: choose Availability or Consistency; Else: choose Latency or Consistency.** Even without partitions, keeping replicas consistent costs coordination round trips.

| System (default config) | P: A or C | E: L or C |
|---|---|---|
| DynamoDB, Cassandra, Riak | PA | EL |
| Spanner, CockroachDB, etcd/ZooKeeper | PC | EC |
| MongoDB (majority write/read concern) | PC | EC |
| PNUTS (Yahoo) | PC | EL |

These are defaults and tunable: Cassandra at `QUORUM` behaves more like EC for those requests; MongoDB with `w:1` and secondary reads behaves EL. Positions are qualitative.

```js run
// Two replicas with a partition switch. CP refuses writes it cannot replicate; AP accepts and diverges.
function system(mode) {
  const a = { x: 1 }, b = { x: 1 }; let partitioned = false;
  return {
    partition(v) { partitioned = v; },
    write(v) {
      if (!partitioned) { a.x = v; b.x = v; return "ok"; }
      if (mode === "CP") return "error: cannot reach quorum";
      a.x = v; return "ok (only A)";
    },
    readB() { return mode === "CP" && partitioned ? "error: not leader / no quorum" : b.x; },
  };
}
for (const mode of ["CP", "AP"]) {
  const s = system(mode);
  s.partition(true);
  console.log(mode, "write:", s.write(2), "| read from B:", s.readB());
}
```

## Exercise: classify configurations

For each config print `PA/EL`, `PC/EC`, or `PC/EL`, using: during a partition, a system that requires a majority for writes is PC; otherwise PA. Normally, if reads wait for coordination (quorum or leader) it is EC, else EL.

```js exercise id=sd-pacelc
const configs = [
  { name: "cassandra ONE/ONE", majorityWrites: false, coordinatedReads: false },
  { name: "etcd linearizable", majorityWrites: true, coordinatedReads: true },
  { name: "mongo majority write, secondary reads", majorityWrites: true, coordinatedReads: false },
];
for (const c of configs) {
  // TODO
  console.log(c.name, "->", "?");
}
```

```text expect id=sd-pacelc
cassandra ONE/ONE -> PA/EL
etcd linearizable -> PC/EC
mongo majority write, secondary reads -> PC/EL
```

```js solution id=sd-pacelc
const configs = [
  { name: "cassandra ONE/ONE", majorityWrites: false, coordinatedReads: false },
  { name: "etcd linearizable", majorityWrites: true, coordinatedReads: true },
  { name: "mongo majority write, secondary reads", majorityWrites: true, coordinatedReads: false },
];
for (const c of configs) {
  const p = c.majorityWrites ? "PC" : "PA";
  const e = c.coordinatedReads ? "EC" : "EL";
  console.log(c.name, "->", `${p}/${e}`);
}
```

## Interview check

**Q: Is it correct to say "pick two of C, A and P"?**
> Not really. Partitions happen, so you cannot opt out of P. The choice is what to do during a partition: sacrifice availability (CP) or linearizability (AP). And CAP's C and A are narrow definitions; most systems are neither perfectly C nor A.

**Q: What does PACELC add?**
> The everyday trade-off: without partitions you still pay latency for strong consistency (synchronous replication, quorum reads). Many systems choose low latency in normal operation (EL) even if they are CP under partition.

**Q: Where would you put a payments ledger and a social feed?**
> Ledger: PC/EC, correctness over availability (reject or queue during partitions). Feed: PA/EL, show slightly stale content rather than errors.

**Q: Is a single Postgres primary CP or AP?**
> As a single node, CAP does not apply well. With async replicas and automatic failover it can lose acknowledged writes, so it is not linearizable across failover; with synchronous quorum replication and fencing it behaves CP.

**Q: How do you explain CAP to a product manager?**
> When the data centres cannot talk, we either show an error (keep data exact) or show possibly old data (keep working). We choose per feature.
