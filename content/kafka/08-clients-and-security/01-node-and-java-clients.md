---
title: Node.js and Java clients
description: kafkajs, node-rdkafka and Confluent's JavaScript client, the Java client threading model, and the client settings that matter in production.
minutes: 18
objectives:
  - Write a producer and a consumer in kafkajs and in Java
  - Compare kafkajs, node-rdkafka and confluent-kafka-javascript
  - Explain the single-threaded poll model and graceful shutdown
---

## Explain it like I'm 10

Programs talk to Kafka through client libraries. This lesson compares the Node.js options and explains how the Java client uses threads, plus the client settings that matter most in production.

Think of different brands of walkie-talkie that all speak to the same radio tower. Some are lighter, some are better maintained, some have more features. You pick one that is still supported and works well with your app.

Tiny example: a Node service using kafkajs processes each partition in order but runs partitions in parallel, so partition 0 and partition 1 can be handled at the same time while each stays ordered. In Java, the consumer is not safe to share between threads, so you either run one consumer per thread or hand records to worker threads carefully and commit only finished offsets.

Words to know:
- **Client library**: code your app uses to talk to Kafka.
- **kafkajs / node-rdkafka / Confluent JS client**: Node.js options with different maintenance status and engines.
- **librdkafka**: a C library some clients wrap.
- **Thread**: one line of execution inside a program.
- **Per-partition worker**: one worker handling each partition in order.
- **Poll loop**: the repeated "fetch records" call a consumer makes.

## Choosing a Node client (status as of late 2026; verify before you adopt)

| Client | Implementation | Notes |
|---|---|---|
| `kafkajs` | Pure JavaScript | Easiest install, nice async API. Last npm release is 2.2.4 (February 2023). The GitHub repo is not archived and still says it is run by a small volunteer group, but nothing has shipped since. In practice it is in maintenance limbo: no KIP-848 consumer protocol, no share groups, no KIP-890 transaction v2, and no fixes for newer broker versions. |
| `node-rdkafka` | Native binding to librdkafka (C) | Fast and feature-complete, but native builds and a callback/stream API. |
| `@confluentinc/kafka-javascript` | librdkafka-based, from Confluent (GA 2024) | Offers a KafkaJS-compatible promise API and a node-rdkafka-compatible API; the migration path for kafkajs users. |

Remember the partitioner difference from module 04: librdkafka defaults to `consistent_random` (CRC32); set `partitioner: 'murmur2_random'` to match Java.

## kafkajs (static)

```js
// producer.js
const { Kafka, CompressionTypes } = require("kafkajs");
const kafka = new Kafka({ clientId: "checkout", brokers: ["kafka-0:9092", "kafka-1:9092"],
  ssl: true, sasl: { mechanism: "scram-sha-512", username: process.env.KAFKA_USER, password: process.env.KAFKA_PASS } });

const producer = kafka.producer({ idempotent: true, maxInFlightRequests: 5 });
await producer.connect();
await producer.send({
  topic: "orders", acks: -1, compression: CompressionTypes.GZIP,
  messages: [{ key: order.customerId, value: JSON.stringify(order), headers: { "event-type": "OrderPlaced" } }],
});

// consumer.js
const consumer = kafka.consumer({ groupId: "billing", sessionTimeout: 45000 });
await consumer.connect();
await consumer.subscribe({ topics: ["orders"], fromBeginning: false });
await consumer.run({
  autoCommit: true,                        // commits resolved offsets periodically
  eachMessage: async ({ topic, partition, message, heartbeat }) => {
    await handle(JSON.parse(message.value.toString()));   // offset resolved only after this resolves
  },
});
for (const sig of ["SIGTERM", "SIGINT"]) process.once(sig, async () => { await consumer.disconnect(); process.exit(0); });
```

In kafkajs `eachMessage` runs messages of a partition **sequentially**; `partitionsConsumedConcurrently` processes several partitions in parallel while keeping per-partition order. The offset of a message is committed only after its handler resolves, which is at-least-once. A handler that throws makes kafkajs retry with backoff and, after retries are exhausted, restart the consumer, which is how a poison pill turns into a crash loop.

## Java client (static)

```java
Properties p = new Properties();
p.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, "kafka-0:9092");
p.put(ConsumerConfig.GROUP_ID_CONFIG, "billing");
p.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
p.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
p.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);
p.put(ConsumerConfig.MAX_POLL_RECORDS_CONFIG, 200);

KafkaConsumer<String, String> consumer = new KafkaConsumer<>(p);
Runtime.getRuntime().addShutdownHook(new Thread(consumer::wakeup));   // the only thread-safe method
try {
  consumer.subscribe(List.of("orders"));
  while (true) {
    for (ConsumerRecord<String, String> r : consumer.poll(Duration.ofMillis(500))) handle(r);
    consumer.commitSync();
  }
} catch (WakeupException e) {
  // shutting down
} finally {
  consumer.close();     // commits (if auto), leaves the group promptly
}
```

* `KafkaConsumer` is **not thread-safe**; one consumer per thread. `wakeup()` is the only method safe to call from another thread. `KafkaProducer` **is** thread-safe and should be shared.
* With the classic protocol a background thread sends heartbeats; the new `group.protocol=consumer` implementation (4.0) moves network I/O to a background thread entirely.
* Always `close()` the producer (flushes buffered records) and consumer (leaves the group, avoiding a session-timeout wait).

