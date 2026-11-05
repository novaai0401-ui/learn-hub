---
title: KRaft and the end of ZooKeeper
description: How cluster metadata is managed by the KRaft controller quorum, why ZooKeeper was removed in Kafka 4.0, and what the migration path looked like.
minutes: 14
objectives:
  - Explain the controller's job and the __cluster_metadata log
  - State the version timeline from KIP-500 to Kafka 4.0
  - Size a controller quorum and reason about its fault tolerance
---

## Explain it like I'm 10

A Kafka cluster needs someone to keep the master list of facts: which topics exist, which broker leads each partition, who is alive. That keeper is the controller. Kafka used to rely on a separate system called ZooKeeper for this; now it uses its own built-in method, KRaft, and Kafka 4.0 removed ZooKeeper completely.

Think of a school office keeping the official class lists. Before, the school paid another company to store the lists. Now a small committee of office staff keeps them, and they vote: as long as most of the committee agrees, the list is official.

Tiny example: 3 controllers vote. If one is sick, the other 2 are still a majority and keep working. If 2 are sick, the remaining 1 cannot decide alone, so changes stop. Odd numbers like 3 or 5 are used for this reason.

Words to know:
- **Metadata**: facts about the cluster, like topics and leaders.
- **Controller**: the component that manages metadata and leadership.
- **ZooKeeper**: the old external coordination service.
- **KRaft**: Kafka's own Raft-based metadata system.
- **Quorum**: the group of controllers that vote.
- **Majority**: more than half the voters, needed to make progress.
- **Migration**: moving a cluster from ZooKeeper to KRaft.

## What the controller does

Some component must decide partition leaders, track the ISR, create topics, and tell brokers about changes. That is the **controller**.

* **ZooKeeper era** (up to 3.x): metadata lived in a separate ZooKeeper ensemble. One broker was elected controller via a ZooKeeper ephemeral node, read state from ZooKeeper and pushed it to brokers with RPCs. On controller failover the new controller had to **reload all metadata** from ZooKeeper, which took minutes for clusters with hundreds of thousands of partitions.
* **KRaft** (KIP-500): metadata is itself a Kafka log, the single-partition internal topic `__cluster_metadata`, replicated with a Raft-based protocol across a small **controller quorum**. The active controller is the Raft leader. Brokers **fetch** the metadata log like followers and apply it to an in-memory image. A standby controller already has the full log, so failover is near-instant.

```text
        KRaft controller quorum (3 or 5 nodes, process.roles=controller)
        ┌────────────┐  ┌────────────┐  ┌────────────┐
        │controller 1│◄►│controller 2│◄►│controller 3│   __cluster_metadata (Raft)
        │  (active)  │  │  (voter)   │  │  (voter)   │
        └─────┬──────┘  └────────────┘  └────────────┘
              │ brokers fetch metadata records (offset-based, like consumers)
     ┌────────┴────────┬──────────────────┐
  broker 1          broker 2           broker 3      process.roles=broker
```

## Version timeline (verified against the Apache release notes)

| Version | Date | Milestone |
|---|---|---|
| 2.8 | Apr 2021 | KRaft early access |
| 3.3 | Oct 2022 | KRaft marked production-ready for new clusters |
| 3.5 | Jun 2023 | ZooKeeper mode deprecated; ZK-to-KRaft migration preview |
| 3.6 | Oct 2023 | ZK-to-KRaft migration production-ready |
| 3.9 | Nov 2024 | Last release line with ZooKeeper; dynamic KRaft quorums (KIP-853) |
| 4.0 | Mar 2025 | **ZooKeeper removed**; KRaft only; KIP-848 consumer protocol GA |

To upgrade a ZooKeeper cluster to 4.x you must first migrate to KRaft on 3.x (3.9 recommended), then upgrade. Kafka 4.0 also dropped old client protocol versions, so clients older than 2.1 cannot connect.

## Configuration

```properties
# controller node
process.roles=controller
node.id=1
controller.quorum.bootstrap.servers=c1:9093,c2:9093,c3:9093
listeners=CONTROLLER://:9093
controller.listener.names=CONTROLLER

# broker node
process.roles=broker
node.id=10
controller.quorum.bootstrap.servers=c1:9093,c2:9093,c3:9093
listeners=PLAINTEXT://:9092
```

