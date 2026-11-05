---
title: Leaders, followers and the ISR
description: How followers replicate by fetching, how the in-sync replica set grows and shrinks, and what triggers leader election.
minutes: 14
objectives:
  - Explain pull-based replication from the leader
  - Define ISR membership using replica.lag.time.max.ms
  - Describe leader election on broker failure and the role of leader epochs
---

## Explain it like I'm 10

To survive a broker crashing, Kafka keeps several copies of each partition. One copy is the leader, which takes writes; the others are followers, which keep asking the leader for new records. The followers that are fully caught up form the in-sync replica set.

Think of a teacher writing on the board while two classmates copy into their notebooks. Classmates who are keeping up are "in sync". If one falls far behind or falls asleep, they are moved off the in-sync list until they catch up. If the teacher leaves, one of the in-sync classmates takes over at the board.

Tiny example: partition 0 has replicas on brokers 1, 2 and 3, with 1 as leader. Broker 3 stops fetching for 30 seconds, so the ISR shrinks to {1, 2}. Broker 1 crashes; broker 2, being in sync, becomes leader.

Words to know:
- **Replica**: one copy of a partition.
- **Leader**: the replica that handles reads and writes.
- **Follower**: a replica that fetches from the leader to stay current.
- **Pull-based replication**: followers ask for data rather than being pushed it.
- **ISR (in-sync replicas)**: replicas caught up closely enough with the leader.
- **Leader election**: choosing a new leader when the old one fails.

## Pull-based replication

Each partition has one **leader** replica and RF-1 **followers**. Followers act like special consumers: they send `Fetch` requests to the leader with their current log end offset, append what they get, and fetch again. The leader learns each follower's position from those fetch offsets.

There is **no majority quorum for data** (unlike the KRaft metadata log). Kafka uses the **ISR** model: a write is committed once every member of the current ISR has it. That lets Kafka tolerate RF-1 failures with RF copies, instead of needing 2f+1 copies for f failures, at the cost of needing the ISR concept.

## ISR membership

A follower is in sync if it has caught up to the leader's log end offset at least once within `replica.lag.time.max.ms` (default **30 s** since 2.5; it was 10 s before). It is not about how many messages behind it is (the old `replica.lag.max.messages` was removed in 0.9).

* Follower stalls (GC pause, disk, network) for longer than the limit: leader asks the controller to **shrink** the ISR.
* Follower catches up to the leader's end: ISR **expands** again.
* ISR changes go through the controller (`AlterPartition` request in KRaft) so the metadata is authoritative.

```js run
// Simulate ISR shrink/expand: each tick the leader appends 10 records; followers fetch at different speeds.
const lagMaxTicks = 3;               // stand-in for replica.lag.time.max.ms
const leader = { leo: 0 };
const followers = { b2: { leo: 0, speed: 10, lastCaughtUp: 0 }, b3: { leo: 0, speed: 10, lastCaughtUp: 0 } };
let isr = ["b1", "b2", "b3"];
for (let t = 1; t <= 10; t++) {
  leader.leo += 10;
  followers.b3.speed = t >= 3 && t <= 6 ? 0 : 20;   // b3 stalls on ticks 3..6, then catches up quickly
  for (const [id, f] of Object.entries(followers)) {
    f.leo = Math.min(leader.leo, f.leo + f.speed);
    if (f.leo === leader.leo) f.lastCaughtUp = t;
    const inSync = t - f.lastCaughtUp <= lagMaxTicks;
    if (!inSync && isr.includes(id)) { isr = isr.filter(x => x !== id); console.log(`t=${t} shrink ISR: ${id} out -> [${isr}]`); }
    if (f.leo === leader.leo && !isr.includes(id)) { isr = [...isr, id]; console.log(`t=${t} expand ISR: ${id} back -> [${isr}]`); }
  }
}
console.log(`final ISR [${isr}]`);
```

## Leader election

When a leader's broker dies (or stops heartbeating to the controller within `broker.session.timeout.ms`), the controller picks a new leader **from the ISR**, bumps the **leader epoch**, and publishes the change in metadata. Clients get `NOT_LEADER_OR_FOLLOWER`, refresh metadata, and retry against the new leader.

**Leader epochs** (KIP-101, 0.11) fix a classic divergence bug: a restarted replica used to truncate to its high watermark, which could lose or diverge data. Now a follower asks the leader for the end offset of its last epoch (`OffsetForLeaderEpoch`) and truncates exactly to the point where their logs diverged.

## Exercise: pick the new leader

Given the assignment order, the ISR, and which brokers are alive, return the new leader: the first broker in **assignment order** that is both in the ISR and alive. If none, return `"offline"` (unclean election is off by default).

```js exercise id=pick-leader
function newLeader(replicas, isr, alive) {
  // TODO
  return replicas[0];
}
console.log(newLeader([1, 2, 3], [1, 2, 3], [2, 3]));
console.log(newLeader([1, 2, 3], [1, 3], [2, 3]));
console.log(newLeader([1, 2, 3], [1], [2, 3]));
```

```text expect id=pick-leader
2
3
offline
```

```js solution id=pick-leader
function newLeader(replicas, isr, alive) {
  const pick = replicas.find(b => isr.includes(b) && alive.includes(b));
  return pick ?? "offline";
}
console.log(newLeader([1, 2, 3], [1, 2, 3], [2, 3]));
console.log(newLeader([1, 2, 3], [1, 3], [2, 3]));
console.log(newLeader([1, 2, 3], [1], [2, 3]));
```

The third case is the dangerous one: broker 2 and 3 are alive but out of sync, so the partition goes **offline** rather than risk losing committed data.

## Interview check

**Q: How does a follower get removed from the ISR?**
> If it has not caught up to the leader's log end offset within `replica.lag.time.max.ms` (30 s default since 2.5). The leader requests the shrink via the controller. It is time-based, not message-count-based.

**Q: Why does Kafka use an ISR instead of a majority quorum for data?**
> With ISR, RF replicas tolerate RF-1 failures while keeping acknowledged data, and slow replicas are dropped instead of slowing every write. A majority quorum would need 2f+1 replicas to tolerate f failures. Metadata (KRaft) does use a majority quorum.

**Q: What does the leader epoch protect against?**
> Log divergence after leader changes. Followers truncate to the exact divergence point using `OffsetForLeaderEpoch` instead of trusting their local high watermark, so committed data is not lost and uncommitted data is not kept inconsistently.

**Q: What does a producer see during leader failover?**
> Retriable errors like `NOT_LEADER_OR_FOLLOWER`; it refreshes metadata and retries to the new leader within `delivery.timeout.ms`. With idempotence on, retries do not duplicate.

**Q: What is a common cause of ISR flapping?**
> Long GC pauses, saturated disks or network on a follower, or a leader with too many partitions to replicate. Look at `IsrShrinksPerSec` / `IsrExpandsPerSec` and replica fetcher lag.
