# Kafka topic checklist (acceptance test for `content/kafka/`)

Sources consulted (2026-10):
- Apache Kafka 4.0.0 release announcement: https://kafka.apache.org/blog/2025/03/18/apache-kafka-4.0.0-release-announcement/
- Apache Kafka 4.0 upgrade notes: https://kafka.apache.org/40/getting-started/upgrade/
- Apache Kafka documentation (design, configs, semantics): https://kafka.apache.org/documentation/
- Red Hat, Streams for Apache Kafka 3.0 and Kafka 4 impact: https://access.redhat.com/articles/7099120
- Debezium issue on Strimzi 0.46 being KRaft-only: https://issues.redhat.com/browse/DBZ-9095
- DataVidhya Kafka interview questions: https://datavidhya.com/blog/kafka-data-engineering-interview-questions/
- techinterview.org, "Kafka interview questions that separate users from operators": https://www.techinterview.org/post/3233477380/kafka-interview-questions/
- Adaface Kafka interview questions: https://www.adaface.com/blog/kafka-interview-questions/
- SecondTalent, 30 advanced Kafka questions: https://www.secondtalent.com/?p=31692
- DataDriven, Kafka system design interview questions: https://datadriven.io/kafka-system-design-interview-questions

## Core topics (where covered)
1. Log vs queue model, replay, fan-out: 01/01
2. Brokers, topics, partitions, ordering scope: 02/01
3. Segments, offset/time indexes, offsets: 02/02
4. KRaft controller quorum vs ZooKeeper; 3.3 prod-ready, 3.9 last ZK line, 4.0 KRaft-only: 02/03
5. Leader/follower replication, ISR, replica.lag.time.max.ms: 03/01
6. acks=0/1/all and min.insync.replicas: 03/02
7. High watermark, LEO, unclean leader election: 03/03
8. Keyed partitioning (murmur2) and sticky partitioner: 04/01
9. batch.size, linger.ms, compression: 04/02
10. Idempotent producer, PID+sequence, retries, max.in.flight ordering: 04/03
11. Consumer groups, assignors (range, round-robin, sticky, cooperative-sticky): 05/01
12. Rebalancing: eager vs cooperative, static membership, KIP-848: 05/02
13. Offset commits, auto vs manual, at-most/at-least-once: 05/03
14. Consumer lag: 05/04
15. Transactions, read_committed, LSO: 06/01
16. Retention vs compaction, tombstones: 06/02
17. Schema Registry, Avro/Protobuf, compatibility modes: 06/03
18. Kafka Connect source/sink, Debezium CDC: 07/01
19. Kafka Streams KStream/KTable, ksqlDB: 07/02
20. Windowing, state stores, changelogs, EOS in Streams: 07/03
21. Node clients (kafkajs, node-rdkafka, confluent-kafka-javascript), Java client: 08/01
22. Spring Kafka: 08/02
23. Security: TLS, SASL mechanisms, ACLs: 08/03

## Senior topics
1. Partition count sizing and the cost of too many partitions: 09/01
2. Monitoring: URP, offline partitions, ISR shrink, lag: 09/02
3. Rebalance storms (max.poll.interval.ms vs session.timeout.ms): 05/02, 09/02
4. Poison pills, DLQ, retry topics, ordering trade-offs: 09/03
5. Kafka on Kubernetes/OpenShift with Strimzi / Streams for Apache Kafka: 09/04
6. Kafka vs RabbitMQ vs Pulsar vs SQS/Kinesis: 10/01
7. Transactional outbox + CDC, dual-write problem: 10/02
8. Event sourcing, CQRS, sagas: 10/03
9. Ordering guarantees end to end with retries: 04/03
10. EOS boundaries (only Kafka-to-Kafka; external sinks need idempotency): 06/01
11. Increasing partitions breaks key-to-partition mapping: 04/01, 09/01
12. Queues for Kafka (KIP-932) awareness: 10/01
13. Rack awareness and replica placement: 03/01, 09/04

