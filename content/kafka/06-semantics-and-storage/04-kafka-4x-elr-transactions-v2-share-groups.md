---
title: "Kafka 4.x: ELR, transactions v2, share groups, Streams protocol"
description: The KIPs a senior candidate is expected to know in 2026. Eligible leader replicas, KIP-890 transaction hardening, KIP-932 share groups, the KIP-1071 Streams rebalance protocol and what changed in 4.1 to 4.3.
minutes: 20
objectives:
  - Explain the election gap that KIP-966 eligible leader replicas closes
  - Explain hanging and zombie transactions and the two parts of KIP-890
  - Describe share-group record states, acquisition locks and delivery counts
  - Place each feature on the 4.0 to 4.3 release timeline
---

## Explain it like I'm 10

This lesson covers the newest Kafka improvements a senior candidate should know: safer leader election, sturdier transactions, a queue-style way to read topics, and a new rebalance protocol for Kafka Streams.

Eligible leader replicas: like keeping a list of substitute teachers who definitely saw the latest lesson, so a sub who missed it is never put in charge.

Transactions hardening: like a referee checking each trade's ticket number every time, so a late, confused message from an old trade cannot sneak in.

Share groups: like a box of homework sheets where any helper can grab the next sheet and must say "done" for each one; no fixed seat per helper.

Tiny example: a share group with 10 workers reads one partition together, each record acknowledged separately, so more workers than partitions can help.

Words to know:
- **KIP**: Kafka Improvement Proposal, the numbered design document for a change.
- **ELR (eligible leader replicas)**: replicas known safe to become leader even after leaving the ISR.
- **KIP-890**: transactions made more robust against stray late writes.
- **Share group (KIP-932)**: queue-like consumption with per-record acknowledgment.
- **KIP-1071**: a broker-driven rebalance protocol for Kafka Streams.

## Why this lesson exists

Interviewers for senior roles in 2026 expect you to know what Kafka 4.x changed, not only ZooKeeper's removal. Status by release, taken from the official upgrade notes:

| Feature | 4.0 (18 Mar 2025) | 4.1 (2 Sep 2025) | 4.2 (17 Feb 2026) | 4.3 (22 May 2026) |
|---|---|---|---|---|
| KRaft only, ZooKeeper removed | yes | | | |
| KIP-848 consumer protocol | **GA**, broker side on once 4.0 is finalized; clients opt in with `group.protocol=consumer` | | | `group.coordinator.rebalance.protocols` deprecated (from 5.0 all protocols always on, controlled by feature versions) |
| KIP-890 transactions v2 | part 2 done, on when `transaction.version=2` is finalized | | | |
| KIP-966 ELR | preview | **on by default for new clusters** | | |
| KIP-932 share groups | early access | preview (`share.version=1` via `kafka-features.sh`) | **production-ready** | |
| KIP-1071 Streams rebalance protocol | | early access, off by default | **production-ready for its core features** (migrating classic to streams groups is safe from 4.2.1, KAFKA-20254) | |
| Defaults (KIP-1030) | `linger.ms` 0 to 5, `num.recovery.threads.per.data.dir` 1 to 2, `message.timestamp.after.max.ms` to 1 h | | | group assignment interval 1 s, `group.coordinator.background.threads` 2 |

Java baseline from 4.0: clients and Streams need Java 11, brokers, Connect and tools need Java 17. Logging moved to Log4j2. MirrorMaker 1 is removed.

## KIP-966: eligible leader replicas

Classic rule: only an ISR member can become leader cleanly. Here is the gap, with `replicas=[1,2,3]` and `min.insync.replicas=2`:

1. Broker 3 dies. ISR = {1,2}. Writes continue.
2. Broker 2 dies. ISR = {1}, now below min ISR. `acks=all` produces fail with `NOT_ENOUGH_REPLICAS`, so **the HW stops moving**.
3. Broker 1 dies. The partition is offline.
4. Broker 2 comes back. It holds every record up to the frozen HW, because nothing was committed after it left. Classic Kafka will not elect it, since it is not in the ISR. Your choices are to wait for broker 1 or to run an unclean election.

ELR: while ISR < min ISR, the controller moves replicas removed from the ISR into an **ELR** set instead of dropping them. ELR members are guaranteed to hold data up to the HW, so they may be elected cleanly. A replica that shuts down uncleanly (and so may have lost unflushed data) is removed from the ELR. The controller also records the last known leader for manual recovery. Because the controller now enforces the rule, `min.insync.replicas` must be a cluster-level setting once ELR is on.

