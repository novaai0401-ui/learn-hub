---
title: Concurrency in low-level design, simulated
description: Reproduce and fix the races LLD interviewers ask about - two parking gates claiming one spot, a distributed rate limiter over-admitting, a vending machine selling its last item twice, and an elevator controller hit by concurrent calls.
minutes: 22
objectives:
  - Reproduce a check-then-act race deterministically and fix it with a mutex, compare-and-set or an atomic store operation
  - Explain why Redis INCR or a Lua script makes a distributed limiter correct and a GET then SET does not
  - Choose between locking, optimistic concurrency, single-writer queues (actors) and database row locks
---

## Explain it like I'm 10

When two things happen at the same time, they can trip over each other. This lesson shows the common races in design questions and how to fix them.

**Picture it:** two children see one last biscuit on the plate. Both think "it is free", both reach, and both believe they got it. The problem is checking and then acting as two separate steps. The fix is a rule that makes check and take happen as one move, like only one hand allowed near the plate at a time.

**Tiny example:** a parking lot with one free spot and two gates. Both gates check "is spot 7 free?" and both see yes, then both assign it. With a lock, or with "assign spot 7 only if it is still free" done in one atomic step, only one wins.

**Words to know:**
- **Race condition**: a bug that depends on the timing of concurrent actions.
- **Check-then-act**: reading a value, then acting on it, while it may change in between.
- **Mutex / lock**: lets only one actor into a section at a time.
- **Atomic operation**: one indivisible step.
- **Optimistic concurrency**: act, but only if a version number is unchanged; otherwise retry.
- **Single writer**: one owner handles all changes to a thing, avoiding clashes.

## The one bug behind all of them: check-then-act

Every LLD concurrency question reduces to the same shape: **read state, decide, write state**, with
something able to run between the read and the write. In Java that "something" is another thread.
In Node.js and the browser there is one thread, but every `await` is a point where other tasks run,
so the race is just as real:

```text
gate A: read free spots -> [S1]          await (db round-trip) ...          write S1 = car A
gate B:            read free spots -> [S1]          await ...       write S1 = car B   <- lost update
```

The cells below simulate the I/O with `await tick()` (a resolved promise), which yields to other
tasks exactly as a database call would, but finishes in a deterministic order. They model the
**interleaving**, which is the thing that matters. Real systems add timing randomness, which only
makes the bug rarer and harder to reproduce.

| Fix | Mechanism | Where it lives |
|---|---|---|
| Mutual exclusion | one task in the critical section at a time | in process: a mutex / `synchronized` / `ReentrantLock`; across processes: a DB row lock or a distributed lock |
| Optimistic concurrency (compare-and-set) | write only if the value is still what you read; otherwise retry | `AtomicInteger.compareAndSet`, `UPDATE ... WHERE version = ?`, Redis `WATCH`/`MULTI`, ETag `If-Match` |
| Atomic primitive | let the store do read-decide-write as one operation | Redis `INCR`, a Lua script, `UPDATE spots SET car = ? WHERE id = ? AND car IS NULL`, `SELECT ... FOR UPDATE SKIP LOCKED` |
| Single writer (actor / queue) | all mutations for one entity go through one serial queue | an event loop per elevator, a Kafka partition per key, an Akka actor |

## Parking lot: two gates, one free spot

```typescript run
const tick = () => Promise.resolve();          // a simulated I/O round-trip: yields to other tasks

class Lot {
  spots = new Map<string, string | null>([["S1", null], ["S2", null]]);
  async findFree(): Promise<string | undefined> { await tick(); return [...this.spots].find(([, car]) => car === null)?.[0]; }
  async assign(spot: string, car: string) { await tick(); this.spots.set(spot, car); }
}

// 1. Naive: check-then-act across an await
async function parkNaive(lot: Lot, car: string) {
  const spot = await lot.findFree();
  if (!spot) return `${car}: FULL`;
  await lot.assign(spot, car);
  return `${car}: ${spot}`;
}
const lot1 = new Lot();
console.log("naive:", (await Promise.all(["A", "B", "C"].map((c) => parkNaive(lot1, c)))).join(", "), [...lot1.spots].map(([s, c]) => `${s}=${c}`).join(" "));

// 2. Mutex: a promise-chain lock serialises the critical section in one process
class Mutex {
  private tail: Promise<void> = Promise.resolve();
  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((r) => (release = r));
    await prev;
    try { return await fn(); } finally { release(); }
  }
}
const lot2 = new Lot(), mutex = new Mutex();
const parkLocked = (car: string) => mutex.runExclusive(() => parkNaive(lot2, car));
console.log("mutex:", (await Promise.all(["A", "B", "C"].map(parkLocked))).join(", "), [...lot2.spots].map(([s, c]) => `${s}=${c}`).join(" "));

// 3. Atomic conditional update: the store claims only if still free (what a DB does with
//    UPDATE spots SET car = $1 WHERE id = $2 AND car IS NULL  -> rowCount 0 or 1)
class AtomicLot extends Lot {
  async claimIfFree(spot: string, car: string): Promise<boolean> {
    await tick();
    if (this.spots.get(spot) !== null) return false;   // runs without an await in between: atomic here
    this.spots.set(spot, car);
    return true;
  }
}
async function parkCas(lot: AtomicLot, car: string): Promise<string> {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const spot = await lot.findFree();
    if (!spot) return `${car}: FULL`;
    if (await lot.claimIfFree(spot, car)) return `${car}: ${spot}${attempt > 1 ? ` (retry ${attempt - 1})` : ""}`;
  }
  return `${car}: gave up`;
}
const lot3 = new AtomicLot();
console.log("cas:", (await Promise.all(["A", "B", "C"].map((c) => parkCas(lot3, c)))).join(", "));
```

