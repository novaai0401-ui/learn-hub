---
title: Schema Registry and compatibility
description: Why topics need schemas, how Schema Registry serializers work on the wire, Avro versus Protobuf versus JSON Schema, and the compatibility modes that govern evolution.
minutes: 18
objectives:
  - Explain the Schema Registry wire format and subject naming strategies
  - Apply BACKWARD, FORWARD and FULL compatibility rules to schema changes
  - Choose the correct client upgrade order for each mode
---

## Explain it like I'm 10

Kafka just stores bytes; it does not know what is inside. A schema is a written description of a record's shape, and Schema Registry is a shared service where producers and consumers agree on those shapes and check that changes will not break each other.

Think of a form at a school office: name, class, age. If one day the form adds "favourite colour", old readers can still read the forms, ignoring the new box. If the form suddenly removes "name", readers expecting it break. The registry is the office manager who checks each new version of the form before allowing it.

Tiny example: version 1 of "User" has name and age. Version 2 adds email with a default value. Under backward compatibility the registry accepts it. Adding a new field "phone" with no default would be rejected, because new readers could not fill it in when reading old records. On the wire each record carries a tiny schema id so the reader can fetch the right form.

Words to know:
- **Schema**: a definition of fields and types.
- **Schema Registry**: a service storing schemas and versions.
- **Serializer / deserializer**: turns objects into bytes / back into objects.
- **Avro / Protobuf / JSON Schema**: three schema formats.
- **Backward / forward / full compatibility**: new readers read old data / old readers read new data / both.
- **Schema id**: the number written in each record pointing to its schema.

## Why

Kafka stores bytes. Producers and consumers are deployed independently, often by different teams. Without a contract, one producer renaming a field breaks every consumer at 3 a.m. A **schema registry** (Confluent Schema Registry, Apicurio Registry on Red Hat / Strimzi stacks, AWS Glue Schema Registry) stores versioned schemas and enforces **compatibility** when a new version is registered.

## How the serializer works

```text
 producer: KafkaAvroSerializer
   1. look up / register schema under subject "orders-value" -> schema id 42 (cached)
   2. bytes = [0x00 magic][00 00 00 2A  schema id, 4 bytes big-endian][Avro binary payload]
 consumer: KafkaAvroDeserializer
   reads id 42 -> fetches writer schema (cached) -> decodes with writer schema,
   resolves into its own reader schema (specific.avro.reader / generated classes)
```

The schema travels as a 5-byte prefix, not inside each message. Registration happens once per schema; afterwards it is a cache hit.

**Subject naming strategy** (`value.subject.name.strategy`):

* `TopicNameStrategy` (default): subject `<topic>-value`. One schema lineage per topic.
* `RecordNameStrategy`: subject = fully qualified record name. Many event types in one topic, compatibility per type.
* `TopicRecordNameStrategy`: `<topic>-<record name>`.

## Formats

| | Avro | Protobuf | JSON Schema |
|---|---|---|---|
| Encoding | Compact binary, needs writer schema to decode | Compact binary, field numbers on wire | Text JSON |
| Evolution key | Field **names** + defaults | Field **numbers**; never reuse a number | Property names, `additionalProperties` |
| Optional fields | union with `null` + default | all fields optional in proto3 | not required |
| Typical home | Kafka/Confluent ecosystems, Connect | Polyglot services already using gRPC | Web teams, lowest friction |

## Compatibility modes

| Mode | Guarantee | Allowed (Avro) | Upgrade first |
|---|---|---|---|
| `BACKWARD` (default) | New schema can read data written with the previous | delete fields; add fields **with defaults** | **consumers** |
| `FORWARD` | Previous schema can read data written with the new | add fields; delete fields **that had defaults** | **producers** |
| `FULL` | Both | add/delete only fields with defaults | either |
| `*_TRANSITIVE` | Same, but against **all** previous versions | | |
| `NONE` | No checks | anything | coordinate manually |

Use transitive modes when consumers may replay from the beginning (compacted topics, event sourcing), because they will meet every historical version.

```bash
curl -s -X PUT -H "Content-Type: application/vnd.schemaregistry.v1+json" \
  --data '{"compatibility":"FULL_TRANSITIVE"}' http://registry:8081/config/orders-value

curl -s -X POST -H "Content-Type: application/vnd.schemaregistry.v1+json" \
  --data @candidate.json http://registry:8081/compatibility/subjects/orders-value/versions/latest
```

