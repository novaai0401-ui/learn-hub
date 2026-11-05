---
title: Rapid-fire questions
description: Forty short questions with crisp answers across the whole track, plus a self-quiz runner.
minutes: 20
objectives:
  - Answer core Kafka questions in one or two sentences
  - Quote defaults and version facts correctly
  - Spot the trap in common trick questions
---

## Explain it like I'm 10

This lesson is a quick-fire review of the whole Kafka track: forty short questions with crisp answers, plus a small quiz runner to test yourself.

Think of flash cards before a test. Each card has one question on the front and a short, exact answer on the back. Going through them fast shows you which ones you really know and which you only half remember.

Tiny example: "Where is ordering guaranteed?" Within a partition only. "What does acks=all wait for?" All current in-sync replicas. "What is lag?" Log end offset minus committed offset. If any answer takes you more than a few seconds, revisit that lesson.

Words to know (quick reminders):
- **Partition**: an ordered slice of a topic.
- **ISR**: replicas caught up with the leader.
- **High watermark**: the highest point consumers may read.
- **Idempotent producer**: broker drops duplicate retries.
- **Consumer group**: readers sharing partitions.
- **Rebalance**: reshuffling partitions among the group.
- **Compaction**: keeping the latest value per key.
- **Transaction**: writes that commit or abort together.

## Architecture and storage

1. **Unit of ordering?** The partition.
2. **Offset scope?** Per partition; records are identified by (topic, partition, offset).
3. **Can you decrease partitions?** No; create a new topic.
4. **What happens to keys when partitions are added?** `murmur2 % n` changes, so most keys move; per-key order breaks across the change.
5. **What replaced ZooKeeper?** KRaft, a Raft quorum of controllers storing metadata in `__cluster_metadata`. ZooKeeper was removed in 4.0 (March 2025); 3.9 was the last ZK line.
6. **How many controllers?** 3 (tolerates 1) or 5 (tolerates 2).
7. **Why are indexes sparse?** One entry per ~4 KiB is enough to start a short scan; stays small and mmapped.
8. **Why does short retention sometimes keep data?** Only closed segments are deleted; the active segment waits for `segment.ms`/`segment.bytes`.

## Replication

9. **ISR?** Replicas caught up with the leader within `replica.lag.time.max.ms` (30 s).
10. **High watermark?** Min LEO across the ISR; consumers read below it.
11. **acks=all with min.insync.replicas=1?** Can still ack with one copy if ISR shrank. Use min ISR 2 with RF 3.
12. **RF=3, min ISR=2, two brokers down?** `acks=all` writes rejected (`NOT_ENOUGH_REPLICAS`), reads continue.
13. **Unclean leader election?** Out-of-sync replica becomes leader; availability over durability; off by default.
14. **Does Kafka fsync before ack?** No; durability comes from replication.

## Producers

15. **Keyed partitioning in Java?** `toPositive(murmur2(key)) % partitions`.
16. **Null keys?** Sticky partitioner (2.4), adaptive since 3.3.
17. **Producer defaults since 3.0?** `acks=all`, `enable.idempotence=true`.
18. **linger.ms default in 4.0?** 5 ms (was 0).
19. **Idempotence mechanism?** PID + epoch + per-partition sequence; broker dedupes.
20. **Max in-flight with idempotence?** ≤ 5, order preserved.
21. **retries=MAX_INT, can send still fail?** Yes, after `delivery.timeout.ms` (120 s) or on non-retriable errors.

## Consumers

22. **More consumers than partitions?** Extras idle.
23. **session.timeout.ms vs max.poll.interval.ms?** Dead process (45 s) vs stuck processing loop (5 min).
24. **Eager vs cooperative?** Revoke all vs revoke only moving partitions.
25. **Static membership?** `group.instance.id`; restarts within session timeout cause no rebalance.
26. **KIP-848?** Broker-driven incremental protocol, GA in 4.0, `group.protocol=consumer`.
27. **Commit after processing 99?** Commit 100.
28. **At-least-once placement?** Process, then commit.
29. **Lag?** Log end (HW/LSO) minus committed offset; alert on time lag.

