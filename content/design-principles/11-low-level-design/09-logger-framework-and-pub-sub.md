---
title: Logger framework and an in-memory pub/sub system
description: Two infrastructure LLD prompts - a logging framework with levels, hierarchical loggers, appenders, formatters and async buffering, and a pub/sub broker with topics, subscriber offsets, consumer groups, retries and a dead-letter queue.
minutes: 24
objectives:
  - Design a logger with level filtering, chain of responsibility, strategy formatters and pluggable appenders
  - Design a topic-based broker with per-subscriber offsets, consumer groups and at-least-once delivery
  - Explain back-pressure, ordering and delivery guarantees in both designs
---

## Explain it like I'm 10

Two infrastructure design questions. A logging framework records what a program does, at different importance levels and to different places. A pub/sub system lets senders publish messages to topics and receivers subscribe to them.

**Picture it:** a logger is a school diary system: some notes are "info", some "warning", some "emergency". Each classroom can choose to only record warnings and above, and notes can go to a notebook, a noticeboard or the head's office. Pub/sub is a set of noticeboards by topic; each reader keeps a bookmark of the last notice they read.

**Tiny example:** logger "app.http" has no level set, so it uses its parent "app", which is set to WARN; its INFO message "GET /orders" is dropped, but an ERROR gets through. In pub/sub, a subscriber that has read messages 0, 1 and 2 keeps its bookmark (offset) at 3, so it carries on from message 3, and a new subscriber can choose to replay from 0. Messages that keep failing go to a dead-letter queue.

**Words to know:**
- **Log level**: importance, such as DEBUG, INFO, WARN, ERROR.
- **Appender**: where logs are written.
- **Formatter**: how a log line looks.
- **Hierarchical logger**: child loggers inherit settings from parents.
- **Topic**: a named channel of messages.
- **Offset**: a subscriber's position in a topic.
- **Consumer group**: subscribers sharing the work.
- **Dead-letter queue**: where failed messages are parked.

## Logger framework

### 1. Requirements

Log messages at levels `DEBUG < INFO < WARN < ERROR < FATAL`; each logger has a minimum level;
output to one or more **destinations** (console, file, remote service) each with its own level and
**format** (plain text, JSON); named, **hierarchical** loggers (`app.db` inherits its level and
appenders from `app` unless configured); structured context fields (request id); configuration
without code changes; logging must never crash or noticeably slow the app.

Ask about: sync vs async writes, what happens when the remote sink is down, log rotation (file
appender extension), sampling, PII redaction, thread safety.

### 2. Entities and 3. interfaces

```text
Level enum (ordinal)                LogRecord(level, loggerName, message, fields, timestamp)
Logger(name, level?, appenders[], parent?)   debug/info/warn/error(msg, fields?)
«Appender» append(record)        ConsoleAppender, FileAppender, HttpAppender, MemoryAppender (tests)
«Formatter» format(record)       TextFormatter, JsonFormatter
«Filter» accept(record)          LevelFilter, SamplingFilter, RedactingFilter
LoggerFactory.get(name)          caches loggers; builds the hierarchy from dotted names
```

### 4. Patterns, and why