## Top 20 asked questions
1. Why is Kafka fast? (sequential I/O, page cache, zero-copy, batching) — https://www.adaface.com/blog/kafka-interview-questions/
2. What is the ISR and how does a replica leave it? — https://datavidhya.com/blog/kafka-data-engineering-interview-questions/
3. acks=all with min.insync.replicas=1: is it durable? — https://www.techinterview.org/post/3233477380/kafka-interview-questions/
4. How does Kafka guarantee ordering? — https://www.adaface.com/blog/kafka-interview-questions/
5. How does exactly-once work? — https://datavidhya.com/blog/kafka-data-engineering-interview-questions/
6. What triggers a rebalance and how do you reduce its impact? — https://www.secondtalent.com/?p=31692
7. session.timeout.ms vs max.poll.interval.ms — https://datavidhya.com/blog/kafka-data-engineering-interview-questions/
8. More consumers than partitions? — https://www.adaface.com/blog/kafka-interview-questions/
9. At-least-once vs at-most-once: where do you commit? — https://www.wecreateproblems.com/interview-questions/kafka-interview-questions
10. What is log compaction and a tombstone? — https://www.adaface.com/blog/kafka-interview-questions/
11. What replaced ZooKeeper? — https://kafka.apache.org/blog/2025/03/18/apache-kafka-4.0.0-release-announcement/
12. What is the high watermark? — https://www.secondtalent.com/?p=31692
13. Unclean leader election trade-off — https://www.techinterview.org/post/3233477380/kafka-interview-questions/
14. How many partitions should a topic have? — https://datadriven.io/kafka-system-design-interview-questions
15. How do you handle a poison message? — https://www.techinterview.org/post/3233477380/kafka-interview-questions/
16. Schema evolution and compatibility modes — https://datavidhya.com/blog/kafka-data-engineering-interview-questions/
17. Kafka vs RabbitMQ — https://www.adaface.com/blog/kafka-interview-questions/
18. Design an outbox/CDC pipeline — https://datadriven.io/kafka-system-design-interview-questions
19. KStream vs KTable — https://datavidhya.com/learn/kafka-stream-processing/interview-prep/kafka-interview-questions/
20. Consumer lag is growing: diagnose it — https://www.techinterview.org/post/3233477380/kafka-interview-questions/

## Hands-on tasks (JS simulations)
1. Keyed partitioner with murmur2 (04/01)
2. Consumer-group assignors range / round-robin / sticky (05/01)
3. Offset-commit crash/replay timeline (05/03)
4. ISR/acks durability table (03/02)
5. Compaction simulator with tombstones (06/02)
6. Lag calculator (05/04)
7. Idempotent producer sequence dedupe (04/03)
8. High-watermark advancement (03/03)
9. Retry-topic / DLQ router (09/03)
10. Tumbling-window aggregation (07/03)

## Auditor additions (2026-10-26)

Sources checked: Apache Kafka 4.0 release announcement (https://kafka.apache.org/blog/2025/03/18/apache-kafka-4.0.0-release-announcement/), Kafka 4.1 and 4.3 upgrade notes (https://kafka.apache.org/41/getting-started/upgrade/, https://kafka.apache.org/43/getting-started/upgrade/), Kafka Streams 4.0 upgrade guide (https://kafka.apache.org/40/streams/upgrade-guide/), Strimzi CHANGELOG (https://github.com/strimzi/strimzi-kafka-operator/blob/main/CHANGELOG.md), KIP-833 (https://cwiki.apache.org/confluence/display/KAFKA/KIP-833%3A+Mark+KRaft+as+Production+Ready), Kafka 3.5 ZooKeeper docs (https://kafka.apache.org/35/operations/zookeeper), Confluent 3.0 release blog (KIP-679), 88-question Kafka interview list (https://blocks-images-prod.btw.so/88-kafka-interview-questions-to-hire-top-engineers-17502963597764go.pdf), kafkajs GitHub repo.

### Core additions
24. Consumer fetch tuning: fetch.min.bytes, fetch.max.wait.ms, max.partition.fetch.bytes, fetch.max.bytes: 09/05
25. HW propagation lag and leader epochs (KIP-101): 03/03

### Senior additions
14. KIP-966 eligible leader replicas (preview 4.0, default for new clusters 4.1): 06/04, 03/03
15. KIP-890 hanging/zombie transactions, part 1 verification and part 2 epoch bump: 06/04, 06/01
16. KIP-932 share groups in depth (record states, locks, delivery count; production-ready 4.2): 06/04
17. KIP-1071 Streams rebalance protocol and the 4.0 to 4.3 timeline: 06/04
18. Client quotas (bandwidth, request, mutation) and throttling: 09/05
19. Tiered storage (KIP-405) configuration and limits: 09/05, 09/01
20. Strimzi v1 CRD API migration (0.49 introduced, 1.0 removed v1beta2): 09/04
21. Rolling assignor migration: EAGER fallback and INCONSISTENT_GROUP_PROTOCOL; classic to KIP-848 conversion: 05/02

### Hands-on additions
11. KIP-890 epoch fencing of a late transactional write (06/04)
12. Share-partition record state machine (06/04)
13. Quota throttle-time calculation (09/05)