```js run
// Controller-side view of one partition. minIsr = 2.
function simulate(useElr) {
  let isr = [1, 2, 3], elr = [], leader = 1;
  const minIsr = 2, log = [];
  const fail = b => {
    if (isr.includes(b)) {
      isr = isr.filter(x => x !== b);
      if (useElr && isr.length < minIsr) elr = [...elr, b];   // removed while below min ISR: keep as eligible
      if (!useElr && isr.length === 0) isr = [b];               // classic KRaft keeps the last ISR member
    }
    if (leader === b) leader = isr.find(x => x !== b) ?? null;   // next live ISR member, else offline
    log.push(`broker ${b} down: isr=[${isr}] elr=[${elr}] leader=${leader ?? "OFFLINE"}`);
  };
  const recover = b => {
    if (leader === null) {
      if (useElr && elr.includes(b)) { leader = b; isr = [b]; elr = elr.filter(x => x !== b); }
      else if (isr.includes(b)) leader = b;
    }
    log.push(`broker ${b} back: leader=${leader ?? "OFFLINE (needs ISR member or unclean election)"}`);
  };
  fail(3); fail(2); fail(1); recover(2);
  return log;
}
console.log("classic:"); simulate(false).forEach(l => console.log("  " + l));
console.log("with ELR:"); simulate(true).forEach(l => console.log("  " + l));
```

Classic leaves the partition offline even after broker 2 returns. With ELR, broker 2 leads cleanly and loses nothing committed.

## KIP-890: transactions hardening

Two failure modes existed before.

* **Hanging transaction.** A produce request from a transaction is delayed in the network. Meanwhile the transaction aborts (timeout). The late write then arrives, and the partition leader treats it as the start of a new transaction that the coordinator knows nothing about. Nothing will ever end it, so the partition's **LSO is stuck** and `read_committed` consumers stall. The ops fix is `kafka-transactions.sh find-hanging` then `abort`.
* **Zombie write into the next transaction.** The producer epoch stayed the same for a whole producer session. The same late write could therefore land inside the *next* transaction and be committed with it.

KIP-890 has two parts.

* **Part 1 (server-side verification, 3.6+):** before accepting a transactional write, the partition leader checks with the transaction coordinator that the transaction is ongoing and includes this partition. A late write from a finished transaction is rejected. That fixes hanging transactions without any client change.
* **Part 2 (transaction protocol v2, complete in 4.0, enabled with the `transaction.version=2` feature):** the **producer epoch is bumped at the end of every transaction**, so a write that carries the old epoch is fenced. The client also no longer needs a separate `AddPartitionsToTxn` round trip, because the partition is added implicitly. The 4.0 upgrade notes add that applications should treat both `TimeoutException` and the new `TransactionAbortableException` as reasons to abort and retry the transaction.

## Exercise: does the late write get committed?

Implement `run(mode, events)`. The producer starts at epoch 5. `begin` records the epoch for that transaction. A `produce` carries its transaction's epoch. In `v2` mode a `produce` whose epoch is lower than the producer's current epoch is rejected. Otherwise it joins whatever transaction is currently open. `end` with `commit` makes the open records visible, `abort` discards them. In `v2` every `end` bumps the epoch.

```js exercise id=kip890-fencing
function run(mode, events) {
  let epoch = 5, open = [];
  const txnEpoch = {}, committed = [], rejected = [];
  for (const e of events) {
    // TODO: handle begin / produce / end
  }
  return `${mode}: committed=[${committed}] rejected=[${rejected}]`;
}
const events = [
  { op: "begin", txn: "A" },
  { op: "produce", txn: "A", rec: "a1" },
  { op: "end", result: "abort" },          // A times out; a2 is still in flight
  { op: "begin", txn: "B" },
  { op: "produce", txn: "A", rec: "a2" },   // late arrival from A
  { op: "produce", txn: "B", rec: "b1" },
  { op: "end", result: "commit" },
];
console.log(run("v1", events));
console.log(run("v2", events));
```

```text expect id=kip890-fencing
v1: committed=[a2,b1] rejected=[]
v2: committed=[b1] rejected=[a2]
```