`process.roles=broker,controller` is **combined mode**, fine for development; production separates them so a busy broker cannot starve the quorum. Older static configs used `controller.quorum.voters=1@c1:9093,...`; `controller.quorum.bootstrap.servers` came with dynamic quorums in 3.9.

```bash
bin/kafka-metadata-quorum.sh --bootstrap-server localhost:9092 describe --status
```

```text
Sample output
ClusterId:              MkU3OEVBNTcwNTJENDM2Qk
LeaderId:               1
LeaderEpoch:            7
HighWatermark:          48211
MaxFollowerLag:         0
CurrentVoters:          [{"id": 1, ...}, {"id": 2, ...}, {"id": 3, ...}]
CurrentObservers:       [{"id": 10, ...}, {"id": 11, ...}, {"id": 12, ...}]
```

Brokers appear as **observers**: they replicate the metadata log but do not vote.

## Quorum maths

Raft needs a majority of voters. With `n` voters it tolerates `floor((n - 1) / 2)` failures. Even numbers add no tolerance.

```js run
for (const n of [1, 2, 3, 4, 5]) {
  const majority = Math.floor(n / 2) + 1;
  console.log(`${n} controllers: majority ${majority}, tolerates ${n - majority} failure(s)`);
}
```

## Exercise: elect a controller

Simplified Raft election: a candidate wins if it gets votes from a majority of **all voters** (not just live ones). A voter grants its vote only if the candidate's log is at least as up to date: higher last epoch wins, and at equal epoch the longer or equal last offset wins. Return the winner's id or `null`.

```js exercise id=raft-elect
function elect(candidateId, voters) {
  // voters: [{id, alive, lastEpoch, lastOffset}]
  // TODO
  return null;
}
const v = [
  { id: 1, alive: false, lastEpoch: 5, lastOffset: 900 },
  { id: 2, alive: true,  lastEpoch: 5, lastOffset: 880 },
  { id: 3, alive: true,  lastEpoch: 5, lastOffset: 900 },
];
console.log(elect(3, v));      // 3 votes for itself, 2 grants: majority
console.log(elect(2, v));      // 3 refuses (2 is behind), only 1 vote
console.log(elect(3, v.map(x => x.id === 2 ? { ...x, alive: false } : x))); // 1 of 3
```

```text expect id=raft-elect
3
null
null
```

```js solution id=raft-elect
function elect(candidateId, voters) {
  const c = voters.find(x => x.id === candidateId);
  const upToDate = (voter) => c.lastEpoch > voter.lastEpoch || (c.lastEpoch === voter.lastEpoch && c.lastOffset >= voter.lastOffset);
  const votes = voters.filter(x => x.alive && (x.id === candidateId || upToDate(x))).length;
  return votes > voters.length / 2 ? candidateId : null;
}
const v = [
  { id: 1, alive: false, lastEpoch: 5, lastOffset: 900 },
  { id: 2, alive: true,  lastEpoch: 5, lastOffset: 880 },
  { id: 3, alive: true,  lastEpoch: 5, lastOffset: 900 },
];
console.log(elect(3, v));
console.log(elect(2, v));
console.log(elect(3, v.map(x => x.id === 2 ? { ...x, alive: false } : x)));
```

Simplification: real KRaft adds terms per vote, randomised election timeouts and pre-vote, but the up-to-date rule is the same idea that prevents a stale controller from winning.

## Interview check

**Q: Why did Kafka replace ZooKeeper?**
> Two systems to operate and secure, a metadata size and failover bottleneck (the new controller had to reload everything from ZooKeeper), and inconsistent views between ZooKeeper and brokers. KRaft stores metadata as a replicated log inside Kafka, so standbys are hot and brokers catch up incrementally.

**Q: In which version was ZooKeeper removed?**
> Apache Kafka 4.0, March 2025. 3.9 was the last line supporting ZooKeeper and the bridge release for migration.

**Q: How many controllers would you run?**
> Three for most clusters (tolerates one failure), five for large or critical ones (tolerates two). Never an even number.

**Q: How do brokers learn about metadata changes in KRaft?**
> They fetch the `__cluster_metadata` log from the active controller as observers and apply records to their in-memory metadata image, tracking an offset like a consumer.

**Q: What breaks if the controller quorum loses majority?**
> No metadata changes: no leader elections, ISR updates or topic creation. Existing leaders keep serving produce and fetch, but a broker failure cannot be handled until quorum returns.