What to say about each fix:

- The **in-process mutex** is correct only while there is one process. Two gate servers each have
  their own mutex, so the race comes back. The lock must live where the shared state lives.
- The **conditional update** pushes atomicity into the database. It scales across processes and
  needs no lock service. Losers retry, so under heavy contention many tasks waste work (livelock risk:
  cap the retries and add jitter).
- In SQL, many gates allocating at once should use `SELECT id FROM spots WHERE car IS NULL AND
  size = $1 ORDER BY floor LIMIT 1 FOR UPDATE SKIP LOCKED`, then update in the same transaction. Each
  gate locks a *different* free row instead of all of them fighting over the first one.
- Lock ordering prevents **deadlock** when an operation needs two locks (move a car between spots):
  always acquire in a global order (by spot id).

## Distributed rate limiter: GET then SET over-admits

With three API instances sharing a Redis counter, the naive "read count, compare, write count + 1"
lets every instance read the same value. Redis executes each command atomically and one at a time,
so the fixes are: use a single atomic command (`INCR`, then compare the returned value), or run the
whole read-decide-write as a **Lua script** (`EVAL`), which Redis also runs atomically.

```typescript run
const tick = () => Promise.resolve();
// A fake Redis: each command is atomic; a network round-trip separates commands.
class FakeRedis {
  private data = new Map<string, number>();
  async get(k: string) { await tick(); return this.data.get(k) ?? 0; }
  async set(k: string, v: number) { await tick(); this.data.set(k, v); }
  async incr(k: string) { await tick(); const v = (this.data.get(k) ?? 0) + 1; this.data.set(k, v); return v; }
  // EVAL: the script body runs with no interleaving, like a Lua script in Redis
  async eval<T>(script: (store: Map<string, number>) => T): Promise<T> { await tick(); return script(this.data); }
}
const LIMIT = 5;
async function naiveAllow(r: FakeRedis, key: string) {
  const n = await r.get(key);                 // three instances can all read 4
  if (n >= LIMIT) return false;
  await r.set(key, n + 1);
  return true;
}
async function incrAllow(r: FakeRedis, key: string) {
  return (await r.incr(key)) <= LIMIT;         // the increment and the read are one operation
}
async function scriptAllow(r: FakeRedis, key: string) {
  return r.eval((s) => { const n = s.get(key) ?? 0; if (n >= LIMIT) return false; s.set(key, n + 1); return true; });
}
for (const [name, allow] of [["GET+SET", naiveAllow], ["INCR", incrAllow], ["EVAL", scriptAllow]] as const) {
  const redis = new FakeRedis();
  // 12 requests from one client arrive at 3 instances concurrently
  const results = await Promise.all(Array.from({ length: 12 }, () => allow(redis, "rl:client-1:window-0")));
  console.log(name.padEnd(8), "admitted", results.filter(Boolean).length, "of 12 (limit", LIMIT + ")");
}
```

Details interviewers follow up on:

- **Fixed window with INCR**: `INCR rl:{client}:{window}`; on the result `1`, also `EXPIRE` the key
  for the window length. Doing `INCR` and `EXPIRE` as separate commands risks a key without a TTL if
  the process dies in between, so put both in a `MULTI`/`EXEC` transaction or a Lua script.
