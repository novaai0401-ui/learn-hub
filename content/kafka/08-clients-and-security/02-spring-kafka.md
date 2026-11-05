---
title: Spring Kafka basics
description: KafkaTemplate, @KafkaListener, container concurrency, ack modes, DefaultErrorHandler with backoff and dead-letter publishing, and @RetryableTopic.
minutes: 16
objectives:
  - Configure a Spring Boot producer and listener
  - Explain listener container concurrency and AckMode
  - Configure DefaultErrorHandler, DeadLetterPublishingRecoverer and @RetryableTopic
---

## Explain it like I'm 10

Spring Kafka is the Spring Boot way of using Kafka. It gives you a ready-made sender (KafkaTemplate), a simple annotation to receive messages (@KafkaListener), and built-in tools to retry failed messages and park bad ones.

Think of a restaurant with staff already hired. KafkaTemplate is the waiter who takes orders to the kitchen. @KafkaListener is the chef who gets every new order ticket. If a dish fails, the error handler tries again after a short pause, then a longer one; if it still fails, the ticket goes on a special "problem orders" board.

Tiny example: a listener fails on record 17. DefaultErrorHandler retries after 1, 2 and 4 seconds. Still failing, it publishes record 17 to "orders.DLT" and moves on to record 18.

Words to know:
- **KafkaTemplate**: Spring's helper for producing records.
- **@KafkaListener**: an annotation marking a method that consumes records.
- **Container concurrency**: how many consumer threads a listener runs.
- **Ack mode**: when Spring commits offsets.
- **DefaultErrorHandler**: retries with back-off and then recovers the record.
- **Back-off**: waiting longer between each retry.
- **Dead-letter topic (DLT)**: where failed records are sent.
- **@RetryableTopic**: retries via separate delay topics without blocking.

## Configuration

```yaml
spring:
  kafka:
    bootstrap-servers: kafka-0:9092,kafka-1:9092
    producer:
      key-serializer: org.apache.kafka.common.serialization.StringSerializer
      value-serializer: org.springframework.kafka.support.serializer.JsonSerializer
      acks: all
      properties:
        enable.idempotence: true
        linger.ms: 10
    consumer:
      group-id: billing
      auto-offset-reset: earliest
      enable-auto-commit: false              # Spring commits for you, per AckMode
      key-deserializer: org.apache.kafka.common.serialization.StringDeserializer
      value-deserializer: org.springframework.kafka.support.serializer.ErrorHandlingDeserializer
      properties:
        spring.deserializer.value.delegate.class: org.springframework.kafka.support.serializer.JsonDeserializer
        spring.json.trusted.packages: com.acme.events
    listener:
      ack-mode: record                       # default is BATCH
      concurrency: 3
```

`ErrorHandlingDeserializer` wraps the real deserializer so a malformed record becomes an exception the error handler can route to a DLT, instead of an endless deserialization failure loop at `poll()`.

## Producing and consuming

```java
@Service
class OrderPublisher {
  private final KafkaTemplate<String, OrderPlaced> template;
  OrderPublisher(KafkaTemplate<String, OrderPlaced> t) { this.template = t; }

  CompletableFuture<SendResult<String, OrderPlaced>> publish(OrderPlaced e) {
    return template.send("orders", e.customerId(), e)          // Spring Kafka 3.x returns CompletableFuture
      .whenComplete((r, ex) -> { if (ex != null) log.error("publish failed", ex); });
  }
}

@Component
class BillingListener {
  @KafkaListener(topics = "orders", groupId = "billing", concurrency = "3")
  void on(OrderPlaced e, @Header(KafkaHeaders.RECEIVED_PARTITION) int partition) {
    billing.charge(e);             // throw to trigger the error handler
  }
}
```

* `concurrency=3` creates three `KafkaMessageListenerContainer`s, each with its own `KafkaConsumer` thread. More than the partition count just idles.
* `AckMode`: `BATCH` (default, commit after the records from a poll are processed), `RECORD` (after each record), `MANUAL` / `MANUAL_IMMEDIATE` (you call `Acknowledgment.acknowledge()`), `TIME`, `COUNT`.

## Error handling

```java
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
  var recoverer = new DeadLetterPublishingRecoverer(template);     // -> "<topic>-dlt", same partition
  var backoff = new ExponentialBackOffWithMaxRetries(3);
  backoff.setInitialInterval(1_000); backoff.setMultiplier(2.0);
  var handler = new DefaultErrorHandler(recoverer, backoff);
  handler.addNotRetryableExceptions(ValidationException.class);    // straight to DLT
  return handler;
}
```

