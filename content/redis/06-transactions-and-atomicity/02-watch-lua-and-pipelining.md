---
title: WATCH, Lua scripts and pipelining
description: Optimistic check-and-set with WATCH, server-side logic with Lua, and why a pipeline is a network optimisation rather than a transaction.
minutes: 14
objectives:
  - Implement optimistic locking with WATCH / MULTI / EXEC and a retry loop
  - Explain why Lua scripts are atomic and when to prefer them over WATCH
  - Contrast pipelining, MULTI/EXEC and Lua on atomicity and round trips
---

## Explain it like I'm 10

Sometimes you must check a value before changing it, with nobody sneaking in between. WATCH does an optimistic check, Lua scripts run your check-and-change logic inside Redis, and pipelining just sends many commands quickly without the safety of a transaction.

Think of buying the last cookie. WATCH is noting the cookie count, then at the till, if the count changed, your purchase is cancelled and you try again. A Lua script is asking the shopkeeper to "check and sell in one move". Pipelining is passing a shopping list through the window in one go: faster, but other shoppers can still be served in between.

Tiny example: stock is 1. Two buyers both WATCH it and read 1. The first EXEC succeeds; the second gets a nil reply and retries, seeing 0.

**Words to know**
- **WATCH**: abort the next EXEC if a watched key changes.
- **Optimistic locking**: do not block; detect conflicts and retry.
- **Check-and-set**: change a value only if it is still what you expected.
- **Lua script (EVAL)**: a small program Redis runs atomically.
- **Pipelining**: sending many commands without waiting for each reply.
- **Round trip**: one message and its reply.

## WATCH: optimistic check-and-set

MULTI cannot branch on a value. `WATCH key` fixes that optimistically: if any watched key is modified
by anyone between `WATCH` and `EXEC`, the `EXEC` returns a null reply and nothing runs. The client
retries.

```redis
WATCH wallet:ann
GET wallet:ann            # "50" -> client decides 50 >= 15, enough funds
MULTI
DECRBY wallet:ann 15
INCRBY wallet:ben 15
EXEC                      # (nil) if wallet:ann changed since WATCH; otherwise the replies
```

Client-side loop:

```text
loop up to N times:
  WATCH k
  v = GET k
  if not ok(v): UNWATCH; fail
  MULTI; ...writes...; result = EXEC
  if result != nil: success, break
  # someone else wrote k: retry
```

`WATCH` is cheap but degrades under contention (many retries on a hot key). It is not supported in this
emulator, so the snippets above are static.

## Lua: the check runs on the server

`EVAL` runs a Lua script atomically: while it runs no other command executes. The script can read,
branch and write, so "check then act" becomes one indivisible step with one round trip.

```lua
-- KEYS[1] = from, KEYS[2] = to, ARGV[1] = amount
local bal = tonumber(redis.call('GET', KEYS[1]) or '0')
if bal < tonumber(ARGV[1]) then
  return redis.error_reply('INSUFFICIENT_FUNDS')
end
redis.call('DECRBY', KEYS[1], ARGV[1])
redis.call('INCRBY', KEYS[2], ARGV[1])
return bal - tonumber(ARGV[1])
```

```redis
EVAL "<script above>" 2 wallet:ann wallet:ben 15
SCRIPT LOAD "<script>"          # returns a SHA1
EVALSHA <sha1> 2 wallet:ann wallet:ben 15
```

Rules that interviewers probe:

* **Declare every key in `KEYS`.** In Cluster all keys must hash to the same slot; undeclared keys
  break routing.
* **Keep scripts short.** A long script blocks every other client (`lua-time-limit` / `busy-reply-threshold`, then
  `SCRIPT KILL`, which only works if the script has not yet written).
* **Still no rollback.** If the script errors after a write, earlier writes stay.
* Redis 7 adds **Functions** (`FUNCTION LOAD`, `FCALL`) — named, persisted, replicated libraries that
  replace ad-hoc `EVAL` for production code.

## Pipelining is not a transaction

A **pipeline** sends many commands without waiting for each reply, then reads all replies. It removes
round-trip latency (often 5-10x throughput) but other clients' commands **can** interleave.

| | Pipeline | MULTI/EXEC | Lua / Function |
|---|---|---|---|
| Round trips | 1 batch | 1 batch (if pipelined) | 1 |
| Isolation | No | Yes | Yes |
| Branch on read values | No | No (WATCH + retry) | Yes |
| Rollback | No | No | No |
| Cluster multi-key | per-node | same slot | same slot |

You can pipeline a MULTI/EXEC block — that is what most client libraries do.

## Atomic without a transaction

Many "check then write" problems disappear if you pick a command whose reply tells you the outcome.
Decrement first and compensate if you went below zero:

```redis run
SET seats 1
DECR seats
DECR seats
INCR seats
GET seats
```

The second `DECR` returned `-1`, so that buyer is rejected and the client gives the seat back with
`INCR`. No WATCH, no script, and every step is atomic.

## Exercise: decrement and compensate

`tickets` holds 2. Three buyers each run `DECR tickets`. The third sees a negative result and must undo
its decrement. Show the final stock.

```redis setup
SET tickets 2
```

```redis exercise id=decr-compensate
# TODO: three DECR, one compensating INCR, then GET
```

```text expect id=decr-compensate
(integer) 1
(integer) 0
(integer) -1
(integer) 0
"0"
```

```redis solution id=decr-compensate
DECR tickets
DECR tickets
DECR tickets
INCR tickets
GET tickets
```

## Exercise: change your mind

Start a transaction that would wipe the `cart:7` hash (`DEL cart:7`), then abandon it. Prove the cart
still has its 2 fields.

```redis exercise id=discard-cart
HSET cart:7 sku1 2 sku2 1
# TODO: MULTI, DEL, DISCARD, HLEN
```

```text expect id=discard-cart
(integer) 2
OK
QUEUED
OK
(integer) 2
```

```redis solution id=discard-cart
HSET cart:7 sku1 2 sku2 1
MULTI
DEL cart:7
DISCARD
HLEN cart:7
```

## Interview check

- **How does WATCH work?**
  > It marks keys; if any is modified by another client (or expires) before EXEC, EXEC returns nil and nothing runs. It is optimistic concurrency control: read, decide, MULTI/EXEC, retry on nil.
- **WATCH or Lua for an inventory decrement?**
  > Lua (or a single atomic command): one round trip, no retries under contention. WATCH suits low-contention cases where logic must stay on the client.
- **Is a pipeline atomic?**
  > No. It batches commands to save round trips, but other clients' commands can run between them. Wrap in MULTI/EXEC or use Lua when you need isolation.
- **What are the risks of Lua scripts?**
  > A slow script blocks the whole server; no rollback after partial writes; in Cluster all keys must be passed in KEYS and live in one slot. Keep them short and deterministic.
