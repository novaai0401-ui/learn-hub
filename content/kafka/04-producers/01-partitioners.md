---
title: Partitioners - keyed and sticky
description: How the Java producer picks a partition with murmur2 for keyed records and the sticky strategy for keyless ones, and why it matters for ordering and skew.
minutes: 16
objectives:
  - Compute a keyed partition with murmur2 the way the Java client does
  - Explain the sticky partitioner for null keys and why it replaced round-robin
  - Diagnose hot partitions caused by key skew
---

## Explain it like I'm 10

When a producer sends a record, something must decide which partition it goes into. That chooser is the partitioner. Records with a key always go to the same partition; records without a key are spread out in batches.

Think of sorting letters into pigeonholes by the first letter of the surname. Every "Garcia" letter lands in the same hole, so they stay in order. Letters with no name get dropped into whichever hole is currently being filled, and when that bundle is full you move to the next hole.

Tiny example: with 6 partitions, key "user-42" hashes to some number; that number modulo 6 is 4, so every user-42 record goes to partition 4. If one key is huge, like a celebrity account, partition 4 gets overloaded: a hot partition.

Words to know:
- **Partitioner**: the logic picking a partition for each record.
- **Key**: the value used to choose a partition.
- **Hash / murmur2**: turning a key into a number; murmur2 is the Java client's recipe.
- **Modulo**: the remainder after dividing, used to map the number to a partition.
- **Sticky partitioning**: keyless records fill one partition's batch before moving on.
- **Hot partition / skew**: one partition getting much more traffic than others.

## The rules (Java client, 3.3+)

1. If the record specifies a partition, use it.
2. If it has a **key**: `toPositive(murmur2(keyBytes)) % numPartitions`. Same key, same partition count, same partition, forever.
3. If it has **no key**: the built-in **sticky** partitioner. It sends to one partition until a batch for it is ready (`batch.size` filled or `linger.ms` elapsed), then switches. Since 3.3 (KIP-794) the choice of next partition is **adaptive**: it favours brokers that are responding faster (`partitioner.adaptive.partitioning.enable=true`, `partitioner.availability.timeout.ms`).

History worth knowing: before 2.4 keyless records went **round-robin** record by record, producing many tiny batches. 2.4 (KIP-480) introduced sticky partitioning, which cut latency because batches fill faster. 3.3 deprecated the `DefaultPartitioner` and `UniformStickyPartitioner` classes in favour of the built-in logic when `partitioner.class` is not set.

> Different clients hash differently. librdkafka (and so node-rdkafka, confluent-kafka-javascript, Go and Python Confluent clients) defaults to `consistent_random` (CRC32), not murmur2. Set `partitioner=murmur2_random` in librdkafka to match Java producers writing the same keys. KafkaJS's `DefaultPartitioner` is murmur2-compatible with Java; its `LegacyPartitioner` (the pre-2.0 default) was not.

## murmur2 in JS

This is a port of Kafka's `Utils.murmur2` (seed `0x9747b28c`). It takes bytes; the demo uses ASCII keys so `charCodeAt` equals the UTF-8 byte. That is the only simplification.

```js run
function murmur2(bytes) {
  const m = 0x5bd1e995, r = 24, len = bytes.length;
  let h = (0x9747b28c ^ len) | 0;
  const len4 = len >> 2;
  for (let i = 0; i < len4; i++) {
    const i4 = i * 4;
    let k = (bytes[i4] & 0xff) | ((bytes[i4 + 1] & 0xff) << 8) | ((bytes[i4 + 2] & 0xff) << 16) | ((bytes[i4 + 3] & 0xff) << 24);
    k = Math.imul(k, m); k ^= k >>> r; k = Math.imul(k, m);
    h = Math.imul(h, m); h ^= k;
  }
  const tail = len & ~3;
  switch (len % 4) {
    case 3: h ^= (bytes[tail + 2] & 0xff) << 16;
    case 2: h ^= (bytes[tail + 1] & 0xff) << 8;
    case 1: h ^= bytes[tail] & 0xff; h = Math.imul(h, m);
  }
  h ^= h >>> 13; h = Math.imul(h, m); h ^= h >>> 15;
  return h | 0;
}
const ascii = s => [...s].map(c => c.charCodeAt(0));
const partitionFor = (key, n) => (murmur2(ascii(key)) & 0x7fffffff) % n;   // toPositive = & 0x7fffffff
for (const key of ["user-1", "user-2", "user-3", "order-42", "user-1"]) {
  console.log(`${key.padEnd(8)} -> partition ${partitionFor(key, 6)}`);
}
```

## Sticky for null keys

```js run
// Sticky partitioner simplification: stick to one partition until its batch holds `batchSize` records,
// then move on. Real Kafka measures bytes and also switches when linger.ms fires, and the adaptive
// version weights the choice by broker queue sizes; here we cycle with a seeded PRNG.
let seed = 42;
const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
function sticky(records, partitions, batchSize) {
  let current = Math.floor(rand() * partitions), inBatch = 0;
  const batches = [];
  for (const r of records) {
    if (inBatch === batchSize) {
      let next; do { next = Math.floor(rand() * partitions); } while (next === current && partitions > 1);
      current = next; inBatch = 0;
    }
    if (inBatch === 0) batches.push({ partition: current, records: [] });
    batches[batches.length - 1].records.push(r); inBatch++;
  }
  return batches;
}
const recs = Array.from({ length: 10 }, (_, i) => `r${i}`);
sticky(recs, 3, 4).forEach(b => console.log(`p${b.partition}: ${b.records.join(",")}`));
console.log("round-robin would send 10 batches of 1 record each");
```

