---
title: Running messaging in production
description: Poison messages, retry topics, dead letters, consumer lag and the event styles.
minutes: 14
objectives:
  - Handle a poison message without blocking a partition
  - Distinguish notification, state transfer and event sourcing
  - Read consumer lag
---

## Explain it like I'm 10

Running message queues in production means handling bad messages, retries and consumers that fall behind. This lesson also covers the main event styles.

Think of a post office sorting room. A "poison" letter jams the machine every time it is fed in. So after a few tries you put it in a "problem letters" tray for a person to check. A growing pile of unsorted letters is lag.

Tiny example: a message fails because a field is missing. It goes to a retry topic and is tried again after a short delay, then a longer one. After a few failures it goes to the dead-letter queue, and an alert fires. Consumer lag of 50,000 messages means readers are far behind writers.

Words to know:
- **Poison message**: a message that always fails processing.
- **Retry topic**: a separate queue for delayed retries.
- **Dead-letter queue (DLQ)**: where messages go after repeated failures.
- **Consumer lag**: how far behind a consumer is.
- **Event notification**: an event that just says "something happened".
- **Event-carried state transfer**: an event that carries the data itself.
- **Event sourcing**: storing state as a sequence of events.

## Event styles (Fowler)

| Style | Payload | Trade-off |
|---|---|---|
| Event notification | ID only | Consumers call back, recoupling in time |
| Event-carried state transfer | Full data | Consumers keep a local copy, and need no call |
| Event sourcing | Events are the store | See the event sourcing lesson |

## Failure handling

In a partition, one bad message blocks all after it. Options: retry in place a few times, then move to a **retry topic** with a delay, then a **dead-letter topic**. A retry topic gives up order for that key, so if order matters, also park later messages for the same key. A DLQ with no owner is just data loss with extra steps: alert on it, and have a replay tool.

**Lag** is the newest offset minus the committed offset, per partition. Alert on time lag, as a count means little without throughput. One partition lagging means a poison message or a hot key; all lagging means slow handlers or too few consumers.

**Competing consumers** scale a queue. **Claim check** puts a large payload in object storage and sends a reference.

```python run
msgs = ["ok1", "bad", "ok2"]
def handle(m):
    if m == "bad":
        raise ValueError(m)
    return m
done, dlq = [], []
for m in msgs:
    for attempt in range(3):
        try:
            done.append(handle(m))
            break
        except ValueError:
            if attempt == 2:
                dlq.append(m)
print(done, dlq)
```

The bad message took three tries, then moved aside, and `ok2` still ran.

```python exercise id=park
# Keep per-key order: once a key has a message in the DLQ, later messages of that key are parked too.
msgs = [("a", 1), ("b", 1), ("a", 2), ("b", 2)]
poison = {("a", 1)}
print("TODO")
```
```text expect id=park
done [('b', 1), ('b', 2)]
parked [('a', 1), ('a', 2)]
```
```python solution id=park
msgs = [("a", 1), ("b", 1), ("a", 2), ("b", 2)]
poison = {("a", 1)}
done, parked, blocked = [], [], set()
for k, v in msgs:
    if (k, v) in poison or k in blocked:
        blocked.add(k)
        parked.append((k, v))
    else:
        done.append((k, v))
print("done", done)
print("parked", parked)
```

## Dead-letter wiring

**TypeScript (kafkajs)**
```ts
try { await handle(msg); }
catch { await producer.send({ topic: "orders.dlq", messages: [{ key: msg.key, value: msg.value }] }); }
```
**Java (Spring Kafka)**
```java
@RetryableTopic(attempts = "4", backoff = @Backoff(delay = 1000, multiplier = 2))
@KafkaListener(topics = "orders") void on(OrderPlaced e) { handle(e); }
@DltHandler void dead(OrderPlaced e) { alert(e); }
```
**Python (aiokafka)**
```python
try:
    await handle(msg)
except Exception:
    await producer.send_and_wait("orders.dlq", key=msg.key, value=msg.value)
await consumer.commit()
```
**Go (segmentio/kafka-go)**
```go
if err := handle(m); err != nil { dlq.WriteMessages(ctx, kafka.Message{Key: m.Key, Value: m.Value}) }
r.CommitMessages(ctx, m)
```

## Interview check

**Q: One partition's lag climbs, others are fine. Why?**
> A poison message retrying forever, or a hot key. Check the handler errors, then key distribution.

**Q: Notification or state transfer?**
> State transfer when consumers must work while you are down and can accept staleness. Notification when data is sensitive or large.

**Q: What can go wrong replaying a DLQ?**
> Old messages overwrite newer state. Consumers must compare versions, and side effects need idempotency.

**Q: How do you add consumers past the partition count?**
> You cannot gain parallelism: one partition goes to one group member. Add partitions, which remaps keys and so affects order, or use KIP-932 share groups if the broker supports them.

**Q: Kafka or RabbitMQ or SQS?**
> Kafka for replay and many consumers. RabbitMQ or SQS for work queues with per-message ack and routing.
