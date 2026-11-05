---
title: "Lab: WATCH retries, Lua lock release and a token bucket"
description: Practise the three check-and-act patterns the emulator cannot run (WATCH, a compare-and-delete script, a token bucket script) by modelling their exact server-side logic in JavaScript.
minutes: 15
objectives:
  - Trace an optimistic WATCH / MULTI / EXEC conflict and its retry
  - Write the compare-and-delete lock release and enforce a fencing token
  - Implement the token-bucket arithmetic a Lua rate limiter runs per request
---

## Explain it like I'm 10

This practice lesson rebuilds three safety patterns in JavaScript, because the browser tool cannot run them for real: WATCH with retries, a safe lock release script, and a token bucket rate limiter.

Think of practising a fire drill with chalk lines on the playground instead of a real fire. The steps are exactly the same, so you learn them properly.

- **WATCH**: like a version sticker on a jar; if the number changed since you looked, start again.
- **Lock release**: only the child holding the matching ticket may hand back the classroom key. A numbered "fence" ticket also lets the cupboard refuse a late child with an old, lower number.
- **Token bucket**: a jar that refills with 1 token per second, up to 3; each request takes one token, and an empty jar means "wait".

Tiny example: with a bucket of 3, four requests at the same moment let 3 through and refuse the fourth. One second later, one token has dripped back, so the next request is allowed.

**Words to know**
- **Version check**: comparing a counter to see if something changed.
- **Retry loop**: trying again after a conflict.
- **Compare-and-delete**: delete a key only if it still holds your value.
- **Token bucket**: a rate limiter that allows short bursts and refills steadily.
- **Refill rate**: how fast tokens come back.
- **Model**: code that copies the server's rules.

## Why this lab is in JavaScript

The redis-cli emulator in this course does **not** implement `WATCH`, `EVAL`, `EVALSHA` or `FCALL`.
Real Redis does. The cells below model *exactly* the logic the server runs, so you practise the
decisions an interviewer asks about. The real commands are shown next to each model.

## WATCH is a version check

On a real server, `WATCH k` remembers that `k` must be unmodified at `EXEC` time. If any client
writes `k` in between (or it expires or is evicted), `EXEC` returns a null reply, shown by redis-cli
as `(nil)`, and none of the queued commands run. A per-key version counter models that:

```js run
const db = new Map();
const ver = new Map();
const write = (k, v) => { db.set(k, v); ver.set(k, (ver.get(k) ?? 0) + 1); };

write("wallet:ann", 50);
const watched = { key: "wallet:ann", v: ver.get("wallet:ann") }; // WATCH wallet:ann
write("wallet:ann", 40);                                          // another client spends 10
const exec = () => (ver.get(watched.key) === watched.v ? "OK" : "(nil)");
console.log(exec());
console.log(db.get("wallet:ann"));
```

The write landed between `WATCH` and `EXEC`, so `EXEC` prints `(nil)` and the balance stays at the other
client's 40. The real sequence is:

```redis
WATCH wallet:ann
GET wallet:ann          # "50"
MULTI
DECRBY wallet:ann 30
EXEC                    # (nil) because wallet:ann changed after WATCH
```

## Exercise: two buyers, one retry

`wallet:ann` holds 50. Clients A and B each want to take 30, but only if the balance is at least 30.
Both `WATCH` and `GET` (both see 50). B runs `MULTI/DECRBY/EXEC` first. Then A runs `EXEC`. A must
retry: it watches again, reads 20, sees insufficient funds and gives up (`UNWATCH`). Complete
`tryExec` and `attempt` so the output matches.

```js exercise id=watch-retry
const db = new Map([["wallet:ann", 50]]);
const ver = new Map([["wallet:ann", 1]]);
const write = (k, v) => { db.set(k, v); ver.set(k, ver.get(k) + 1); };

// WATCH + GET: remember the version and return the value
const watchGet = (k) => ({ key: k, v: ver.get(k), value: db.get(k) });

// TODO: EXEC succeeds only if the watched version is unchanged; then apply DECRBY amount
function tryExec(w, amount) {
  return "(nil)";
}

// TODO: one full attempt: WATCH+GET, check funds, MULTI/EXEC
function attempt(name, amount) {
  return `${name}: ?`;
}

const a = watchGet("wallet:ann");
const b = watchGet("wallet:ann");
console.log(`B EXEC: ${tryExec(b, 30)}`);
console.log(`A EXEC: ${tryExec(a, 30)}`);
console.log(attempt("A retry", 30));
console.log(`balance: ${db.get("wallet:ann")}`);
```

```text expect id=watch-retry
B EXEC: OK
A EXEC: (nil)
A retry: insufficient funds (20 < 30), UNWATCH
balance: 20
```

```js solution id=watch-retry
const db = new Map([["wallet:ann", 50]]);
const ver = new Map([["wallet:ann", 1]]);
const write = (k, v) => { db.set(k, v); ver.set(k, ver.get(k) + 1); };

const watchGet = (k) => ({ key: k, v: ver.get(k), value: db.get(k) });

function tryExec(w, amount) {
  if (ver.get(w.key) !== w.v) return "(nil)";
  write(w.key, db.get(w.key) - amount);
  return "OK";
}

function attempt(name, amount) {
  const w = watchGet("wallet:ann");
  if (w.value < amount) return `${name}: insufficient funds (${w.value} < ${amount}), UNWATCH`;
  return `${name}: ${tryExec(w, amount)}`;
}

const a = watchGet("wallet:ann");
const b = watchGet("wallet:ann");
console.log(`B EXEC: ${tryExec(b, 30)}`);
console.log(`A EXEC: ${tryExec(a, 30)}`);
console.log(attempt("A retry", 30));
console.log(`balance: ${db.get("wallet:ann")}`);
```

