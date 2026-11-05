---
title: MULTI, EXEC and why there is no rollback
description: Queue commands and run them as one isolated block, and understand exactly what Redis does when a command inside fails.
minutes: 12
objectives:
  - Queue commands with MULTI and execute them with EXEC or throw them away with DISCARD
  - Explain the isolation guarantee and what "atomic" means in Redis
  - Distinguish queue-time errors from run-time errors and predict the outcome of each
---

## Explain it like I'm 10

Every single Redis command already runs without interruption. MULTI and EXEC let you bundle several commands so they run one after another with nothing from other clients in between. But if one command fails, the others still happen; there is no undo.

Think of handing the teacher a list of three errands to do in one go, and nobody can interrupt. If errand two turns out to be impossible, the teacher still does errands one and three. Nothing is put back.

Tiny example: MULTI, INCR a, INCR b, EXEC runs both increments together. If you queue INCR on a key holding the word "hi", that one command errors at EXEC time, but the others still apply. A typo in a command name, though, makes Redis cancel the whole batch before it runs.

**Words to know**
- **Atomic**: runs without other commands squeezing in.
- **MULTI**: start queuing commands.
- **EXEC**: run the queued commands together.
- **DISCARD**: throw away the queue.
- **Rollback**: undoing earlier steps after a failure; Redis does not do this.
- **Isolation**: other clients do not see a half-finished batch.

## Single commands are already atomic

Redis executes commands on one thread, one at a time. `INCR`, `LMOVE`, `ZPOPMIN`, `SET ... NX` can
never be interleaved with another client's command. You only need a transaction when **several**
commands must run as a unit.

## MULTI / EXEC

`MULTI` starts queueing. Every following command replies `QUEUED` instead of running. `EXEC` runs the
whole queue back-to-back — no other client's command can run in the middle — and returns one array
with each command's reply.

```redis run
SET acct:a 100
SET acct:b 20
MULTI
DECRBY acct:a 30
INCRBY acct:b 30
EXEC
MGET acct:a acct:b
```

`DISCARD` throws the queue away; nothing ran, nothing changes.

```redis run
SET stock 5
MULTI
DECRBY stock 5
DISCARD
GET stock
```

## What "atomic" means here

| Property | Redis MULTI/EXEC |
|---|---|
| Isolation | Yes. Queued commands run serially with nothing interleaved. |
| All-or-nothing *execution* | Yes, in the sense that either all queued commands are executed or none are (e.g. if the client disconnects before EXEC). |
| Rollback on failure | **No.** If a command fails at run time, the others still run and stay applied. |
| Reads inside the block | You cannot read a value and branch on it — replies only arrive after EXEC. |

### Two kinds of errors

1. **Queue-time error** — wrong arity, unknown command. Real Redis flags the transaction and `EXEC`
   returns `EXECABORT`; nothing runs.
2. **Run-time error** — e.g. `INCR` on a key holding a non-number. The command fails with an error
   reply *in the EXEC array*, and every other command still executes.

```redis run
SET name bob
MULTI
INCR visits
INCR name
SET done yes
EXEC
GET visits
GET done
```

Why no rollback? Redis's reasoning: run-time errors are programming errors (wrong type, wrong key)
that should be caught in development, and skipping rollback keeps the engine simple and fast. The
practical consequence: **validate before you write**, or use a Lua script that checks first.

> The emulator queues any command and reports errors at EXEC time, so it shows run-time-error
> behaviour. In real Redis, a typo such as `INCRR x` inside MULTI aborts the whole transaction with
> `(error) EXECABORT Transaction discarded because of previous errors.`

## Exercise: transfer between accounts

`wallet:ann` holds 50 and `wallet:ben` holds 10. Move 15 from Ann to Ben in a single transaction, then
read both balances with one command.

```redis exercise id=wallet-transfer
SET wallet:ann 50
SET wallet:ben 10
# TODO: MULTI, DECRBY, INCRBY, EXEC, then MGET both wallets
```

```text expect id=wallet-transfer
OK
OK
OK
QUEUED
QUEUED
1) (integer) 35
2) (integer) 25
1) "35"
2) "25"
```

```redis solution id=wallet-transfer
SET wallet:ann 50
SET wallet:ben 10
MULTI
DECRBY wallet:ann 15
INCRBY wallet:ben 15
EXEC
MGET wallet:ann wallet:ben
```

## Exercise: prove there is no rollback

`label` holds the string `beta`. In one transaction, `SET step1 ok`, then `INCR label` (which fails),
then `SET step3 ok`. After EXEC, show that `step1` and `step3` were both written.

```redis setup
SET label beta
```

```redis exercise id=no-rollback
# TODO: MULTI ... EXEC, then MGET step1 step3
```

```text expect id=no-rollback
OK
QUEUED
QUEUED
QUEUED
1) OK
2) (error) ERR value is not an integer or out of range
3) OK
1) "ok"
2) "ok"
```

```redis solution id=no-rollback
MULTI
SET step1 ok
INCR label
SET step3 ok
EXEC
MGET step1 step3
```

## Interview check

- **Is a Redis transaction atomic?**
  > It is isolated — queued commands run serially without interleaving — and either all are executed or none are. It is not atomic in the ACID rollback sense: a run-time failure in one command does not undo the others.
- **What happens if one command in EXEC fails?**
  > A queue-time error (syntax, unknown command) aborts the whole transaction with EXECABORT. A run-time error (wrong type) appears as an error entry in the EXEC reply while the other commands still apply.
- **Why can't you do "read balance, then decrement if enough" inside MULTI?**
  > Commands inside MULTI only return QUEUED; the values arrive after EXEC, so you cannot branch. Use WATCH for optimistic check-and-set, or a Lua script that reads and writes server-side.
- **Do you need MULTI for a single INCR?**
  > No. Every single command is atomic because Redis runs commands one at a time on its main thread.
