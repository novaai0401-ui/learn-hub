# Kafka track audit (2026-10-26)

Auditor: independent pass under `audit-brief.md`. Grades come from reading lesson text. Verify: `npm run verify:content -- kafka --run-cells`.

## Final scores

| Area | Items | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| Core | 25 (23 + 2 added) | 25 | 0 | 0 | 100% |
| Senior | 21 (13 + 8 added) | 21 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 13 (10 + 3 added) | 13 | 0 | 0 | 100% |

### Round history

| Round | Core | Senior | Top-20 | Hands-on | Verify |
|---|---|---|---|---|---|
| 0, author's list as given | 23 items: 19 C / 4 P = 82.6% (7, 12 and 15 hedged or incomplete; 21 kafkajs status vague) | 13 items: 11 C / 2 P (5 Strimzi API, 12 share groups stale) = 84.6% | 20/20 C = 100% | 10/10 C = 100% | 35 lessons, 36 passed, 0 failed |
| 1, after checklist additions (before fill) | 25 items: 19 C / 4 P / 2 M = 76.0% | 21 items: 12 C / 6 P / 3 M = 57.1% (ELR, KIP-890 and rolling migration hedged; tiered storage and Strimzi partial; KIP-1071, quotas and the 4.x timeline missing) | 100% | 10/13 = 76.9% (3 new tasks missing) | |
| 2, after fill | 25/25 = 100% | 21/21 = 100% | 20/20 = 100% | 13/13 = 100% | 37 lessons, 39 exercises, 39 passed, 0 failed, 0 structural problems, 0 run-cell warnings |

| 3, full-read pass (coordinator request) | 25/25 = 100% | 21/21 = 100% | 20/20 = 100% | 13/13 = 100% | 37 lessons, 39 exercises, 39 passed, 0 failed, 0 structural problems, 0 run-cell warnings |

Three rounds. Round 1 was audit and fill, round 2 the re-grade. In round 3 I read the prose of all 37 lessons in full, not only the ones graded from headings or grep. No item was shallow enough to downgrade, so no grade changed. Round 3 also fixed one prose/output mismatch (below) and added release dates.

### Round 3 checks

- **Full read**: read the prose and interview checks of every lesson, 01/01 to 11/03 (code fences were run separately, see below). Facts re-checked along the way included the KRaft timeline dates, KIP-392, KIP-441, KIP-610, KIP-618, KIP-768, Spring Kafka `DefaultErrorHandler` (2.8) and retry-topic suffixing, RabbitMQ Streams (3.9), and Kinesis and SQS limits. No errors found.
- **murmur2 against the real source**: fetched `clients/src/test/java/org/apache/kafka/common/utils/UtilsTest.java` (trunk) from apache/kafka. `testMurmur2` contains exactly the 6 vectors I had: `"21"` -973932308, `"foobar"` -790332482, `"a-little-bit-long-string"` -985981536, `"a-little-bit-longer-string"` -1486304829, `"lkjh234lh9fiuh90y23oiuhsafujhadof229phr9h19h89h8"` -58897971, `{'a','b','c'}` 479470107. The JS port in 04/01 reproduces all 6 with UTF-8 bytes, so it needed no fix.
- **Release dates** from the kafka.apache.org downloads page: 4.0.0 18 Mar 2025, 4.1.0 2 Sep 2025, 4.2.0 17 Feb 2026, 4.3.0 22 May 2026 (latest patches: 4.2.2 on 29 Sep 2026, 4.3.1 on 25 Jun 2026). Added to the 06/04 timeline table header.
- **Run-cell output against prose**: a scratchpad script (`kafka-runcells.mjs`) ran all 37 `js run` cells in the track with node and printed each output next to the prose that follows it. I compared every cell against the surrounding text, so the check covers all 37 lessons, not just the changed ones. One mismatch:
  - 09/05 fetch-tuning cell: the interview answer said a busy topic "fills almost instantly", but the cell prints 66 ms for 64 KiB at 1 MB/s. I added a reading paragraph with the real numbers, rewrote the interview answer to say "tens of milliseconds (about 66 ms)", and noted that real `fetch.min.bytes` counts across all partitions in a fetch.
  - All other cells matched their claims. Examples: range 4/2 and round-robin 3/3; the timeline with duplicates [4,5] and lost [6,7]; read_committed stopping at the LSO 6; `a@4` kept and `a@2` dropped in the tumbling window; 90.7 TB and 25.2 TB in the capacity cell; the outbox charging 3 orders for 4 events; the ELR run.