- **Token bucket in Lua**: store `tokens` and `last_refill` in a hash; the script refills lazily from
  the elapsed time, spends a token if available, and writes both fields back. Use Redis's own clock
  (`TIME`) or pass one timestamp from the caller, never several app-server clocks that drift.
- **Cluster**: a Lua script may only touch keys in one hash slot, so put a per-client hash tag in the
  key (`rl:{client-1}`).
- **Latency and availability**: every request now costs a Redis round-trip. Options are a local
  pre-check (local bucket of N / instances), batching, or accepting approximate limits. Decide
  whether to **fail open** (allow traffic if Redis is down: availability) or **fail closed** (reject:
  protection), per endpoint.

## Vending machine: two buyers, one last item

A networked vending machine (or any inventory) has the same race. The point of the state pattern
is that **transitions happen one at a time**. If two requests run transitions concurrently, the
state machine is meaningless. Options: a lock per machine, a compare-and-set on `(state, stock)`, or
a **single-writer queue** that processes commands for one machine strictly in order. Hardware vending
machines get the last one for free, because a single microcontroller loop is a single writer.

## Elevator: a single writer per car

Hall calls arrive concurrently from many floors, and the scheduler mutates each car's stop list. The
idiomatic design is an **actor**: each car owns a mailbox (a queue) and one loop that takes a command,
updates state and moves. Nobody else touches the car's state. The dispatcher only *sends* commands.
This removes locks entirely, gives a total order of events per car, and is how real controllers and
game loops work. The cost: a command's effect is not immediate (it waits in the queue), and a slow
handler delays every later command for that car.

```typescript run
type Cmd = { kind: "call"; floor: number; from: string } | { kind: "step" };
class CarActor {
  private mailbox: Cmd[] = [];
  private running = false;
  floor = 0;
  stops = new Set<number>();
  log: string[] = [];
  send(cmd: Cmd) { this.mailbox.push(cmd); void this.drain(); }
  private async drain() {
    if (this.running) return;                 // one loop at a time: the single writer
    this.running = true;
    while (this.mailbox.length) {
      const cmd = this.mailbox.shift()!;
      await Promise.resolve();                // handling takes time; other senders keep enqueuing
      if (cmd.kind === "call") { this.stops.add(cmd.floor); this.log.push(`queued ${cmd.floor} (${cmd.from})`); }
      else if (this.stops.size) {
        const target = [...this.stops].sort((a, b) => Math.abs(a - this.floor) - Math.abs(b - this.floor) || a - b)[0];
        this.floor = target; this.stops.delete(target); this.log.push(`arrive ${target}`);
      }
    }
    this.running = false;
  }
  async idle() { while (this.running || this.mailbox.length) await Promise.resolve(); }
}
const car = new CarActor();
// many concurrent senders; none of them touches car.stops directly
await Promise.all([
  (async () => { car.send({ kind: "call", floor: 5, from: "lobby" }); car.send({ kind: "step" }); })(),
  (async () => { await Promise.resolve(); car.send({ kind: "call", floor: 2, from: "floor 2" }); car.send({ kind: "call", floor: 5, from: "floor 5" }); })(),
  (async () => { car.send({ kind: "step" }); car.send({ kind: "step" }); })(),
]);
car.send({ kind: "step" }); car.send({ kind: "step" });     // steps that arrived before any stop were no-ops
await car.idle();
console.log(car.log.join(" | "), "| final floor", car.floor, "| pending", car.stops.size);
```

## Choosing a strategy

| Situation | Prefer |
|---|---|
| One process, short critical section | a mutex (`synchronized`, `ReentrantLock`, a promise-chain lock in Node) |
| Shared database is the source of truth | conditional update or optimistic version check; `FOR UPDATE SKIP LOCKED` for work queues |
| High contention on one hot entity | a single-writer queue per entity (actor, partition by key) |
| Counters and limits in Redis | `INCR`/`DECR` or a Lua script; never GET then SET |
| Long holds across user think-time (seat selection) | a lease with a TTL (hold expires), not a lock held open |
| A lock across services | prefer a database constraint; if you must, a lease with a **fencing token** (Redlock without fencing is unsafe under pauses, per Kleppmann) |

Java vocabulary to have ready: `synchronized` and intrinsic locks, `ReentrantLock` with `tryLock`
timeouts, `ReadWriteLock`, `AtomicInteger` and `compareAndSet`, `ConcurrentHashMap.compute` (an
atomic read-modify-write per key), `Semaphore` for permits (N gates, N connections), and
`ExecutorService` with a single thread as an actor.

## Exercise: implement the mutex