| Pattern | Where | Force |
|---|---|---|
| Strategy | formatters, appenders | output format and destination vary independently (that is SLF4J/Logback's split) |
| Chain of responsibility | logger -> parent logger -> root, and filter chains | records bubble up the hierarchy; each filter can veto |
| Composite / hierarchy | dotted logger names | configure `app` once, every `app.*` inherits |
| Decorator | `AsyncAppender(inner)`, `RedactingAppender(inner)` | add buffering or redaction to any appender |
| Facade | SLF4J-style API in front of the implementation | app code never depends on Logback/Log4j directly |
| Factory + flyweight-ish cache | `LoggerFactory.get(name)` | one logger instance per name |
| Singleton *scope* (not pattern) | the factory | one per process, but injectable for tests |

```typescript run
const LEVELS = ["DEBUG", "INFO", "WARN", "ERROR", "FATAL"] as const;
type Level = (typeof LEVELS)[number];
const rank = (l: Level) => LEVELS.indexOf(l);
type LogRecord = { level: Level; logger: string; msg: string; fields: Record<string, unknown>; ts: number };
interface Formatter { format(r: LogRecord): string }
interface Appender { minLevel: Level; append(r: LogRecord): void }
const text: Formatter = { format: (r) => `${r.ts} ${r.level.padEnd(5)} [${r.logger}] ${r.msg}${Object.keys(r.fields).length ? " " + JSON.stringify(r.fields) : ""}` };
const json: Formatter = { format: (r) => JSON.stringify({ ts: r.ts, level: r.level, logger: r.logger, msg: r.msg, ...r.fields }) };
const memory = (name: string, minLevel: Level, f: Formatter, out: string[]): Appender => ({ minLevel, append: (r) => out.push(`${name}| ${f.format(r)}`) });
// Decorator: redact sensitive fields before any inner appender sees them
const redacting = (inner: Appender, keys: string[]): Appender => ({
  minLevel: inner.minLevel,
  append: (r) => inner.append({ ...r, fields: Object.fromEntries(Object.entries(r.fields).map(([k, v]) => [k, keys.includes(k) ? "***" : v])) }),
});

class Logger {
  appenders: Appender[] = [];
  level?: Level;
  additive = true;                         // also send to the parent's appenders (Logback "additivity")
  constructor(readonly name: string, readonly parent: Logger | undefined, private clock: () => number) {}
  effectiveLevel(): Level { return this.level ?? this.parent?.effectiveLevel() ?? "INFO"; }
  log(level: Level, msg: string, fields: Record<string, unknown> = {}) {
    if (rank(level) < rank(this.effectiveLevel())) return;           // cheap early exit before formatting
    const rec: LogRecord = { level, logger: this.name, msg, fields, ts: this.clock() };
    for (let l: Logger | undefined = this; l; l = l.additive ? l.parent : undefined) {   // chain up the hierarchy
      for (const a of l.appenders) {
        if (rank(level) < rank(a.minLevel)) continue;
        try { a.append(rec); } catch { /* an appender failure must never break the caller */ }
      }
    }
  }
  debug(m: string, f?: Record<string, unknown>) { this.log("DEBUG", m, f); }
  info(m: string, f?: Record<string, unknown>) { this.log("INFO", m, f); }
  warn(m: string, f?: Record<string, unknown>) { this.log("WARN", m, f); }
  error(m: string, f?: Record<string, unknown>) { this.log("ERROR", m, f); }
}
class LoggerFactory {
  private loggers = new Map<string, Logger>();
  readonly root: Logger;
  constructor(private clock: () => number) { this.root = new Logger("root", undefined, clock); this.loggers.set("root", this.root); }
  get(name: string): Logger {
    const existing = this.loggers.get(name);
    if (existing) return existing;
    const parentName = name.includes(".") ? name.slice(0, name.lastIndexOf(".")) : "root";
    const logger = new Logger(name, this.get(parentName), this.clock);
    this.loggers.set(name, logger);
    return logger;
  }
}

let t = 1000;
const out: string[] = [];
const factory = new LoggerFactory(() => t++);
factory.root.appenders.push(memory("console", "INFO", text, out));
factory.get("app.payments").appenders.push(redacting(memory("audit", "WARN", json, out), ["card"]));
factory.get("app").level = "WARN";
factory.get("app.db").level = "DEBUG";
factory.get("app.db").debug("query", { ms: 12 });                  // app.db allows DEBUG, but console's own minimum is INFO
factory.get("app.http").info("GET /orders");                       // inherits WARN from app: dropped
factory.get("app.http").error("upstream timeout", { requestId: "r-1" });
factory.get("app.payments").warn("card declined", { card: "4242...", amount: 50 });
console.log(out.join("\n"));
```

### Performance and reliability points

- **Check the level before doing work.** Formatting and string building cost more than the I/O
  decision. APIs take lazy messages (`logger.debug(() => expensive())`) or parameterised messages
  (SLF4J's `log.debug("id {}", id)`) for this reason.
- **Async appenders**: the caller enqueues into a bounded buffer and a background worker writes.
  When the buffer is full you must pick a policy: block (back-pressure, slows the app), drop
  (lowest levels first, count the drops), or spill to disk. Flush on shutdown.
- **Remote sinks fail**: batch, retry with backoff, and fall back to local output. A logging outage
  must never take the service down.
- **Structured logs** (JSON with stable field names, a request or trace id from context such as
  `AsyncLocalStorage` or MDC in Java) are what log search tools need. In Node, `pino` writes
  newline-delimited JSON and moves formatting to a separate process for speed.
- **Redaction** belongs in the pipeline (a filter or decorator), not in each call site.

## Pub/sub system

### 1. Requirements

Publishers publish messages to named **topics**; subscribers subscribe to topics and receive every
message published after they subscribed (or from the beginning, if they choose); several
subscribers on one topic each get every message (fan-out); a **consumer group** shares the messages
of a topic so each message goes to only one member (work distribution); delivery is
**at-least-once** with acknowledgements, retries and a **dead-letter queue** after N failures;
per-topic ordering is preserved for each subscriber.

Ask about: in-process or networked (this design is in-process; it maps to Kafka, RabbitMQ or SNS/SQS),
retention (how long messages stay), message filtering, exactly-once (say: not without idempotent
consumers or transactions).

### 2. Entities and 3. interfaces

```text
Broker  createTopic(name), publish(topic, payload) -> offset, subscribe(topic, subscriber, {group?, fromBeginning?})
Topic(name, log: Message[])          Message(offset, payload, publishedAt)
Subscription(topic, subscriberId, group?, committedOffset)
«Subscriber» id, handle(message) -> Promise<void>     (throwing = negative acknowledgement)
DeadLetterQueue(topic + ".dlq")
```

The design choice that answers most follow-ups: a topic is an **append-only log**, and each
subscription (or group) keeps its own **offset** into it. That is how Kafka works. It gives
replay, independent slow and fast consumers, and ordering for free. The alternative (a queue per
subscriber, copying each message, as RabbitMQ fan-out exchanges do) deletes messages once consumed.

### 4. Patterns, and why

- **Observer / publish-subscribe**: publishers do not know subscribers; the broker decouples them in
  identity, and an async queue also decouples them in time.
- **Mediator**: the broker is the hub; nobody talks to anybody else directly.
- **Strategy**: partition assignment within a group (round-robin, key hash), retry policy.
- **Iterator / cursor**: each subscription is a cursor over the log.

```typescript run
type Message = { offset: number; payload: string };
interface Subscriber { id: string; handle(m: Message): Promise<void> }
class Broker {
  private topics = new Map<string, Message[]>();
  private subs: { topic: string; group: string; members: Subscriber[]; offset: number; rr: number; attempts: Map<number, number> }[] = [];
  dlq: string[] = [];
  constructor(private maxAttempts = 3) {}
  createTopic(t: string) { this.topics.set(t, []); }
  publish(t: string, payload: string) { const log = this.topics.get(t)!; log.push({ offset: log.length, payload }); return log.length - 1; }
  // Each subscriber without a group gets its own group (fan-out); members of one group share a cursor.
  subscribe(topic: string, s: Subscriber, opts: { group?: string; fromBeginning?: boolean } = {}) {
    const group = opts.group ?? `solo:${s.id}`;
    const existing = this.subs.find((x) => x.topic === topic && x.group === group);
    if (existing) { existing.members.push(s); return; }
    this.subs.push({ topic, group, members: [s], offset: opts.fromBeginning ? 0 : this.topics.get(topic)!.length, rr: 0, attempts: new Map() });
  }
  // Deliver pending messages in order; awaiting each handler gives per-group ordering and
  // at-least-once semantics (the offset only advances after an ack or a dead-letter).
  async drain() {
    for (const sub of this.subs) {
      const log = this.topics.get(sub.topic)!;
      while (sub.offset < log.length) {
        const m = log[sub.offset];
        const member = sub.members[sub.rr % sub.members.length];
        try {
          await member.handle(m);
          sub.offset++; sub.rr++;
        } catch (e) {
          const n = (sub.attempts.get(m.offset) ?? 0) + 1;
          sub.attempts.set(m.offset, n);
          if (n >= this.maxAttempts) { this.dlq.push(`${sub.topic}#${m.offset} (${sub.group}): ${(e as Error).message}`); sub.offset++; sub.rr++; }
        }
      }
    }
  }
}