## Per-item grades (final)

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Log vs queue, replay, fan-out | C | 01/01 "What Kafka is", exercise |
| 2 | Brokers/topics/partitions, ordering scope | C | 02/01 "Partitions are the whole game" |
| 3 | Segments, indexes, offsets | C | 02/02 "On disk", "Finding offset N" |
| 4 | KRaft vs ZooKeeper timeline | C | 02/03 "Version timeline", "Quorum maths" |
| 5 | Replication, ISR, replica.lag.time.max.ms | C | 03/01 "ISR membership" |
| 6 | acks and min.insync.replicas | C | 03/02 "acks", "Durability table" |
| 7 | HW, LEO, unclean election | C (was P) | 03/03 "LEO and HW" (new propagation/leader-epoch paragraph), "Unclean leader election" (ELR paragraph) |
| 8 | murmur2 and sticky partitioner | C | 04/01 "The rules", "murmur2 in JS" |
| 9 | batch.size, linger.ms, compression | C | 04/02 "The producer pipeline", "Compression" |
| 10 | Idempotent producer, ordering | C | 04/03 "How idempotence works" (4.0 ConfigException and KAFKA-13598 added) |
| 11 | Groups and assignors | C | 05/01 "The assignors" |
| 12 | Eager/cooperative/static/KIP-848 | C (was P) | 05/02, rewritten migration answer in "Interview check" |
| 13 | Offset commits and delivery semantics | C | 05/03 "Placement decides semantics", "Crash/replay timeline" |
| 14 | Consumer lag | C | 05/04 |
| 15 | Transactions, read_committed, LSO | C (was P) | 06/01 "What happens underneath" (KIP-890 bullet corrected), 06/04 "KIP-890" |
| 16 | Retention, compaction, tombstones | C | 06/02 |
| 17 | Schema Registry compatibility | C | 06/03 "Compatibility modes" |
| 18 | Connect and Debezium | C | 07/01 |
| 19 | Streams KStream/KTable, ksqlDB | C | 07/02 "Stream-table duality" |
| 20 | Windowing, state stores, EOS | C | 07/03 |
| 21 | Node and Java clients | C (was P) | 08/01 "Choosing a Node client" table and interview answer (kafkajs status made precise) |
| 22 | Spring Kafka | C | 08/02 |
| 23 | TLS, SASL, ACLs | C | 08/03 |
| 24 | Fetch tuning (added) | C | 09/05 "Consumer fetch tuning" |
| 25 | HW propagation and leader epochs (added) | C | 03/03 "LEO and HW", last paragraph |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Partition sizing | C | 09/01 "Partition count formula", "Costs of too many partitions" |
| 2 | Monitoring | C | 09/02 "Metrics that matter" |
| 3 | Rebalance storms | C | 05/02 "Triggers", 09/02 "Rebalance storms" |
| 4 | Poison pills, DLQ, retry topics | C | 09/03 |
| 5 | Strimzi / Streams for Apache Kafka | C (was P) | 09/04 YAML now `v1`, new "CRD API versions" table and interview Q |
| 6 | Kafka vs RabbitMQ/Pulsar/SQS/Kinesis | C | 10/01 |
| 7 | Outbox and CDC | C | 10/02 |
| 8 | Event sourcing, CQRS, sagas | C | 10/03 |
| 9 | End-to-end ordering with retries | C | 04/03 "Ordering rules to quote" |
| 10 | EOS boundaries | C | 06/01 "Where exactly-once ends" |
| 11 | Adding partitions remaps keys | C | 02/01 "Adding partitions", exercise |
| 12 | KIP-932 awareness | C (was P, stale) | 10/01 "Queues for Kafka", 01/01, 06/04 |
| 13 | Rack awareness | C | 02/01 "Replica placement" (KIP-392), 09/04 |
| 14 | KIP-966 ELR (added) | C | 06/04 "KIP-966", run cell; 03/03 |
| 15 | KIP-890 (added) | C | 06/04 "KIP-890", exercise kip890-fencing |
| 16 | Share groups in depth (added) | C | 06/04 "KIP-932", exercise share-states |
| 17 | KIP-1071 and 4.0 to 4.3 timeline (added) | C | 06/04 "Why this lesson exists" table, "KIP-1071" |
| 18 | Quotas (added) | C | 09/05 "Client quotas", exercise quota-throttle |
| 19 | Tiered storage (added) | C | 09/05 "Tiered storage", 09/01 |
| 20 | Strimzi v1 API migration (added) | C | 09/04 "CRD API versions" |
| 21 | Rolling assignor migration (added) | C | 05/02 interview Q on migration |