```js solution id=kip890-fencing
function run(mode, events) {
  let epoch = 5, open = [];
  const txnEpoch = {}, committed = [], rejected = [];
  for (const e of events) {
    if (e.op === "begin") { txnEpoch[e.txn] = epoch; open = []; }
    else if (e.op === "produce") {
      if (mode === "v2" && txnEpoch[e.txn] < epoch) rejected.push(e.rec);
      else open.push(e.rec);
    } else if (e.op === "end") {
      if (e.result === "commit") committed.push(...open);
      open = [];
      if (mode === "v2") epoch++;
    }
  }
  return `${mode}: committed=[${committed}] rejected=[${rejected}]`;
}
const events = [
  { op: "begin", txn: "A" },
  { op: "produce", txn: "A", rec: "a1" },
  { op: "end", result: "abort" },
  { op: "begin", txn: "B" },
  { op: "produce", txn: "A", rec: "a2" },
  { op: "produce", txn: "B", rec: "b1" },
  { op: "end", result: "commit" },
];
console.log(run("v1", events));
console.log(run("v2", events));
```

In v1, `a2` from the aborted transaction A was committed as part of B. That is a correctness bug. In v2 the epoch moved from 5 to 6 when A ended, so `a2` (epoch 5) is fenced.

## KIP-932: share groups ("Queues for Kafka")

A **share group** is a new group type that consumes ordinary topics. It is not a new queue storage type.

* **Consumers can outnumber partitions.** Many members fetch from the same partition at once. The broker hands out records, not partitions.
* **Per-record acknowledgement.** The client is `KafkaShareConsumer`. Each record is acknowledged `ACCEPT` (done), `RELEASE` (give it back for redelivery) or `REJECT` (unprocessable, do not redeliver). The default implicit mode accepts everything from the previous `poll()`.
* **Acquisition locks.** A delivered record is *acquired* by one consumer for `group.share.record.lock.duration.ms` (default 30 s). If it is not acknowledged in time, the lock expires and the record becomes available again.
* **Delivery count.** Each acquisition increments a count. At `group.share.delivery.count.limit` (default 5) the record is archived instead of redelivered. This is poison-pill protection.
* **The share-partition window.** The broker tracks the share-partition start offset (SPSO) and end offset (SPEO), with in-flight states between them, in the `__share_group_state` topic. There is no committed consumer offset in the classic sense.
* **No ordering guarantee** within a partition across consumers. Use share groups for work queues where order does not matter, and classic groups when per-key order does.
* Tooling: `kafka-share-groups.sh`. The offset reset policy is a group config (`share.auto.offset.reset`, default `latest`).

Record states: `AVAILABLE -> ACQUIRED -> ACKNOWLEDGED | ARCHIVED`, and `ACQUIRED -> AVAILABLE` on release or lock timeout.

## Exercise: share-partition record states

Implement the state machine with `limit = 3`. `acquire` moves each listed AVAILABLE offset to ACQUIRED and increments its delivery count. `ack` with `ACCEPT` gives ACKNOWLEDGED, with `REJECT` gives ARCHIVED. `ack RELEASE` and `timeout` return an ACQUIRED record to AVAILABLE, unless its delivery count has reached the limit, in which case it becomes ARCHIVED.

```js exercise id=share-states
function replay(offsets, events, limit) {
  const st = Object.fromEntries(offsets.map(o => [o, { state: "AVAILABLE", deliveries: 0 }]));
  for (const e of events) {
    // TODO
  }
  return offsets.map(o => `${o} ${st[o].state} deliveries=${st[o].deliveries}`);
}
const events = [
  { op: "acquire", consumer: "c1", offsets: [0, 1] },
  { op: "acquire", consumer: "c2", offsets: [2, 3] },
  { op: "ack", offset: 0, type: "ACCEPT" },
  { op: "ack", offset: 1, type: "RELEASE" },
  { op: "timeout", offset: 2 },
  { op: "ack", offset: 3, type: "REJECT" },
  { op: "acquire", consumer: "c2", offsets: [1, 2] },
  { op: "ack", offset: 1, type: "ACCEPT" },
  { op: "timeout", offset: 2 },
  { op: "acquire", consumer: "c1", offsets: [2] },
  { op: "timeout", offset: 2 },
];
replay([0, 1, 2, 3], events, 3).forEach(l => console.log(l));
```

```text expect id=share-states
0 ACKNOWLEDGED deliveries=1
1 ACKNOWLEDGED deliveries=2
2 ARCHIVED deliveries=3
3 ARCHIVED deliveries=1
```