## Hot partitions

A keyed topic is only as balanced as its key distribution. One tenant producing 40% of traffic means one partition (and one consumer) gets 40%. Fixes: a better key (e.g. `tenant:entity`), salting the hot key (`tenant#0..7`, accepting that order is now per salt bucket), or a custom partitioner.

## Exercise: find the hot partition

Using `partitionFor` (murmur2, as above), compute record counts per partition for the traffic below on 4 partitions, and print the counts array plus the index of the hottest partition.

```js exercise id=hot-partition
function murmur2(bytes) {
  const m = 0x5bd1e995, r = 24, len = bytes.length;
  let h = (0x9747b28c ^ len) | 0;
  for (let i = 0; i < len >> 2; i++) {
    const i4 = i * 4;
    let k = (bytes[i4] & 0xff) | ((bytes[i4 + 1] & 0xff) << 8) | ((bytes[i4 + 2] & 0xff) << 16) | ((bytes[i4 + 3] & 0xff) << 24);
    k = Math.imul(k, m); k ^= k >>> r; k = Math.imul(k, m); h = Math.imul(h, m); h ^= k;
  }
  const tail = len & ~3;
  switch (len % 4) { case 3: h ^= (bytes[tail + 2] & 0xff) << 16; case 2: h ^= (bytes[tail + 1] & 0xff) << 8; case 1: h ^= bytes[tail] & 0xff; h = Math.imul(h, m); }
  h ^= h >>> 13; h = Math.imul(h, m); h ^= h >>> 15;
  return h | 0;
}
const partitionFor = (key, n) => (murmur2([...key].map(c => c.charCodeAt(0))) & 0x7fffffff) % n;
const traffic = { "tenant-a": 400, "tenant-b": 120, "tenant-c": 90, "tenant-d": 200, "tenant-e": 190 };
function load(traffic, n) {
  const counts = new Array(n).fill(0);
  // TODO: add each tenant's count to its partition
  return counts;
}
const counts = load(traffic, 4);
console.log(counts);
console.log(`hottest: p${counts.indexOf(Math.max(...counts))}`);
```

```text expect id=hot-partition
[
  0,
  190,
  320,
  490
]
hottest: p3
```

```js solution id=hot-partition
function murmur2(bytes) {
  const m = 0x5bd1e995, r = 24, len = bytes.length;
  let h = (0x9747b28c ^ len) | 0;
  for (let i = 0; i < len >> 2; i++) {
    const i4 = i * 4;
    let k = (bytes[i4] & 0xff) | ((bytes[i4 + 1] & 0xff) << 8) | ((bytes[i4 + 2] & 0xff) << 16) | ((bytes[i4 + 3] & 0xff) << 24);
    k = Math.imul(k, m); k ^= k >>> r; k = Math.imul(k, m); h = Math.imul(h, m); h ^= k;
  }
  const tail = len & ~3;
  switch (len % 4) { case 3: h ^= (bytes[tail + 2] & 0xff) << 16; case 2: h ^= (bytes[tail + 1] & 0xff) << 8; case 1: h ^= bytes[tail] & 0xff; h = Math.imul(h, m); }
  h ^= h >>> 13; h = Math.imul(h, m); h ^= h >>> 15;
  return h | 0;
}
const partitionFor = (key, n) => (murmur2([...key].map(c => c.charCodeAt(0))) & 0x7fffffff) % n;
const traffic = { "tenant-a": 400, "tenant-b": 120, "tenant-c": 90, "tenant-d": 200, "tenant-e": 190 };
function load(traffic, n) {
  const counts = new Array(n).fill(0);
  for (const [key, c] of Object.entries(traffic)) counts[partitionFor(key, n)] += c;
  return counts;
}
const counts = load(traffic, 4);
console.log(counts);
console.log(`hottest: p${counts.indexOf(Math.max(...counts))}`);
```

## Interview check

**Q: How does the Java producer choose a partition for a keyed record?**
> `toPositive(murmur2(serializedKey)) % numPartitions`. Deterministic, so all records with that key go to one partition while the partition count is unchanged.

**Q: What is the sticky partitioner and why was it introduced?**
> For keyless records, it fills a batch for one partition before switching (KIP-480, 2.4), instead of per-record round-robin. Fuller batches mean fewer requests and lower latency. 3.3 made it adaptive to broker load (KIP-794).

**Q: A Java service and a Node service produce the same keys. Why might they land on different partitions?**
> librdkafka-based clients default to `consistent_random` (CRC32). Configure `partitioner=murmur2_random` so they match Java. KafkaJS's default partitioner already matches.

**Q: How do you handle one very hot key?**
> Accept it if per-key ordering matters and the partition copes. Otherwise salt it into N sub-keys (losing total order for that key), split the entity, or route it to a dedicated topic.

**Q: Does the key affect anything besides partitioning?**
> Yes: compaction keeps the latest value per key, and Kafka Streams uses keys for joins, grouping and state. A null key cannot be compacted (records without keys are rejected on compacted topics).