## Semantics and ecosystem

30. **Exactly-once ingredients?** Idempotent producer, transactions incl. offsets, `read_committed`.
31. **LSO?** First offset of the oldest open transaction; `read_committed` reads below it.
32. **EOS and REST calls?** Not covered; make external effects idempotent.
33. **Compaction keeps?** At least the latest value per key; tombstones delete after `delete.retention.ms`.
34. **BACKWARD compatibility, who upgrades first?** Consumers.
35. **Schema ID on the wire?** Magic byte + 4-byte ID prefix.
36. **KStream vs KTable?** Inserts vs upserts per key.
37. **Co-partitioning?** Same key, partition count and partitioner for joins.
38. **Streams EOS setting?** `processing.guarantee=exactly_once_v2`.
39. **Consumer ACLs?** Read on topic and Read on group.
40. **Outbox solves?** Dual writes between DB and Kafka.

## Self-quiz runner

```js run
const deck = [
  ["What replaced ZooKeeper, and in which version was ZooKeeper removed?", "KRaft; 4.0"],
  ["Default replica.lag.time.max.ms?", "30 s"],
  ["Default session.timeout.ms since 3.0?", "45 s"],
  ["Max in-flight requests with idempotence?", "5"],
  ["Committed offset after processing offset 41?", "42"],
];
// deterministic shuffle with a seeded LCG so output is stable
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const order = deck.map((c, i) => [rnd(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
order.forEach((i, n) => console.log(`${n + 1}. ${deck[i][0]}  ->  ${deck[i][1]}`));
```

## Exercise: grade answers

Write `grade(answers)` comparing each answer to the key (case-insensitive, trimmed). Return `"score X/Y"` followed by the numbers of wrong questions as `"wrong: 2,4"` (or `"wrong: none"`).

```js exercise id=grade
const key = ["partition", "consumers", "5", "read_committed", "42"];
function grade(answers) {
  // TODO
  return "score 0/5";
}
console.log(grade(["Partition", "consumers ", "5", "read_uncommitted", "41"]));
console.log(grade(["partition", "CONSUMERS", "5", "READ_COMMITTED", "42"]));
```

```text expect id=grade
score 3/5 wrong: 4,5
score 5/5 wrong: none
```

```js solution id=grade
const key = ["partition", "consumers", "5", "read_committed", "42"];
function grade(answers) {
  const wrong = [];
  key.forEach((k, i) => { if ((answers[i] ?? "").trim().toLowerCase() !== k) wrong.push(i + 1); });
  return `score ${key.length - wrong.length}/${key.length} wrong: ${wrong.length ? wrong.join(",") : "none"}`;
}
console.log(grade(["Partition", "consumers ", "5", "read_uncommitted", "41"]));
console.log(grade(["partition", "CONSUMERS", "5", "READ_COMMITTED", "42"]));
```

## Interview check

**Q: Why is Kafka fast?**
> Sequential appends and reads, OS page cache, batching and batch compression end to end, zero-copy for plaintext fetches, and minimal per-consumer broker state.

**Q: How does Kafka guarantee ordering?**
> Per partition only. Use a key so related records share a partition, keep idempotence on (≤ 5 in flight), and process each partition sequentially on the consumer.

**Q: Where are consumer offsets stored?**
> In the compacted internal topic `__consumer_offsets`, managed by the group coordinator.

**Q: What is the difference between acks=1 and acks=all?**
> acks=1 waits for the leader's write only; a leader crash can lose acked data. acks=all waits for every ISR replica; with min ISR ≥ 2 an acked record survives a single broker loss.

**Q: Name three things Kafka 4.0 changed.**
> ZooKeeper removed (KRaft only), KIP-848 consumer protocol GA, early-access share groups (KIP-932; production-ready in 4.2); also `linger.ms` default 5 ms, old protocol versions dropped (clients need 2.1+), and Streams `exactly_once` (v1) removed.