const log: string[] = [];
const sub = (id: string, failOn?: string, failTimes = Infinity): Subscriber => {
  let failures = 0;
  return { id, async handle(m) { if (m.payload === failOn && failures++ < failTimes) throw new Error(`${id} failed`); log.push(`${id} <- ${m.payload}`); } };
};
const broker = new Broker(3);
broker.createTopic("orders");
broker.publish("orders", "o-0 (before anyone subscribed)");
broker.subscribe("orders", sub("email"));                                         // new messages only
broker.subscribe("orders", sub("audit"), { fromBeginning: true });                // replays from offset 0
broker.subscribe("orders", sub("worker-1"), { group: "fulfilment" });
broker.subscribe("orders", sub("worker-2", "o-2", 1), { group: "fulfilment" });   // fails once on o-2, then succeeds
broker.subscribe("orders", sub("flaky", "o-1"), { group: "fraud" });              // always fails on o-1
for (const id of ["o-1", "o-2", "o-3"]) broker.publish("orders", id);
await broker.drain();
console.log(log.join("\n"));
console.log("dlq:", broker.dlq);
```

Note what the output shows: `email` and `audit` each get every message (fan-out); the `fulfilment`
group splits them between its two workers (round-robin); `worker-2` failed once on `o-2`, was retried and then
succeeded, so the message is processed **at least once** (a handler that had side effects before
throwing would repeat them: consumers must be idempotent); `fraud` dead-lettered `o-1` after three
attempts and moved on.

### Delivery guarantees, ordering and back-pressure

| Guarantee | How | Cost |
|---|---|---|
| At-most-once | advance the offset **before** handling | messages lost on crash |
| At-least-once | advance **after** the ack (above) | duplicates; consumers must be idempotent |
| Effectively-once | at-least-once + idempotent handlers (dedupe by message id) or a transaction spanning the offset commit and the side effect | storage for dedupe keys, or a transactional store |

- **Ordering** holds per topic per group because each group processes its cursor sequentially. If a
  group processes in parallel, ordering only holds per **partition** (Kafka partitions by key, so
  all events for one order go to one partition and stay ordered).
- **Back-pressure**: a slow subscriber does not slow publishers in a log design. Its offset just lags
  (consumer lag is the metric to alert on). Retention bounds how far behind it can fall before data
  is deleted.
- **Poison messages**: a message that always fails would block the cursor forever. A retry budget and
  a DLQ unblock it. Retries with backoff need either a delay queue or a "retry topic".

## Exercise: hierarchical level resolution

Implement `effectiveLevel(name, config)` for dotted logger names: use the most specific configured
ancestor (`a.b.c` checks `a.b.c`, then `a.b`, then `a`, then `root`). Then implement
`shouldLog(name, level, config)`.

```typescript exercise id=logger-levels
const ORDER = ["DEBUG", "INFO", "WARN", "ERROR"];
function effectiveLevel(name: string, config: Record<string, string>): string {
  return config.root; // TODO
}
function shouldLog(name: string, level: string, config: Record<string, string>): boolean {
  return true; // TODO
}
const config = { root: "WARN", app: "INFO", "app.db": "DEBUG", "app.db.pool": "ERROR" };
for (const n of ["app.db.pool", "app.db.query", "app.http", "app", "vendor.sdk"]) console.log(n, effectiveLevel(n, config));
console.log(shouldLog("app.http", "DEBUG", config), shouldLog("app.db.query", "DEBUG", config), shouldLog("app.db.pool", "WARN", config), shouldLog("vendor.sdk", "ERROR", config));
```

```text expect id=logger-levels
app.db.pool ERROR
app.db.query DEBUG
app.http INFO
app INFO
vendor.sdk WARN
false true false true
```

```typescript solution id=logger-levels
const ORDER = ["DEBUG", "INFO", "WARN", "ERROR"];
function effectiveLevel(name: string, config: Record<string, string>): string {
  for (let n = name; n; n = n.includes(".") ? n.slice(0, n.lastIndexOf(".")) : "") {
    if (n in config) return config[n];
  }
  return config.root;
}
function shouldLog(name: string, level: string, config: Record<string, string>): boolean {
  return ORDER.indexOf(level) >= ORDER.indexOf(effectiveLevel(name, config));
}
const config = { root: "WARN", app: "INFO", "app.db": "DEBUG", "app.db.pool": "ERROR" };
for (const n of ["app.db.pool", "app.db.query", "app.http", "app", "vendor.sdk"]) console.log(n, effectiveLevel(n, config));
console.log(shouldLog("app.http", "DEBUG", config), shouldLog("app.db.query", "DEBUG", config), shouldLog("app.db.pool", "WARN", config), shouldLog("vendor.sdk", "ERROR", config));
```

## Exercise: a bounded async appender

Implement `AsyncAppender` as a decorator over a sink: `append(line)` only enqueues (never writes
synchronously); a bounded buffer of `capacity` lines applies a **drop-lowest** policy when full (drop
the oldest `DEBUG` line if there is one, otherwise drop the incoming line), counting drops;
`flush()` writes everything queued to the inner sink, in order, and resolves when done.

```typescript exercise id=async-appender
class AsyncAppender {
  dropped = 0;
  constructor(private inner: (line: string) => Promise<void>, private capacity: number) {}
  append(line: string) {
    void this.inner(line); // TODO: enqueue with the drop policy; never write here
  }
  async flush(): Promise<void> {
    // TODO
  }
}
const written: string[] = [];
const sink = async (l: string) => { await Promise.resolve(); written.push(l); };
const a = new AsyncAppender(sink, 3);
for (const l of ["DEBUG a", "INFO b", "DEBUG c", "WARN d", "ERROR e", "INFO f"]) a.append(l);
console.log("written before flush:", written.length);
await a.flush();
console.log(written.join(" | "), "| dropped", a.dropped);
```

```text expect id=async-appender
written before flush: 0
INFO b | WARN d | ERROR e | dropped 3
```

```typescript solution id=async-appender
class AsyncAppender {
  dropped = 0;
  private buffer: string[] = [];
  constructor(private inner: (line: string) => Promise<void>, private capacity: number) {}
  append(line: string) {
    if (this.buffer.length >= this.capacity) {
      const i = this.buffer.findIndex((l) => l.startsWith("DEBUG"));
      this.dropped++;
      if (i === -1) return;                 // nothing low-priority to evict: drop the incoming line
      this.buffer.splice(i, 1);
    }
    this.buffer.push(line);
  }
  async flush(): Promise<void> {
    while (this.buffer.length) await this.inner(this.buffer.shift()!);
  }
}
const written: string[] = [];
const sink = async (l: string) => { await Promise.resolve(); written.push(l); };
const a = new AsyncAppender(sink, 3);
for (const l of ["DEBUG a", "INFO b", "DEBUG c", "WARN d", "ERROR e", "INFO f"]) a.append(l);
console.log("written before flush:", written.length);
await a.flush();
console.log(written.join(" | "), "| dropped", a.dropped);
```

## Exercise: consumer offsets and replay

Implement a tiny log-based topic: `publish(msg)`, `subscribe(id, fromBeginning)` and
`poll(id, max)` returning up to `max` unread messages for that subscriber and advancing **only that
subscriber's** offset. A subscriber created without `fromBeginning` starts at the current end.

```typescript exercise id=pubsub-offsets
class Topic {
  private log: string[] = [];
  private offsets = new Map<string, number>();
  publish(m: string) { this.log.push(m); }
  subscribe(id: string, fromBeginning = false) { /* TODO */ }
  poll(id: string, max: number): string[] { return []; /* TODO */ }
}
const t = new Topic();
t.publish("m0"); t.publish("m1");
t.subscribe("live"); t.subscribe("replay", true);
t.publish("m2"); t.publish("m3");
console.log(t.poll("live", 10).join(","), "|", t.poll("replay", 3).join(","), "|", t.poll("replay", 3).join(","), "|", t.poll("live", 10).length);
```

```text expect id=pubsub-offsets
m2,m3 | m0,m1,m2 | m3 | 0
```

```typescript solution id=pubsub-offsets
class Topic {
  private log: string[] = [];
  private offsets = new Map<string, number>();
  publish(m: string) { this.log.push(m); }
  subscribe(id: string, fromBeginning = false) { this.offsets.set(id, fromBeginning ? 0 : this.log.length); }
  poll(id: string, max: number): string[] {
    const from = this.offsets.get(id)!;
    const batch = this.log.slice(from, from + max);
    this.offsets.set(id, from + batch.length);
    return batch;
  }
}
const t = new Topic();
t.publish("m0"); t.publish("m1");
t.subscribe("live"); t.subscribe("replay", true);
t.publish("m2"); t.publish("m3");
console.log(t.poll("live", 10).join(","), "|", t.poll("replay", 3).join(","), "|", t.poll("replay", 3).join(","), "|", t.poll("live", 10).length);
```

## Interview check

**Q: Which patterns make up a logging framework?**
> A facade API (SLF4J style) in front of the implementation; strategies for formatters and
> appenders so format and destination vary independently; a chain from a logger up through its
> parents to the root (with additivity); filters as a chain of responsibility; decorators for async
> buffering and redaction; a factory that caches one logger per name.

**Q: How do you keep logging from slowing the application down?**
> Check the level before building the message (lazy or parameterised messages), write through a
> bounded async buffer with a background worker, batch remote writes, and decide the overflow
> policy explicitly: block, drop lowest levels first with a counter, or spill to disk. Never let an
> appender exception reach the caller, and flush on shutdown.

**Q: Observer vs pub/sub in this design?**
> Observer has the subject call its observers directly, usually synchronously. Pub/sub puts a broker
> and topics between them, so publishers and subscribers never reference each other, and with a
> queue or log they are also decoupled in time and can live in different processes.

**Q: What delivery guarantee does your broker give, and what does a consumer have to do?**
> At-least-once: the offset advances only after the handler acknowledges, and failures are retried
> up to a limit before the message goes to a dead-letter queue. So a message can be processed twice,
> and consumers must be idempotent, for example by recording processed message ids. At-most-once
> commits first and risks loss; effectively-once needs idempotency or a transaction that covers both
> the side effect and the offset.

**Q: How do consumer groups differ from multiple subscribers, and how is ordering kept?**
> Separate subscribers (or groups) each have their own offset and each receive every message
> (fan-out). Members of one group share an offset, so each message goes to one member (load
> sharing). Ordering holds per group if the group processes sequentially. With parallelism it holds
> per partition, so you partition by a key such as the order id to keep each entity's events in
> order.