## Simulating a per-partition worker model

```js run
// Partition-concurrent processing with order preserved per partition, like kafkajs
// partitionsConsumedConcurrently. Each message takes `cost` virtual ms; partitions run in parallel.
const batch = { 0: [["a", 30], ["b", 10]], 1: [["c", 5], ["d", 5]], 2: [["e", 50]] };
function schedule(batch, concurrency) {
  const parts = Object.keys(batch); const freeAt = Array(concurrency).fill(0); const log = [];
  for (const p of parts) {
    const w = freeAt.indexOf(Math.min(...freeAt));
    let t = freeAt[w];
    for (const [m, cost] of batch[p]) { t += cost; log.push({ t, msg: `p${p}:${m}` }); }
    freeAt[w] = t;
  }
  return { finish: Math.max(...freeAt), order: log.sort((x, y) => x.t - y.t || x.msg.localeCompare(y.msg)).map(x => x.msg).join(" ") };
}
console.log("concurrency 1:", JSON.stringify(schedule(batch, 1)));
console.log("concurrency 3:", JSON.stringify(schedule(batch, 3)));
```

Within each partition, `a` before `b` and `c` before `d` hold in both runs; only cross-partition interleaving changes.

## Exercise: config review

Write `review(cfg)` returning a sorted array of warnings for a producer config object: `"acks"` if `acks` is not `"all"`/`-1`, `"idempotence"` if `enableIdempotence === false`, `"inflight"` if `maxInFlight > 5`, `"timeout"` if `deliveryTimeoutMs < lingerMs + requestTimeoutMs`, `"partitioner"` if `client === "librdkafka"` and `partitioner !== "murmur2_random"`.

```js exercise id=client-review
function review(cfg) {
  const w = [];
  // TODO
  return w.sort();
}
console.log(review({ acks: "1", enableIdempotence: true, maxInFlight: 5, deliveryTimeoutMs: 120000, lingerMs: 5, requestTimeoutMs: 30000 }));
console.log(review({ acks: -1, enableIdempotence: false, maxInFlight: 10, deliveryTimeoutMs: 20000, lingerMs: 5, requestTimeoutMs: 30000, client: "librdkafka", partitioner: "consistent_random" }));
console.log(review({ acks: "all", maxInFlight: 5, deliveryTimeoutMs: 120000, lingerMs: 5, requestTimeoutMs: 30000, client: "librdkafka", partitioner: "murmur2_random" }));
```

```text expect id=client-review
[
  "acks"
]
[
  "idempotence",
  "inflight",
  "partitioner",
  "timeout"
]
[]
```

```js solution id=client-review
function review(cfg) {
  const w = [];
  if (cfg.acks !== "all" && cfg.acks !== -1) w.push("acks");
  if (cfg.enableIdempotence === false) w.push("idempotence");
  if (cfg.maxInFlight > 5) w.push("inflight");
  if (cfg.deliveryTimeoutMs < cfg.lingerMs + cfg.requestTimeoutMs) w.push("timeout");
  if (cfg.client === "librdkafka" && cfg.partitioner !== "murmur2_random") w.push("partitioner");
  return w.sort();
}
console.log(review({ acks: "1", enableIdempotence: true, maxInFlight: 5, deliveryTimeoutMs: 120000, lingerMs: 5, requestTimeoutMs: 30000 }));
console.log(review({ acks: -1, enableIdempotence: false, maxInFlight: 10, deliveryTimeoutMs: 20000, lingerMs: 5, requestTimeoutMs: 30000, client: "librdkafka", partitioner: "consistent_random" }));
console.log(review({ acks: "all", maxInFlight: 5, deliveryTimeoutMs: 120000, lingerMs: 5, requestTimeoutMs: 30000, client: "librdkafka", partitioner: "murmur2_random" }));
```

## Interview check

**Q: Which Node.js Kafka client would you choose today?**
> For new work, a librdkafka-based client: `@confluentinc/kafka-javascript` (KafkaJS-compatible API, maintained) or `node-rdkafka`. kafkajs is pleasant but has had no release since 2.2.4 (Feb 2023). The repo is not formally archived, so the precise answer is "stalled, not deprecated". Existing kafkajs code can migrate with little rewriting through the `KafkaJS` namespace of `@confluentinc/kafka-javascript` (`require('@confluentinc/kafka-javascript').KafkaJS`, with config moved under a `kafkaJS: {}` block).

**Q: Is KafkaConsumer thread-safe?**
> No. Use one consumer per thread; only `wakeup()` may be called from another thread. KafkaProducer is thread-safe and meant to be shared.

**Q: How do you shut a consumer down cleanly?**
> Stop the loop (Java: `wakeup()` from a shutdown hook, catch `WakeupException`), commit processed offsets, then `close()` so it leaves the group immediately instead of waiting for session timeout. In Node, handle SIGTERM and `await consumer.disconnect()`.

**Q: How does kafkajs keep ordering while processing in parallel?**
> `partitionsConsumedConcurrently` runs different partitions concurrently but each partition's messages sequentially.

**Q: Why do Java and Node producers sometimes disagree on partitions?**
> librdkafka's default partitioner is `consistent_random` (CRC32) while Java uses murmur2. Configure `murmur2_random` in librdkafka-based clients.
