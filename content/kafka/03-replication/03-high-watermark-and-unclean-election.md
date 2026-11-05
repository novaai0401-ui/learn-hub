---
title: High watermark and unclean leader election
description: Why consumers only see records below the high watermark, how it advances, and what unclean leader election trades away.
minutes: 14
objectives:
  - Define LEO and high watermark and how the leader advances the HW
  - Explain why consumers cannot read above the HW
  - Weigh unclean.leader.election.enable for availability versus data loss
---

## Explain it like I'm 10

Consumers are only allowed to read records that every in-sync replica has. The boundary is called the high watermark. This lesson also covers the risky choice of letting an out-of-date replica become leader.

Think of a class reading a story the teacher is dictating. Students can only read aloud the sentences every on-track classmate has written down. The teacher's own notebook may be ahead, but those newest sentences are not "official" yet, so nobody reads them.

Tiny example: the leader has offsets 0 to 9, followers have 0 to 7. The high watermark is 8, so consumers see 0 to 7 only. If the leader dies and only a lagging follower that has just 0 to 5 survives, unclean election lets it lead: the cluster keeps working but offsets 6 and 7 are lost.

Words to know:
- **LEO (log end offset)**: the next offset a replica would write.
- **HW (high watermark)**: the offset below which records are on all in-sync replicas.
- **Committed record**: a record below the high watermark.
- **Unclean leader election**: letting a replica outside the ISR become leader.
- **Trade-off**: choosing availability (keep running) over durability (no data loss).

## LEO and HW

* **LEO (log end offset)** of a replica: the next offset it would write.
* **High watermark (HW)**: the minimum LEO across the ISR, as known to the leader. Every record below the HW is on all ISR members: it is **committed**.

Consumers (with default `read_uncommitted`) can read only below the HW. If they could read above it, they might see a record that is later lost when a leader fails over to a follower that never had it, and different consumers would disagree about history.

```text
                 offsets  0 1 2 3 4 5 6 7
 leader  (b1) LEO=8       ■ ■ ■ ■ ■ ■ ■ ■
 follower(b2) LEO=6       ■ ■ ■ ■ ■ ■
 follower(b3) LEO=7       ■ ■ ■ ■ ■ ■ ■
                                     ▲
                          HW = min(8,6,7) = 6  -> consumers read offsets 0..5
```

Followers learn the HW from the leader's fetch responses, so a follower's HW lags slightly. An `acks=all` produce is answered once the HW passes the batch.

```js run
// Simulate HW advancement as followers fetch. Each round: leader appends 2 records, each follower
// fetches up to `rate` records. HW = min LEO across the ISR.
const isr = { b1: 0, b2: 0, b3: 0 };
const rate = { b2: 3, b3: 1 };
let acked = [];
const pending = [];   // acks=all produce requests waiting: { endOffset }
for (let round = 1; round <= 6; round++) {
  isr.b1 += 2; pending.push({ id: `batch${round}`, endOffset: isr.b1 });
  for (const f of ["b2", "b3"]) isr[f] = Math.min(isr.b1, isr[f] + rate[f]);
  const hw = Math.min(...Object.values(isr));
  while (pending.length && pending[0].endOffset <= hw) acked.push(pending.shift().id);
  console.log(`round ${round}: LEO ${JSON.stringify(isr)} HW=${hw} acked=[${acked}]`);
}
```

The slow follower `b3` holds back the HW and the acks. In real Kafka, if it stays behind for `replica.lag.time.max.ms` it is dropped from the ISR and the HW jumps forward.

The simulation leaves out two real details. First, the leader learns a follower's LEO from the `fetchOffset` in that follower's **next** fetch request, so a follower's progress only counts towards the HW one fetch round later. Second, the follower learns the new HW only in the following fetch response, so a follower's HW lags the leader's. That lag is why KIP-101 replaced truncate-to-HW with **leader epochs**: a restarting follower asks the leader for the end offset of its last epoch and truncates to that, rather than trusting its own stale HW.

## Unclean leader election

If every ISR replica is gone, you have two choices:

| `unclean.leader.election.enable` | Behaviour | Trade-off |
|---|---|---|
| `false` (default since 0.11) | Partition stays offline until an ISR member returns | Consistency: no committed data lost |
| `true` | An out-of-sync replica becomes leader | Availability: records it lacked are **lost**, and the old leader truncates them when it returns |

You can trigger it manually for one partition instead of enabling it globally:

```bash
bin/kafka-leader-election.sh --bootstrap-server localhost:9092 \
  --election-type UNCLEAN --topic orders --partition 3
```

Use it for metrics or logs where availability beats completeness; never for payments or event-sourced state. **KIP-966, Eligible Leader Replicas (ELR)**, closes a gap in clean election. It was a preview in 4.0 and is **enabled by default on new clusters from 4.1**. The gap: once the ISR drops below `min.insync.replicas`, `acks=all` writes stop, so the HW stops moving. A replica removed from the ISR after that point still holds everything up to that HW and is safe to elect, but classic Kafka will not pick it. ELR has the controller keep such replicas in an **ELR set** while ISR < min ISR, and they may be elected cleanly. It also records the "last known leader" so an operator can recover safely. With ELR on, `min.insync.replicas` must be set at cluster level, because the controller enforces it and the broker-level value is removed. Lesson 06/04 simulates this.

## Exercise: how much is lost?

Given the old leader's LEO, the HW at failure, and the LEO of the replica chosen by unclean election, return `{ committedLost, uncommittedLost }`. Committed lost = committed records (below the old HW) the new leader does not have. Uncommitted lost = records between the old HW and old LEO that are not on the new leader.

```js exercise id=unclean-loss
function loss(oldLeo, hw, newLeaderLeo) {
  // TODO
  return { committedLost: 0, uncommittedLost: 0 };
}
console.log(loss(100, 95, 95));   // clean: new leader has all committed
console.log(loss(100, 95, 80));   // unclean: replica was 15 behind HW
console.log(loss(100, 95, 98));
```

```text expect id=unclean-loss
{
  "committedLost": 0,
  "uncommittedLost": 5
}
{
  "committedLost": 15,
  "uncommittedLost": 5
}
{
  "committedLost": 0,
  "uncommittedLost": 2
}
```

```js solution id=unclean-loss
function loss(oldLeo, hw, newLeaderLeo) {
  const committedLost = Math.max(0, hw - newLeaderLeo);
  const uncommittedLost = oldLeo - Math.max(hw, newLeaderLeo);
  return { committedLost, uncommittedLost };
}
console.log(loss(100, 95, 95));
console.log(loss(100, 95, 80));
console.log(loss(100, 95, 98));
```

Even a **clean** election loses uncommitted records (above the HW). Those were never acked to an `acks=all` producer, which will retry them.

## Interview check

**Q: What is the high watermark?**
> The offset up to which all ISR replicas have the data, tracked by the leader as min LEO over the ISR. Records below it are committed and visible to consumers.

**Q: Why can't consumers read up to the leader's LEO?**
> Records above the HW might not survive a leader failover. Hiding them guarantees every consumer sees a history that will not be rewritten.

**Q: What does unclean leader election trade off?**
> Availability over durability. An out-of-sync replica becomes leader, so committed records it lacks are lost and the returning old leader truncates to match.

**Q: Does a clean failover lose data?**
> It can lose records above the HW, which were never committed and never acked to `acks=all` producers. The producer retries them. With acks=1, those records may have been acked, so they are lost from the producer's point of view.

**Q: A slow follower stays in the ISR. What symptom do producers see?**
> Higher `acks=all` latency, because the HW and acks wait for that follower until it is dropped after `replica.lag.time.max.ms`.