Note that A's first decision ("50 is enough") was made on a stale read. WATCH did not stop A from
deciding wrongly. It stopped the wrong decision from being applied.

## Exercise: compare-and-delete release with a fencing token

The safe release script runs atomically on the server:

```lua
-- EVAL <script> 1 lock:inv <my-token>
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
else
  return 0
end
```

Redis 8.4 and later also have `DELEX key IFEQ value`, which does the same compare-and-delete in one
command without a script. Fencing tokens are separate: on each acquisition the holder also runs
`INCR lock:inv:fence`, and the **storage** rejects any write that carries a token lower than the
highest one it has seen.

The scenario: `w1` holds the lock (token `t1`, fence 1), stalls, and its lease expires. `w2` acquires the
lock (token `t2`, fence 2) and writes. `w1` wakes up, tries to release, then tries to write. Finally `w2`
releases. Implement `release` (the script) and `storageWrite` (the fence check).

```js exercise id=lua-release-fence
const locks = new Map();
let highestFence = 0;

// TODO: return 1 and delete if the stored token matches, else 0
function release(key, token) {
  return 0;
}
// TODO: accept only if fence >= highest seen, and remember it
function storageWrite(fence) {
  return true;
}

locks.set("lock:inv", "t2"); // w1's t1 expired; w2 now holds the lock
console.log(`w2 writes with fence 2: ${storageWrite(2)}`);
console.log(`w1 release(t1): ${release("lock:inv", "t1")}`);
console.log(`w1 writes with fence 1: ${storageWrite(1)}`);
console.log(`w2 release(t2): ${release("lock:inv", "t2")}`);
console.log(`lock exists: ${locks.has("lock:inv")}`);
```

```text expect id=lua-release-fence
w2 writes with fence 2: true
w1 release(t1): 0
w1 writes with fence 1: false
w2 release(t2): 1
lock exists: false
```

```js solution id=lua-release-fence
const locks = new Map();
let highestFence = 0;

function release(key, token) {
  if (locks.get(key) === token) {
    locks.delete(key);
    return 1;
  }
  return 0;
}
function storageWrite(fence) {
  if (fence < highestFence) return false;
  highestFence = fence;
  return true;
}

locks.set("lock:inv", "t2");
console.log(`w2 writes with fence 2: ${storageWrite(2)}`);
console.log(`w1 release(t1): ${release("lock:inv", "t1")}`);
console.log(`w1 writes with fence 1: ${storageWrite(1)}`);
console.log(`w2 release(t2): ${release("lock:inv", "t2")}`);
console.log(`lock exists: ${locks.has("lock:inv")}`);
```

The script protects the **lock** (w1 cannot delete w2's lock). Only the fence protects the **data**:
without it, w1's late write would have been accepted.

## Exercise: token bucket

A token-bucket limiter usually runs as one Lua script on a hash `{tokens, ts}`. The script refills
`tokens = min(capacity, tokens + (now - ts) * rate)`, then allows the request and takes a token if
`tokens >= 1`. In production, pass `now` in as an argument or read it with `redis.call('TIME')`; never
use the client's clock without thinking about skew. Capacity is 3 and the rate is 1 token per second.
Requests arrive at t = 0, 0, 0, 0, 1, 1.5 and 4 seconds. Print each decision and the tokens left.

```js exercise id=token-bucket
const cap = 3, rate = 1;
let tokens = cap, ts = 0;

function request(now) {
  // TODO: refill, then allow (and take one token) or reject
  return "allow";
}

for (const t of [0, 0, 0, 0, 1, 1.5, 4]) {
  console.log(`t=${t} ${request(t)} tokens=${tokens}`);
}
```

```text expect id=token-bucket
t=0 allow tokens=2
t=0 allow tokens=1
t=0 allow tokens=0
t=0 reject tokens=0
t=1 allow tokens=0
t=1.5 reject tokens=0.5
t=4 allow tokens=2
```

```js solution id=token-bucket
const cap = 3, rate = 1;
let tokens = cap, ts = 0;

function request(now) {
  tokens = Math.min(cap, tokens + (now - ts) * rate);
  ts = now;
  if (tokens >= 1) {
    tokens -= 1;
    return "allow";
  }
  return "reject";
}

for (const t of [0, 0, 0, 0, 1, 1.5, 4]) {
  console.log(`t=${t} ${request(t)} tokens=${tokens}`);
}
```

At t = 4 the bucket would hold 0.5 + 2.5 = 3 tokens, which is exactly the cap. Had the idle gap been longer, the
`min` would have stopped the bucket from storing more than 3, which is what limits the burst size.

## Interview check

- **What exactly makes EXEC return nil after WATCH?**
  > Any change to a watched key by another client between WATCH and EXEC, including expiry or eviction. The queued commands are dropped and the client must re-read and retry.
- **Why must lock release be a script and not GET then DEL?**
  > Between your GET and DEL the lock can expire and be taken by someone else, and your DEL removes their lock. The compare and the delete must be one atomic step: a Lua script, or `DELEX ... IFEQ` on Redis 8.4+.
- **Does compare-and-delete make a lock safe for correctness?**
  > No. It only stops you deleting someone else's lock. A paused holder can still write after its lease expired. The resource must check a fencing token.
- **Why do a token bucket in Lua instead of in the app?**
  > The read, refill, decide and write must be atomic per client key. Otherwise two app instances read the same token count and both allow. One script call is also a single round trip.