### Top-20 questions
All Covered: 1 01/01 "Why that is fast"; 2 03/01; 3 03/02 durability table; 4 04/03 and 02/01; 5 06/01 and 07/03; 6 05/02; 7 05/02 "Triggers"; 8 05/01 interview Q; 9 05/03; 10 06/02; 11 02/03; 12 03/03; 13 03/03 (now including ELR); 14 09/01; 15 09/03; 16 06/03; 17 10/01; 18 10/02; 19 07/02; 20 05/04 and 11/02 "Scenario 3".

### Hands-on
| # | Task | Grade | Where |
|---|---|---|---|
| 1 | murmur2 partitioner | C | 04/01 run cell, exercise hot-partition |
| 2 | Assignors | C | 05/01 run cell, exercise sticky-assign |
| 3 | Offset commit crash/replay | C | 05/03 run cell, exercise safe-commit |
| 4 | ISR/acks table | C | 03/02 exercises classify-acks, min-rf |
| 5 | Compaction | C | 06/02 run cell, exercise rebuild-table |
| 6 | Lag | C | 05/04 exercise lag-report |
| 7 | Idempotent dedupe | C | 04/03 exercise seq-dedupe |
| 8 | HW advancement | C | 03/03 run cell, exercise unclean-loss |
| 9 | DLQ router | C | 09/03 exercise |
| 10 | Tumbling window | C | 07/03 run cell |
| 11 | KIP-890 fencing (added) | C | 06/04 exercise kip890-fencing |
| 12 | Share-group states (added) | C | 06/04 exercise share-states |
| 13 | Quota throttle (added) | C | 09/05 exercise quota-throttle |

## Hand-checked expected outputs (independent of the author's solutions)

1. **murmur2**: the JS port reproduces every vector in Kafka's `UtilsTest.testMurmur2` (`"21"` -> -973932308, `"foobar"` -> -790332482, `"a-little-bit-long-string"` -> -985981536, `"a-little-bit-longer-string"` -> -1486304829, the 48-char string -> -58897971, `abc` -> 479470107). Sample keys on 6 partitions: user-1 -> 2, user-2 -> 2, user-3 -> 5, order-42 -> 0. hot-partition on 4 partitions: a -> 3, b -> 2, c -> 3, d -> 2, e -> 1, so [0,190,320,490] and p3. Correct.
2. **Range** (orders 3, payments 3, c1/c2): c1 gets orders-0,1 and payments-0,1; c2 gets orders-2 and payments-2. **Round-robin**: 3/3. Both correct.
3. **sticky-assign**: quotas 2/2/2, c1 keeps t-0,t-2, c2 keeps t-1,t-3, c3 gets t-4,t-5, 2 moved. The claim that round-robin from scratch moves 4 is also correct.
4. **HW run cell**: HW = min LEO across the ISR each round, acks released when HW >= batch end. Consistent with the definition. Added the real-Kafka one-round fetch lag and leader epochs.
5. **unclean-loss**: (100,95,80) -> 15 committed and 5 uncommitted lost; (100,95,98) -> 0 and 2. Correct.
6. **At-least-once timeline** (commit every 4, crash before 6): committed 4, replays 4 and 5. **At-most-once**: commit 8 before processing chunk 4-7, so 6 and 7 are lost. Correct.
7. **safe-commit**: p0 13 (gap at 13), p1 54. Correct contiguous-watermark semantics.
8. **seq-dedupe**: matches broker behaviour: duplicate for seq <= last within the 5 cached batches, OutOfOrderSequence for a gap. aXbYZ, ok,ok,ok,dup,gap,ok,ok,dup. Correct.
9. **lag-report**: 610 total, orders-1, 200000 ms. Correct.
10. **rebalance-cause**, **classify-acks**, **min-rf**, **pdb-max**, **rebuild-table**: hand-traced; all correct.
11. New exercises (kip890-fencing, share-states, quota-throttle) were traced by hand before running.

