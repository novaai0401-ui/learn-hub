---
title: Distributed locks and the Redlock debate
description: Acquire a lock with SET NX PX, release it safely with a token check, and understand what Redis locks can and cannot guarantee.
minutes: 14
objectives:
  - Acquire a lock atomically with SET key token NX PX
  - Release only your own lock with a compare-and-delete script
  - Explain lock expiry hazards, fencing tokens and the Redlock controversy
---

## Explain it like I'm 10

When many servers might do the same job, a lock makes sure only one does it at a time. Redis can act as the lock keeper, but there are limits to how safe that is.

Think of a single bathroom key at school. Whoever holds the key can go in. The key has a timer so it returns itself if someone forgets. To return it, you show your own ticket, so you never hand back a key someone else is now using.

Tiny example: SET lock:report token123 NX PX 30000 means "take the lock for 30 seconds if free". Releasing uses a short script: delete only if the value is still token123. If your job runs 40 seconds, the lock expires at 30 and someone else may enter, so you need fencing tokens or renewals.

**Words to know**
- **Distributed lock**: a lock shared by many machines.
- **SET NX PX**: set only if missing, with an expiry in milliseconds.
- **Token**: a unique value proving which client owns the lock.
- **Lock expiry**: the timer that frees a lock if its owner dies.
- **Fencing token**: an increasing number the protected resource checks, rejecting stale owners.
- **Redlock**: an algorithm using several Redis servers for a lock; its safety is debated.

## Acquire: one atomic command

```redis run
SET lock:order:9 tok-A NX PX 30000
SET lock:order:9 tok-B NX PX 30000
GET lock:order:9
PTTL lock:order:9
```

* `NX` — only set if absent, so exactly one client wins.
* `PX 30000` — the lock expires by itself if the holder dies.
* The value is a **random token unique to this holder** (UUID).

The old pattern `SETNX` followed by `EXPIRE` is broken: a crash between the two leaves a lock that
never expires.

## Release: compare, then delete — atomically

A plain `DEL` can delete **someone else's** lock: client A pauses (GC, network) past its 30 s TTL, the
lock expires, B acquires it, A wakes and runs `DEL`, and now C can also get in while B is working.

```lua
-- KEYS[1] = lock key, ARGV[1] = my token
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
else
  return 0
end
```

The GET-and-DEL must be one script; doing it as two client commands reintroduces the race.

## Lock expiry is the hard part

* If work may outlast the TTL, renew it (a "watchdog" extends the PX while the holder is alive, again
  with a token check — Redisson does this).
* A lock with a TTL can never be perfectly safe against process pauses: the holder may *believe* it
  holds the lock after it expired. The real fix is a **fencing token**: an increasing number (`INCR
  lock:order:9:fence`) issued with the lock and checked by the protected resource, which rejects writes
  carrying an older token.

## Redlock

A single Redis primary with async replication can lose a lock on failover (the replica never got the
key). **Redlock** acquires the lock on a majority of N (usually 5) independent primaries within a time
budget, and treats it as held for `TTL - elapsed - drift`.

The debate (Martin Kleppmann vs antirez):

* **Critique**: Redlock depends on bounded clock drift and pause times; a GC pause or clock jump can let
  two clients hold it, and it provides no fencing token. For correctness-critical locks, use a
  consensus system (ZooKeeper, etcd) with fencing.
* **Response**: with sane assumptions it is fine, and fencing can be added.
* **Practical takeaway**: use a single-instance Redis lock for **efficiency** (avoid duplicate work,
  where an occasional double run is harmless). For **correctness** (money, exactly-once side
  effects) use fencing tokens plus idempotent writes, or a CP coordination service.

## Exercise: acquire, contend, release

`w1` acquires `lock:job` with token `t1` for 5000 ms. `w2` tries with `t2` and fails. `w1` verifies it
still owns the lock (GET) and deletes it. `w2` retries and succeeds.

```redis exercise id=lock-basic
# TODO: SET NX PX (w1), SET NX PX (w2), GET, DEL, SET NX PX (w2)
```

```text expect id=lock-basic
OK
(nil)
"t1"
(integer) 1
OK
```

```redis solution id=lock-basic
SET lock:job t1 NX PX 5000
SET lock:job t2 NX PX 5000
GET lock:job
DEL lock:job
SET lock:job t2 NX PX 5000
```

## Exercise: why the token matters

`w1` takes `lock:inv` (token `t1`, 5000 ms) and stalls for 6 seconds. Meanwhile the lock expires and `w2`
takes it with `t2`. When `w1` wakes, it reads the lock value before deleting. Show what it sees, and
fetch a fencing token for `w2` with `INCR lock:inv:fence`.

```redis exercise id=lock-token
# TODO: SET (w1), DEBUG SLEEP 6, SET (w2), GET, INCR fence
```

```text expect id=lock-token
OK
OK
OK
"t2"
(integer) 1
```

```redis solution id=lock-token
SET lock:inv t1 NX PX 5000
DEBUG SLEEP 6
SET lock:inv t2 NX PX 5000
GET lock:inv
INCR lock:inv:fence
```

`w1` sees `t2`, not its own token, so its compare-and-delete returns 0 and leaves `w2`'s lock alone.

## Interview check

- **How do you implement a distributed lock in Redis?**
  > `SET key <random token> NX PX <ttl>` to acquire; release with a Lua script that deletes only if the value equals your token. Renew with a token-checked PEXPIRE if work may exceed the TTL.
- **Why not SETNX then EXPIRE?**
  > Two commands: a crash between them leaves a lock with no expiry, deadlocking everyone.
- **What is a fencing token and why is it needed?**
  > A monotonically increasing number issued with each lock acquisition; the protected resource rejects requests with a lower number than it has seen. It defends against a paused client that still thinks it holds an expired lock.
- **Is Redlock safe?**
  > It tolerates single-node failure but relies on timing assumptions (clock drift, bounded pauses) and offers no fencing. Fine for efficiency locks; for correctness use fencing plus idempotency, or ZooKeeper/etcd.