Implement `Mutex.runExclusive(fn)` so that at most one `fn` runs at a time, in arrival order, and the
lock is released even when `fn` throws. The ticket counter below must end at `4` with no duplicate
numbers, and the failing task must not block the ones after it.

```typescript exercise id=async-mutex
const tick = () => Promise.resolve();
class Mutex {
  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    return fn(); // TODO: serialise callers, release on success and failure
  }
}
let counter = 0;
const m = new Mutex();
async function nextTicket(who: string): Promise<string> {
  return m.runExclusive(async () => {
    const n = counter;        // read
    await tick();             // I/O between read and write
    if (who === "bad") throw new Error("printer jam");
    counter = n + 1;          // write
    return `${who}#${counter}`;
  });
}
const results = await Promise.allSettled(["a", "b", "bad", "c", "d"].map(nextTicket));
console.log(results.map((r) => (r.status === "fulfilled" ? r.value : `error:${(r.reason as Error).message}`)).join(" "));
console.log("counter", counter);
```

```text expect id=async-mutex
a#1 b#2 error:printer jam c#3 d#4
counter 4
```

```typescript solution id=async-mutex
const tick = () => Promise.resolve();
class Mutex {
  private tail: Promise<void> = Promise.resolve();
  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((r) => (release = r));
    await prev;
    try { return await fn(); } finally { release(); }
  }
}
let counter = 0;
const m = new Mutex();
async function nextTicket(who: string): Promise<string> {
  return m.runExclusive(async () => {
    const n = counter;
    await tick();
    if (who === "bad") throw new Error("printer jam");
    counter = n + 1;
    return `${who}#${counter}`;
  });
}
const results = await Promise.allSettled(["a", "b", "bad", "c", "d"].map(nextTicket));
console.log(results.map((r) => (r.status === "fulfilled" ? r.value : `error:${(r.reason as Error).message}`)).join(" "));
console.log("counter", counter);
```

## Exercise: optimistic concurrency for the last item

Two buyers try to buy from the same vending slot, which has `qty: 1`. Implement `buy(store, buyer)`
with optimistic concurrency: read `{ qty, version }`, and if `qty > 0` call
`store.compareAndSet(expectedVersion, newQty)`, which succeeds only when the version is unchanged
(and then bumps it). On a failed CAS, re-read and retry (at most 3 attempts). Return
`"<buyer>: bought"` or `"<buyer>: sold out"`.

```typescript exercise id=cas-vending
const tick = () => Promise.resolve();
class SlotStore {
  private qty = 1;
  private version = 0;
  casFailures = 0;
  async read() { await tick(); return { qty: this.qty, version: this.version }; }
  async compareAndSet(expected: number, newQty: number) {
    await tick();
    if (this.version !== expected) { this.casFailures++; return false; }
    this.qty = newQty; this.version++;
    return true;
  }
  get current() { return this.qty; }
}
async function buy(store: SlotStore, buyer: string): Promise<string> {
  const s = await store.read();       // TODO: CAS with retry instead of a blind write
  return s.qty > 0 ? `${buyer}: bought` : `${buyer}: sold out`;
}
const store = new SlotStore();
console.log((await Promise.all([buy(store, "ada"), buy(store, "bo")])).join(", "));
console.log("qty", store.current, "cas failures", store.casFailures);
```

```text expect id=cas-vending
ada: bought, bo: sold out
qty 0 cas failures 1
```

```typescript solution id=cas-vending
const tick = () => Promise.resolve();
class SlotStore {
  private qty = 1;
  private version = 0;
  casFailures = 0;
  async read() { await tick(); return { qty: this.qty, version: this.version }; }
  async compareAndSet(expected: number, newQty: number) {
    await tick();
    if (this.version !== expected) { this.casFailures++; return false; }
    this.qty = newQty; this.version++;
    return true;
  }
  get current() { return this.qty; }
}
async function buy(store: SlotStore, buyer: string): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const s = await store.read();
    if (s.qty <= 0) return `${buyer}: sold out`;
    if (await store.compareAndSet(s.version, s.qty - 1)) return `${buyer}: bought`;
  }
  return `${buyer}: try again later`;
}
const store = new SlotStore();
console.log((await Promise.all([buy(store, "ada"), buy(store, "bo")])).join(", "));
console.log("qty", store.current, "cas failures", store.casFailures);
```

## Exercise: an atomic token bucket "script"

Write the body of a token-bucket script for the fake Redis below. The script receives the store, the
key, the current time in ms, the capacity and the refill rate per second. It reads
`{ tokens, last }` (missing means a full bucket at `now`), refills lazily, spends one token if
`tokens >= 1`, writes the bucket back and returns `true` or `false`. Because `eval` runs the whole
script without interleaving, 8 concurrent requests with capacity 5 must admit exactly 5, and after
2 seconds at 1 token per second, two more.

```typescript exercise id=redis-token-bucket
const tick = () => Promise.resolve();
type Bucket = { tokens: number; last: number };
class FakeRedis {
  data = new Map<string, Bucket>();
  async eval<T>(script: (s: Map<string, Bucket>) => T): Promise<T> { await tick(); return script(this.data); }
}
function tokenBucketScript(s: Map<string, Bucket>, key: string, now: number, capacity: number, perSec: number): boolean {
  return true; // TODO
}
const redis = new FakeRedis();
const hit = (now: number) => redis.eval((s) => tokenBucketScript(s, "tb:{u1}", now, 5, 1));
const burst = await Promise.all(Array.from({ length: 8 }, () => hit(0)));
console.log("burst admitted", burst.filter(Boolean).length);
const later = await Promise.all(Array.from({ length: 3 }, () => hit(2000)));
console.log("after 2s admitted", later.filter(Boolean).length, "tokens left", redis.data.get("tb:{u1}")!.tokens);
```

```text expect id=redis-token-bucket
burst admitted 5
after 2s admitted 2 tokens left 0
```

```typescript solution id=redis-token-bucket
const tick = () => Promise.resolve();
type Bucket = { tokens: number; last: number };
class FakeRedis {
  data = new Map<string, Bucket>();
  async eval<T>(script: (s: Map<string, Bucket>) => T): Promise<T> { await tick(); return script(this.data); }
}
function tokenBucketScript(s: Map<string, Bucket>, key: string, now: number, capacity: number, perSec: number): boolean {
  const b = s.get(key) ?? { tokens: capacity, last: now };
  const tokens = Math.min(capacity, b.tokens + ((now - b.last) / 1000) * perSec);
  const ok = tokens >= 1;
  s.set(key, { tokens: ok ? tokens - 1 : tokens, last: now });
  return ok;
}
const redis = new FakeRedis();
const hit = (now: number) => redis.eval((s) => tokenBucketScript(s, "tb:{u1}", now, 5, 1));
const burst = await Promise.all(Array.from({ length: 8 }, () => hit(0)));
console.log("burst admitted", burst.filter(Boolean).length);
const later = await Promise.all(Array.from({ length: 3 }, () => hit(2000)));
console.log("after 2s admitted", later.filter(Boolean).length, "tokens left", redis.data.get("tb:{u1}")!.tokens);
```

## Interview check

**Q: Node.js is single-threaded. Can it have race conditions?**
> Yes. Every `await` lets other tasks run, so a read, an await, then a write is a check-then-act race:
> two requests read the same free spot or the same counter and both write. The fixes are the same as
> with threads: serialise (a mutex or a per-key queue), use optimistic concurrency, or push the
> read-decide-write into one atomic operation in the shared store.

**Q: Two parking gates on two servers allocate the same spot. How do you fix it?**
> An in-process lock does not help across servers; the lock must live with the shared state. Use a
> conditional update (`UPDATE spots SET car = $1 WHERE id = $2 AND car IS NULL`, checking that one row
> changed) with a retry, or `SELECT ... FOR UPDATE SKIP LOCKED` so concurrent gates each lock a
> different free row in one transaction. Add a unique constraint as the last line of defence.

**Q: Why is GET then SET wrong for a Redis rate limiter, and what is right?**
> Several instances can GET the same count before any SET, so all of them admit. Use `INCR` and
> compare the returned value (with `EXPIRE` in the same `MULTI` or script), or a Lua script for a
> token bucket. Redis runs each command and each script atomically. In a cluster, keep the keys in one
> hash slot with a hash tag.

**Q: Pessimistic vs optimistic locking?**
> Pessimistic locks first and blocks others: good under high contention or when retries are
> expensive, but it risks deadlock and holds resources. Optimistic reads freely and checks a version
> on write, retrying on conflict: good under low contention and across user think-time, but it wastes
> work and can livelock under heavy contention unless retries are capped with jitter.

**Q: How do you design an elevator controller to be safe under concurrent requests?**
> Make each car a single writer: an actor with a mailbox and one loop that applies commands in order,
> while the dispatcher only sends messages. That gives a total order of events per car without locks.
> The trade-off is queueing latency, so keep handlers fast and never block inside the loop.
