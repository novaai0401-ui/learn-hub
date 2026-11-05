---
title: Replication
description: Leader-follower, multi-leader and leaderless replication, sync vs async, replication lag anomalies and failover hazards.
minutes: 15
objectives:
  - Compare single-leader, multi-leader and leaderless replication
  - Explain synchronous, semi-synchronous and asynchronous replication and data-loss windows
  - Fix replication-lag anomalies (read-your-writes, monotonic reads) and failover split brain
---

## Explain it like I'm 10

Replication means keeping copies of the same data on several machines. If one machine dies, another has the data, and reads can be shared out. The hard part is that copies can fall behind or disagree.

Think of a teacher with a master class register and two helpers with photocopies. The teacher writes changes first and sends updated copies later. If you ask a helper right after a change, their copy might be old. If the teacher is stuck in a meeting and a helper starts acting as teacher, but the real teacher is still writing changes too, you end up with two registers that disagree.

Tiny example: you change your name to "Ava" and refresh. Your read goes to a copy that is 2 seconds behind and still says "Eva". Fix: for a few seconds after your own write, read from the main copy.

Words to know:
- **Replica**: a copy of the database on another machine.
- **Leader (primary)**: the copy that accepts writes.
- **Follower (replica)**: a copy that receives changes from the leader.
- **Synchronous / asynchronous replication**: the leader waits for copies to confirm / does not wait.
- **Replication lag**: how far behind a copy is.
- **Failover**: promoting a replica when the leader dies.
- **Split brain**: two nodes both believing they are the leader.
- **RPO**: how much recent data you could lose in a failover.

## Topologies

| | Single-leader | Multi-leader | Leaderless |
|---|---|---|---|
| Writes go to | one primary | any of several leaders (often one per region) | any N replicas (quorum) |
| Conflicts | none (serialised at leader) | yes: need resolution (LWW, CRDTs, app merge) | yes: versioning, read repair |
| Examples | Postgres streaming replication, MySQL, MongoDB replica set | MySQL group replication multi-primary, CouchDB, active-active geo setups | Cassandra, Riak, DynamoDB-style (Dynamo paper) |

## Sync vs async

- **Async:** primary commits locally, ships WAL/binlog later. Fast; on failover you lose unreplicated writes (RPO > 0).
- **Sync:** primary waits for replica ack. No loss, but a slow or dead replica blocks writes; usually "one sync replica + others async" (Postgres `synchronous_standby_names`, MySQL semi-sync).

```text
Postgres: check lag on the primary (Sample output)
SELECT application_name, state, sync_state, replay_lag FROM pg_stat_replication;
 application_name | state     | sync_state | replay_lag
 replica-a        | streaming | sync       | 00:00:00.002
 replica-b        | streaming | async      | 00:00:01.840
```

## Lag anomalies and fixes

- **Read-your-writes:** user updates profile, next read hits a lagging replica and shows old data. Fix: read from primary for a while after the user's own write, or route by a stored "last write LSN/timestamp" and wait until the replica has replayed it.
- **Monotonic reads:** successive reads hit replicas at different lag and time goes backwards. Fix: pin a user to one replica (hash of user id).
- **Consistent prefix:** causally related writes seen out of order (answer before question), mostly in partitioned systems.

```js run
// Replica lag simulation: writes arrive at the replica `lag` ticks later.
function cluster(lag) {
  const primary = {}, log = []; let replica = {}, applied = 0;
  return {
    write(t, k, v) { primary[k] = v; log.push({ t, k, v }); },
    tick(t) { while (applied < log.length && log[applied].t + lag <= t) { replica[log[applied].k] = log[applied].v; applied++; } },
    readReplica(k) { return replica[k]; },
    readPrimary(k) { return primary[k]; },
  };
}
const c = cluster(3);
c.write(0, "name", "Ada"); c.tick(3);
c.write(4, "name", "Ada L."); c.tick(5);
console.log("t=5 replica:", c.readReplica("name"), "| primary:", c.readPrimary("name"));
c.tick(7);
console.log("t=7 replica:", c.readReplica("name"));
```

## Failover hazards

- **Split brain:** old primary is not dead, just partitioned, and keeps accepting writes. Fix: fencing (STONITH, fencing tokens, revoke its lease) and consensus-based leader election (Patroni uses etcd/Consul; MongoDB uses a Raft-like protocol).
- **Lost writes on async failover:** the new primary lacks the last writes; when the old one returns, its divergent writes must be discarded (GitHub's 2012/2018 incidents are classic reading).
- **Choosing timeouts:** too short causes needless failovers under load; too long extends outages.

## Exercise: read-your-writes routing

Implement `read(user, key, now)`: if the user wrote within the last `lagBound` seconds, read from the primary, else from the replica. Print where each read went and the value.

```js exercise id=sd-ryw
const primary = { bio: "new" }, replica = { bio: "old" };
const lastWrite = { u1: 100 };
const lagBound = 5;
function read(user, key, now) {
  // TODO return [source, value]
  return ["replica", replica[key]];
}
console.log(read("u1", "bio", 102));
console.log(read("u1", "bio", 106));
console.log(read("u2", "bio", 102));
```

```text expect id=sd-ryw
[
  "primary",
  "new"
]
[
  "replica",
  "old"
]
[
  "replica",
  "old"
]
```

```js solution id=sd-ryw
const primary = { bio: "new" }, replica = { bio: "old" };
const lastWrite = { u1: 100 };
const lagBound = 5;
function read(user, key, now) {
  const w = lastWrite[user];
  if (w !== undefined && now - w < lagBound) return ["primary", primary[key]];
  return ["replica", replica[key]];
}
console.log(read("u1", "bio", 102));
console.log(read("u1", "bio", 106));
console.log(read("u2", "bio", 102));
```

## Interview check

**Q: What do you lose with asynchronous replication?**
> Writes committed on the primary but not yet shipped are lost on failover (non-zero RPO), and replicas serve stale reads.

**Q: How do you implement read-your-writes with read replicas?**
> Route a user's reads to the primary for a window after their write, or track the commit position (LSN/GTID) of the write and only read from a replica that has replayed past it.

**Q: What is split brain and how is it prevented?**
> Two nodes both believe they are primary and accept writes. Prevent with a consensus-backed lease or election (majority quorum), and fence the old leader (fencing tokens, STONITH, revoking network access).

**Q: Why choose multi-leader replication, and what is the catch?**
> For multi-region write latency and region-level availability. The catch is write conflicts: you need deterministic resolution (LWW loses data; CRDTs or app-level merges are safer).

**Q: Does replication help write throughput?**
> No; with a single leader every write still goes to one node, and replicas must apply all writes. Replication scales reads and availability; sharding scales writes.