No existing solution encoded wrong behaviour, so no expected output changed.

## Fact corrections made

1. 06/01: "Kafka 4.0 (KIP-890 part 1)" was wrong. Part 1 (partition-leader verification) shipped in 3.6. Part 2 (epoch bump per transaction, transaction v2) completed in 4.0.
2. 10/01, 01/01, 11/01: share groups were described as early access only. Corrected: early access in 4.0, preview in 4.1, **production-ready in 4.2** (4.3 upgrade notes).
3. 03/03: the KIP-966 hedge was replaced with the actual status: preview in 4.0, enabled by default for new clusters in 4.1, plus the cluster-level `min.insync.replicas` requirement.
4. 09/04: the Strimzi YAML used `v1beta2`, which is removed in Strimzi 1.0. Changed to `v1`. Added the 0.46/0.48/0.49/1.0/1.1 timeline (CHANGELOG). Removed the now-unneeded `strimzi.io/kraft` and `node-pools` annotations and kept a comment explaining them.
5. 08/01: the kafkajs status was "effectively unmaintained". Made precise: last release 2.2.4 in Feb 2023, repo not archived, no KIP-848/share-group/transaction-v2 support, migration via the `KafkaJS` namespace of `@confluentinc/kafka-javascript`.
6. 04/03: the vague "early 3.0/3.1 patch bugs" became KAFKA-13598 (default not applied in 3.0.0/3.1.0, fixed in 3.0.1/3.1.1/3.2.0). Added the 4.0 change: `max.in.flight` > 5 with idempotence is now a ConfigException, not a silent fallback.
7. 05/02: the migration answer said the group stays eager "while any member lacks cooperative". The real mechanism: a client whose assignor list contains any eager-only assignor runs the EAGER protocol itself. Bounce 2, which removes Range, switches each client to COOPERATIVE. Added INCONSISTENT_GROUP_PROTOCOL and the classic-to-KIP-848 online conversion (`group.consumer.migration.policy`).

## Version facts confirmed

| Claim in track | Status | Source |
|---|---|---|
| KRaft production-ready in 3.3 | confirmed | KIP-833 |
| ZooKeeper deprecated in 3.5 | confirmed | kafka.apache.org/35/operations/zookeeper |
| ZooKeeper removed in 4.0 (Mar 2025) | confirmed | 4.0 release announcement, 4.0 upgrade notes |
| KIP-848 GA in 4.0 | confirmed (clients opt in with `group.protocol=consumer`) | 4.0 announcement |
| `linger.ms` default 5 ms in 4.0 | confirmed (KIP-1030) | 4.1 doc upgrade notes, 4.0 section |
| `acks=all` and idempotence default since 3.0 | confirmed (KIP-679), with the KAFKA-13598 caveat | Confluent 3.0 blog, 3.2 upgrade notes |
| Streams `exactly_once` (v1) removed in 4.0 | confirmed: "eos-v1 ... is no longer supported" | Streams 4.0 upgrade guide |
| Strimzi 0.46 KRaft-only | confirmed | Strimzi CHANGELOG 0.46.0 |

## New lessons

- `content/kafka/06-semantics-and-storage/04-kafka-4x-elr-transactions-v2-share-groups.md` (ELR run cell, 2 exercises)
- `content/kafka/09-operations/05-quotas-fetch-tuning-tiered-storage.md` (run cell, 1 exercise)

## Checklist additions

See "## Auditor additions" in `audit/topics/kafka.md`: 2 core, 8 senior, 3 hands-on.

## Final verify

`37 lessons, 39 exercises, 39 passed, 0 failed, 0 structural problems, 0 run-cell warnings`