```js solution id=share-states
function replay(offsets, events, limit) {
  const st = Object.fromEntries(offsets.map(o => [o, { state: "AVAILABLE", deliveries: 0 }]));
  const giveBack = r => { r.state = r.deliveries >= limit ? "ARCHIVED" : "AVAILABLE"; };
  for (const e of events) {
    if (e.op === "acquire") {
      for (const o of e.offsets) if (st[o].state === "AVAILABLE") { st[o].state = "ACQUIRED"; st[o].deliveries++; }
    } else if (st[e.offset].state === "ACQUIRED") {
      if (e.op === "timeout" || e.type === "RELEASE") giveBack(st[e.offset]);
      else st[e.offset].state = e.type === "ACCEPT" ? "ACKNOWLEDGED" : "ARCHIVED";
    }
  }
  return offsets.map(o => `${o} ${st[o].state} deliveries=${st[o].deliveries}`);
}
const events = [
  { op: "acquire", consumer: "c1", offsets: [0, 1] },
  { op: "acquire", consumer: "c2", offsets: [2, 3] },
  { op: "ack", offset: 0, type: "ACCEPT" },
  { op: "ack", offset: 1, type: "RELEASE" },
  { op: "timeout", offset: 2 },
  { op: "ack", offset: 3, type: "REJECT" },
  { op: "acquire", consumer: "c2", offsets: [1, 2] },
  { op: "ack", offset: 1, type: "ACCEPT" },
  { op: "timeout", offset: 2 },
  { op: "acquire", consumer: "c1", offsets: [2] },
  { op: "timeout", offset: 2 },
];
replay([0, 1, 2, 3], events, 3).forEach(l => console.log(l));
```

Offset 2 timed out on all three deliveries and was archived rather than redelivered for ever. Archiving drops the record from the share group. If you need to keep failures, have the consumer write them to a DLQ topic before it rejects them.

## KIP-1071: the Streams rebalance protocol

This is the KIP-848 idea applied to Kafka Streams. Task assignment moves from the client-side `StreamsPartitionAssignor` to a broker-side **streams group**, with heartbeats and no global JoinGroup/SyncGroup barrier. The app opts in with `group.protocol=streams` in its Streams config. It was early access in 4.1 and its core features are production-ready from 4.2. Know that it exists and why: it makes Streams rebalances faster and less disruptive in the same way KIP-848 does for consumers.

## Interview check

**Q: What problem do eligible leader replicas solve?**
> When the ISR drops below `min.insync.replicas` the HW freezes, so replicas leaving the ISR after that still hold all committed data, but classic Kafka will not elect them. ELR keeps them eligible, so the partition can recover cleanly without unclean election. It was a preview in 4.0 and is on by default for new clusters from 4.1, and it requires a cluster-level `min.insync.replicas`.

**Q: What is a hanging transaction and how does Kafka 4.x prevent it?**
> A delayed transactional write arriving after its transaction ended opens a transaction the coordinator does not know about, pinning the LSO and stalling `read_committed` consumers. KIP-890 part 1 makes the partition leader verify the transaction with the coordinator before accepting the write. Part 2 (transactions v2 in 4.0) bumps the producer epoch on every transaction, so stale writes are fenced rather than joining the next transaction.

**Q: When would you use a share group instead of a consumer group?**
> For work-queue workloads where order does not matter and you want more consumers than partitions, per-record acks, redelivery on timeout, and a delivery-count limit for poison messages. Keep classic or KIP-848 consumer groups when you need per-partition order or offset-based replay semantics. Share groups are production-ready from 4.2.

**Q: How does a share group handle a consumer that crashes mid-record?**
> The record's acquisition lock (default 30 s) expires and it returns to AVAILABLE for another consumer, with its delivery count incremented. After `group.share.delivery.count.limit` (default 5) deliveries it is archived.

**Q: What should you check before enabling KIP-848 or the Streams protocol on an upgraded cluster?**
> That the cluster is on 4.0+ with the upgrade finalized (feature versions bumped), that the clients are new enough (Java 4.0+ or a librdkafka version that supports it; KafkaJS does not), and that client-side settings like `session.timeout.ms` and `partition.assignment.strategy` move to broker or group configs. For Streams groups, use 4.2.1+ if migrating existing classic groups.
