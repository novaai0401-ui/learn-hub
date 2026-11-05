---
title: Event contracts and schema evolution
description: Registry compatibility modes, deployment order, CloudEvents and AsyncAPI.
minutes: 13
objectives:
  - Choose a compatibility mode and upgrade order
  - Check a schema change for compatibility
  - Describe an event envelope
---

## Explain it like I'm 10

Events are harder to change than APIs because they are stored, replayed and read by consumers you may not know. A schema registry enforces compatibility rules, and the order in which you deploy producers and consumers matters.

Think of a school newsletter that is kept in an archive for years. New readers may read old issues, and old subscribers may receive new issues. If you change the layout, both old and new readers must still understand every issue.

Tiny example: the OrderPlaced schema is registered with "backward" compatibility. Adding an optional field with a default passes. Adding a new field with no default is rejected, because old events do not have it. With backward compatibility you deploy consumers first, then producers. CloudEvents adds a standard envelope with id, source, type and spec version (plus optional time) around the data.

Words to know:
- **Event schema**: the structure of an event's data.
- **Schema registry**: a service storing schemas and checking compatibility.
- **Compatibility mode**: backward, forward or full rules for changes.
- **Deployment order**: which side to release first for a change.
- **CloudEvents**: a standard envelope format for events.
- **AsyncAPI**: a specification for documenting event-driven APIs.
- **Envelope**: metadata wrapped around the event data.

## Why events are harder than APIs

A log retains old messages, so consumers may read data written years ago, and producers do not know their consumers. Confluent Schema Registry enforces rules per subject; the default is `BACKWARD`.

| Mode | New schema can read | Upgrade first |
|---|---|---|
| `BACKWARD` | Previous version's data | Consumers |
| `FORWARD` | Old schema can read new data | Producers |
| `FULL` | Both | Either |
| `*_TRANSITIVE` | Against all versions, not only the last | As above |

With a retained log, use a transitive mode, or a consumer replaying from the start hits a version that was never checked.

Rules in Avro: adding a field needs a default for backward compatibility, and removing one needs a default for forward. A rename is an `aliases` entry at most. In Protobuf, fields are identified by tag number; `reserved` old tags. JSON Schema compatibility is harder because of open content models.

**Breaking change on a topic:** publish to a new topic, `orders.v2`, dual-publish or bridge, migrate consumers, retire the old one. An **upcaster** in the consumer library can also map old to new.

**Envelope:** CloudEvents defines `id`, `source`, `type`, `specversion`, plus optional `time` and `subject`. **AsyncAPI** is the OpenAPI equivalent for event channels. Headers should carry the trace context and schema ID.

```python run
def backward(old, new):
    """Can a reader on `new` read data written with `old`? Fields map to has_default."""
    return [f for f, has_default in new.items() if f not in old and not has_default]
print(backward({"id": False}, {"id": False, "tax": True}))
print(backward({"id": False}, {"id": False, "tax": False}))
```

An empty list means compatible: the second case lists `tax`, a required field that old data lacks.

```python exercise id=forward
# Forward compatible: an OLD reader must read NEW data. Fields the old reader needs without a default
# must still exist in new. Print the problem fields for each change, as a list.
old = {"id": False, "note": True, "total": False}
change1 = {"id": False, "total": False}
change2 = {"id": False, "note": True}
print("TODO")
```
```text expect id=forward
[]
['total']
```
```python solution id=forward
old = {"id": False, "note": True, "total": False}
change1 = {"id": False, "total": False}
change2 = {"id": False, "note": True}
def forward(old, new):
    return [f for f, has_default in old.items() if f not in new and not has_default]
print(forward(old, change1))
print(forward(old, change2))
```

## Producing with a schema and envelope

**TypeScript (cloudevents)**
```ts
const ce = new CloudEvent({ type: "shop.order.placed.v1", source: "/orders", data: order });
```
**Java (Spring Kafka, Avro)**
```yaml
spring.kafka.producer.value-serializer: io.confluent.kafka.serializers.KafkaAvroSerializer
spring.kafka.properties.schema.registry.url: http://registry:8081
spring.kafka.properties.auto.register.schemas: false   # CI registers, not production
```
**Python (FastAPI, confluent-kafka)**
```python
ser = AvroSerializer(SchemaRegistryClient({"url": REG}), schema_str)
producer.produce("orders", value=ser(order, SerializationContext("orders", MessageField.VALUE)))
```
**Go (cloudevents sdk)**
```go
e := cloudevents.NewEvent()
e.SetID(id); e.SetSource("/orders"); e.SetType("shop.order.placed.v1")
e.SetData(cloudevents.ApplicationJSON, order)
```

## Interview check

**Q: BACKWARD: who upgrades first?**
> Consumers, as the new reader handles old data. Then producers.

**Q: Why use a transitive mode?**
> Retained logs can be replayed, so a reader meets every old version, not only the previous one.

**Q: How do you test event contracts?**
> A registry compatibility check in CI, plus Pact message pacts when you want consumer-specific checks.

**Q: Why disable auto schema registration in production?**
> So schema changes pass review and compatibility gates in CI, not on first write.

**Q: How do you delete a field used by unknown consumers?**
> Stop setting it only after usage is proven gone. In a log, assume readers exist, deprecate, and bump to a new topic if in doubt.
