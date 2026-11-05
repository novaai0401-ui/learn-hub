---
title: Synchronous vs asynchronous
description: REST, gRPC, queues and logs, delivery guarantees, and how a queue absorbs a burst.
minutes: 14
objectives:
  - Choose between request/response and events
  - Explain delivery semantics
  - Simulate queue buffering
---

## Explain it like I'm 10

Services can talk synchronously, where the caller waits for an answer, or asynchronously, where it sends a message and carries on. Each has different trade-offs for speed, coupling and reliability.

Think of a phone call versus a letter. On the phone you wait for a reply right now, and if your friend is out, the call fails. A letter goes in the post box; your friend reads it when they can. A queue is like a post box that holds letters until someone collects them, so a sudden pile of letters does not overwhelm anyone.

Tiny example: 1,000 orders arrive in one second, but the email service handles only 100 per second. With a direct call, 900 fail. With a queue, all 1,000 wait in line and are sent over ten seconds. Delivery guarantees say whether a message may be lost or may arrive twice. True exactly-once delivery is rare, so the usual fix is to accept duplicates and make the handler ignore repeats.

Words to know:
- **Synchronous**: the caller waits for a response.
- **Asynchronous**: the caller does not wait.
- **Queue**: a buffer holding messages until consumed.
- **Log (event stream)**: an ordered, replayable record of messages, like Kafka.
- **Producer / consumer**: who sends messages, and who reads them.
- **At-most-once / at-least-once**: may lose messages, or may deliver duplicates.
- **Effectively once**: at-least-once delivery plus idempotent handling.

## Options

| Style | Examples | Use | Cost |
|---|---|---|---|
| Sync request | REST, gRPC | Caller needs the answer now | Temporal coupling |
| Async command | SQS, RabbitMQ | One handler, work deferred | Broker, delayed errors |
| Async event | Kafka, SNS | Many consumers, facts | Eventual consistency, hard tracing |

Queue versus log: a queue removes messages when acked and competing consumers share them; a log such as Kafka retains them, consumers track offsets and can replay.

**Delivery:** at-most-once (may lose), at-least-once (may duplicate, the default), exactly-once (only within a closed system such as Kafka transactions). In practice: at-least-once plus idempotent consumers. Ordering is usually per key or partition only.

```python run
arrivals = [5, 5, 0, 0, 0]
rate = 3
depth = 0
for t, a in enumerate(arrivals):
    depth += a
    done = min(depth, rate)
    depth -= done
    print(t, "done", done, "depth", depth)
```

The burst of 10 is smoothed: the backlog peaks at 4 and drains. With sync calls those extra requests would have failed. If arrivals stay above rate forever, depth grows without limit, so async hides overload rather than curing it; alert on queue lag.

```python exercise id=lag
# Same simulation with arrivals [4,4,4,0,0,0], rate 3. Print the peak depth and first t where depth==0 after the peak.
arrivals = [4, 4, 4, 0, 0, 0]
print("TODO")
```
```text expect id=lag
peak 3
empty at 3
```
```python solution id=lag
arrivals = [4, 4, 4, 0, 0, 0]
rate = 3
depth = peak = 0
empty = None
for t, a in enumerate(arrivals):
    depth = max(0, depth + a - rate)
    if depth > peak:
        peak = depth
    if depth == 0 and peak > 0 and empty is None:
        empty = t
print("peak", peak)
print("empty at", empty)
```

Hand check: depths are 1, 2, 3 at t=0..2, then 3 - 3 = 0 at t=3.

## Producer and consumer

**TypeScript (kafkajs)**
```ts
await producer.send({ topic: "orders", messages: [{ key: order.id, value: JSON.stringify(evt) }] });
await consumer.run({ eachMessage: async ({ message }) => handle(JSON.parse(message.value!.toString())) });
```
**Java (Spring Kafka)**
```java
kafka.send("orders", order.id(), evt);
@KafkaListener(topics = "orders", groupId = "billing") void on(OrderPlaced e) { handle(e); }
```
**Python (aiokafka)**
```python
await producer.send_and_wait("orders", key=order.id.encode(), value=payload)
async for msg in consumer:
    await handle(msg.value); await consumer.commit()
```
**Go (segmentio/kafka-go)**
```go
w.WriteMessages(ctx, kafka.Message{Key: []byte(id), Value: payload})
m, _ := r.FetchMessage(ctx); handle(m); r.CommitMessages(ctx, m)
```

## Interview check

**Q: When is sync right?**
> When the user needs the result to proceed: read queries, a validation result. Keep the chain shallow.

**Q: Is exactly-once possible?**
> Delivery across arbitrary systems, no. Exactly-once effect is achieved with at-least-once plus dedupe.

**Q: How do you preserve order?**
> Same key to same partition, one consumer per partition, and no parallel processing within a key. Retries to a side topic can break order.

**Q: What is a dead-letter queue for?**
> Poison messages that fail after retries, parked so they do not block the rest, with alerting and a replay tool.

**Q: Event vs command?**
> A command asks one recipient to do something and may be refused. An event says something happened, and the producer does not know its consumers.