`DefaultErrorHandler` (Spring Kafka 2.8+, replacing `SeekToCurrentErrorHandler`) seeks back to the failed record so it is redelivered, retrying **in place** with back-off. That **blocks the partition** during retries: fine for a few seconds, bad for minutes, and the total back-off must stay below `max.poll.interval.ms`.

For long retries without blocking, use **non-blocking retry topics**:

```java
@RetryableTopic(attempts = "4", backoff = @Backoff(delay = 1000, multiplier = 3),
                exclude = ValidationException.class)
@KafkaListener(topics = "orders", groupId = "billing")
void on(OrderPlaced e) { billing.charge(e); }

@DltHandler
void dlt(OrderPlaced e, @Header(KafkaHeaders.EXCEPTION_MESSAGE) String reason) { alerts.raise(e, reason); }
```

Spring creates `orders-retry-0`, `orders-retry-1`, ... and `orders-dlt` topics; failed records hop to the next topic with a delay header, and the main topic keeps flowing. Trade-off: **per-key ordering is lost** for records that go through retry topics.

## Simulating DefaultErrorHandler back-off

```js run
// In-place retries with exponential back-off; then recover to the DLT. Virtual time only.
function handle(records, failing, maxRetries, initial, mult, maxPollIntervalMs) {
  let t = 0; const log = [];
  for (const r of records) {
    let attempt = 0, delay = initial;
    while (failing.has(r) && attempt < maxRetries) { attempt++; t += delay; log.push(`t=${t} retry ${attempt} ${r}`); delay *= mult; }
    if (failing.has(r)) log.push(`t=${t} ${r} -> orders-dlt`); else log.push(`t=${t} ${r} ok`);
  }
  log.push(`partition blocked for ${t} ms; ${t < maxPollIntervalMs ? "within" : "EXCEEDS"} max.poll.interval.ms`);
  return log;
}
handle(["o1", "o2", "o3"], new Set(["o2"]), 3, 1000, 2, 300000).forEach(l => console.log(l));
```

## Exercise: retry-topic naming

Spring's default naming with fixed back-off per attempt: for `attempts = n` there are `n - 1` retry topics named `<topic>-retry-<i>` (i from 0) plus `<topic>-dlt`. Write `retryTopics(topic, attempts, delay, multiplier)` returning `{ name, delayMs }` for each retry topic followed by the DLT (delayMs 0).

```js exercise id=retry-topics
function retryTopics(topic, attempts, delay, multiplier) {
  // TODO
  return [];
}
retryTopics("orders", 4, 1000, 3).forEach(t => console.log(`${t.name} ${t.delayMs}`));
```

```text expect id=retry-topics
orders-retry-0 1000
orders-retry-1 3000
orders-retry-2 9000
orders-dlt 0
```

```js solution id=retry-topics
function retryTopics(topic, attempts, delay, multiplier) {
  const out = [];
  for (let i = 0; i < attempts - 1; i++) out.push({ name: `${topic}-retry-${i}`, delayMs: delay * multiplier ** i });
  out.push({ name: `${topic}-dlt`, delayMs: 0 });
  return out;
}
retryTopics("orders", 4, 1000, 3).forEach(t => console.log(`${t.name} ${t.delayMs}`));
```

(Spring can also suffix with the delay value, e.g. `orders-retry-1000`, via `topicSuffixingStrategy`; the index style shown is the default in Spring Kafka 3.x.)

## Interview check

**Q: What does `concurrency` on a @KafkaListener do?**
> Creates that many listener containers, each owning one KafkaConsumer thread in the same group. Effective parallelism is capped by partition count.

**Q: Blocking vs non-blocking retries in Spring Kafka?**
> `DefaultErrorHandler` retries in place by seeking back, preserving order but blocking the partition. `@RetryableTopic` moves failed records to delayed retry topics and a DLT, keeping the main topic flowing but breaking per-key order.

**Q: How do you stop a bad JSON message from crashing the consumer forever?**
> Wrap the deserializer in `ErrorHandlingDeserializer` so the failure reaches the error handler, which publishes the raw record to the DLT.

**Q: What is the default AckMode and what does it mean for duplicates?**
> `BATCH`: offsets are committed after all records from a poll are processed. A crash mid-batch replays the whole batch, so listeners must be idempotent.

**Q: What does DeadLetterPublishingRecoverer put on the DLT record?**
> The original key/value, sent by default to `<topic>-dlt` on the same partition, with headers for the original topic, partition, offset, timestamp, exception class, message and stack trace.