```text
Sample output
{"is_compatible":false,"messages":["READER_FIELD_MISSING_DEFAULT_VALUE: currency"]}
```

## Checker simulation

```js run
// Simplified Avro resolution: a reader can decode writer data if every reader field either exists in the
// writer with the same type or has a default. Extra writer fields are ignored. (Real Avro also allows
// type promotions like int->long, aliases, enums and unions; omitted here.)
function canRead(reader, writer) {
  return Object.entries(reader).every(([name, f]) =>
    (writer[name] && writer[name].type === f.type) || "default" in f);
}
const v1 = { id: { type: "string" }, total: { type: "double" } };
const v2 = { ...v1, currency: { type: "string", default: "EUR" } };   // add with default
const v3 = { ...v1, currency: { type: "string" } };                    // add without default
const v4 = { id: { type: "string" } };                                 // delete total (no default)
for (const [name, s] of Object.entries({ v2, v3, v4 })) {
  console.log(`${name}: BACKWARD=${canRead(s, v1)} FORWARD=${canRead(v1, s)}`);
}
```

## Exercise: compatibility gate

Implement `check(mode, history, candidate)` using `canRead` above. `history` is oldest to newest. Non-transitive modes check only against the latest version; `_TRANSITIVE` modes against all. `NONE` is always true.

```js exercise id=compat-check
function canRead(reader, writer) {
  return Object.entries(reader).every(([name, f]) => (writer[name] && writer[name].type === f.type) || "default" in f);
}
function check(mode, history, candidate) {
  // TODO
  return true;
}
const v1 = { id: { type: "string" } };
const v2 = { id: { type: "string" }, note: { type: "string", default: "" } };
const v3 = { id: { type: "string" }, note: { type: "string" } };   // drops the default
const history = [v1, v2];
for (const mode of ["BACKWARD", "BACKWARD_TRANSITIVE", "FORWARD", "FULL", "NONE"]) {
  console.log(`${mode}: ${check(mode, history, v3)}`);
}
```

```text expect id=compat-check
BACKWARD: true
BACKWARD_TRANSITIVE: false
FORWARD: true
FULL: true
NONE: true
```

```js solution id=compat-check
function canRead(reader, writer) {
  return Object.entries(reader).every(([name, f]) => (writer[name] && writer[name].type === f.type) || "default" in f);
}
function check(mode, history, candidate) {
  if (mode === "NONE") return true;
  const transitive = mode.endsWith("_TRANSITIVE");
  const base = mode.replace("_TRANSITIVE", "");
  const against = transitive ? history : history.slice(-1);
  return against.every(old =>
    (base === "BACKWARD" || base === "FULL" ? canRead(candidate, old) : true) &&
    (base === "FORWARD" || base === "FULL" ? canRead(old, candidate) : true));
}
const v1 = { id: { type: "string" } };
const v2 = { id: { type: "string" }, note: { type: "string", default: "" } };
const v3 = { id: { type: "string" }, note: { type: "string" } };
const history = [v1, v2];
for (const mode of ["BACKWARD", "BACKWARD_TRANSITIVE", "FORWARD", "FULL", "NONE"]) {
  console.log(`${mode}: ${check(mode, history, v3)}`);
}
```

v3 can read v2 data (v2 always has `note`) but not v1 data, which is exactly the case only a transitive check catches.

## Interview check

**Q: What does BACKWARD compatibility mean and who upgrades first?**
> Consumers using the new schema can read data written with the previous schema. Upgrade consumers first, then producers. Allowed: delete fields, add fields with defaults.

**Q: How does a consumer know which schema a message was written with?**
> The serializer prefixes a magic byte and a 4-byte schema ID. The deserializer fetches (and caches) that schema from the registry and resolves it into its reader schema.

**Q: Why would you choose FULL_TRANSITIVE?**
> When any consumer may read any historical record, for example rebuilding state from a compacted or event-sourced topic, and producers and consumers upgrade in any order.

**Q: What is the Protobuf equivalent of "don't rename fields"?**
> Never change or reuse a field number; mark removed numbers and names `reserved`. Names can change on the wire safely, numbers cannot.

**Q: Multiple event types in one topic: how do you register schemas?**
> Use `RecordNameStrategy` or `TopicRecordNameStrategy` so each event type has its own subject and compatibility lineage, or a union/oneOf schema under the topic subject.
