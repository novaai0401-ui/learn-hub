---
title: Counters and atomicity
description: INCR, DECR, INCRBY and INCRBYFLOAT, why they are race-free, and how read-modify-write in the client goes wrong.
minutes: 10
objectives:
  - Build counters with INCR/INCRBY/DECRBY/INCRBYFLOAT and understand their return types
  - Explain why single-threaded execution makes every command atomic
  - Recognize the lost-update race and know which Redis features avoid it
---

## Explain it like I'm 10

Redis can count for you. INCR adds 1 to a number and gives back the new value, safely, even when many people press it at once.

Think of a tally counter clicker at a school gate. Each child entering clicks once. If instead every child had to read the number, add one in their head and write it down, two children at the same moment would both write "8" and one entry would be lost.

Tiny example: views:home is 7. Two visitors arrive at once and both run INCR. Redis does one, then the other, so the answer is 9. If both apps had read 7 and written 8, you would wrongly get 8.

**Words to know**
- **INCR / DECR**: add or subtract 1.
- **INCRBY / INCRBYFLOAT**: add any whole number, or a decimal.
- **Atomic**: happens completely, with nothing else squeezing in halfway.
- **Race condition**: a bug where two actions at the same time interfere.
- **Read-modify-write**: read a value, change it in the app, write it back; unsafe without protection.
- **Counter pattern**: using INCR for page views, IDs or limits.

## INCR family

Strings that look like integers can be incremented in place. The key is created at 0 if absent,
and the reply is the **new** value — so you learn the result without a second round trip.

```redis run
INCR visits
INCR visits
INCRBY visits 10
DECR visits
DECRBY visits 5
GET visits
INCRBYFLOAT price 10.5
INCRBYFLOAT price 2
```

Note the types: `INCR*` return integers, `INCRBYFLOAT` returns a **bulk string** (floats are
formatted as strings to avoid precision ambiguity). Values are stored as strings, but Redis uses an
internal integer encoding (`OBJECT ENCODING key` shows `int`) so counters are compact and fast.

Limits: 64-bit signed integers. Incrementing a non-numeric string errors:

```redis run
SET name Ada
INCR name
```

On a real server, overflowing the 64-bit range also errors rather than wrapping (this emulator uses
JavaScript numbers, so do not test that here):

```text
127.0.0.1:6379> SET big 9223372036854775807
OK
127.0.0.1:6379> INCR big
(error) ERR increment or decrement would overflow
```

## Why every command is atomic

Because Redis executes commands one at a time on a single thread, `INCR` cannot interleave with
another client's `INCR`. Ten clients each sending `INCR hits` 1000 times leave `hits` at exactly 10000.
No locks, no CAS loops — the serialization comes for free from the execution model.

Contrast the **client-side** read-modify-write that beginners write:

```text
client A: GET hits        -> 41
client B: GET hits        -> 41
client A: SET hits 42
client B: SET hits 42     -> one increment lost
```

The individual commands are atomic, but the *sequence* is not. Whenever your logic is "read a value,
compute, write it back", you need one of:

1. a single command that does it server-side (`INCR`, `HINCRBY`, `ZINCRBY`, `APPEND`, `SETNX`…),
2. `MULTI`/`EXEC` with `WATCH` (optimistic locking), or
3. a Lua script (`EVAL`), which runs atomically.

## Counter patterns

* **Hit counters**: `INCR page:/home:views` — fire-and-forget, insanely cheap.
* **Daily counters with auto-cleanup**: `INCR views:2026-10-25` then `EXPIRE` once (see next lesson).
* **Rate limiting (fixed window)**: `INCR rl:user:7:minute` and reject when the reply exceeds the limit.
* **ID generation**: `INCR seq:order` gives monotonic unique IDs across many app servers.
* **Stock decrement**: `DECRBY stock:sku 1` then check the reply; if it went negative, `INCRBY` it back
  (or use Lua to check-and-decrement atomically).

```redis run
SET stock:sku42 2
DECRBY stock:sku42 1
DECRBY stock:sku42 1
DECRBY stock:sku42 1
INCRBY stock:sku42 1
```

The third decrement "succeeded" and returned `-1`. Redis will not stop you: you must detect the
negative reply and compensate, or make the check part of a Lua script.

## Exercise: order IDs

Generate three order IDs from a sequence that starts at 1000 (the first reply should be `1001`),
then show the final value of the sequence.

```redis exercise id=order-ids
# TODO: initialize seq:order to 1000 without printing a reply other than OK
# TODO: take three IDs
# TODO: read the sequence
```

```text expect id=order-ids
OK
(integer) 1001
(integer) 1002
(integer) 1003
"1003"
```

```redis solution id=order-ids
SET seq:order 1000
INCR seq:order
INCR seq:order
INCR seq:order
GET seq:order
```

## Exercise: wallet with cents

A wallet balance is stored as a float string. Start `wallet:9` at `19.5`, add `0.25`, then subtract
`4.75`. Print the final balance with a single command in each step (three replies).

```redis exercise id=wallet-float
# TODO: three INCRBYFLOAT calls
```

```text expect id=wallet-float
"19.5"
"19.75"
"15"
```

```redis solution id=wallet-float
INCRBYFLOAT wallet:9 19.5
INCRBYFLOAT wallet:9 0.25
INCRBYFLOAT wallet:9 -4.75
```

## Interview check

- **Why is INCR safe under concurrency without any locking?**
  > Redis runs commands serially on one thread, so each INCR reads and writes the value without interleaving. Atomicity is a property of the execution model, not of a lock.
- **Where does the lost-update problem appear with Redis, then?**
  > Whenever the application does GET → compute → SET across multiple commands. Two clients can read the same value and both write back, losing one update. Fix with a single server-side command, WATCH/MULTI, or a Lua script.
- **Why does INCRBYFLOAT return a string while INCR returns an integer?**
  > RESP has no float type. Floats are returned as bulk strings formatted by Redis to avoid locale and precision ambiguities; integers have a native reply type.
- **How would you implement check-then-decrement for inventory so stock never goes negative?**
  > Either DECRBY and compensate with INCRBY when the reply is negative (safe because both are atomic, though a brief negative is visible), or run a Lua script that reads, checks and decrements atomically in one step.
- **What is the maximum value an INCR counter can hold?**
  > A signed 64-bit integer (9223372036854775807). Incrementing past it returns an overflow error rather than wrapping.
