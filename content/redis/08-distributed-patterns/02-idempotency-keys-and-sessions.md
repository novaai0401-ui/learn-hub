---
title: Idempotency keys and session stores
description: Make retried requests safe with SET NX idempotency records, and store web sessions in hashes with sliding expiry.
minutes: 12
objectives:
  - Implement an idempotency key with SET NX EX and a processing/done state
  - Store sessions as hashes with a sliding TTL
  - "Discuss session store trade-offs: stickiness, revocation, size and persistence"
---

## Explain it like I'm 10

Two everyday jobs for Redis: making sure a repeated request is only acted on once, and remembering who is logged in.

- **Idempotency keys**: imagine pressing a lift button five times. The lift still comes once. If a payment request is sent twice because the network hiccuped, the server should charge once. The client sends a unique key, and the server records it with SET NX the first time.
- **Sessions**: like a cloakroom ticket. You get a ticket number when you log in, and the server keeps your details under that number. Each visit pushes the expiry later, so active users stay logged in.

Tiny example: request key pay-42 arrives twice. The first SET NX succeeds and charges 10 coins. The second finds the key and returns the saved result. A session hash session:abc holds user 7 with a 30-minute TTL that resets on each request.

**Words to know**
- **Idempotent**: doing it twice has the same effect as once.
- **Idempotency key**: a unique id for a request so retries are recognised.
- **Retry**: sending the same request again after a failure.
- **Session**: data about a logged-in user between requests.
- **Session store**: where session data is kept.
- **Sliding expiry**: the timeout resets each time the session is used.

## Idempotency keys

Clients retry on timeouts, so the server may receive the same "charge card" request twice. The client
sends an `Idempotency-Key` header; the server claims it atomically:

```text
r = SET idem:{key} processing NX EX 86400
if r == nil:
   v = GET idem:{key}
   if v == "processing": return 409 (in flight) or wait
   else: return cached response v
do the work
SET idem:{key} <response> XX EX 86400
```

```redis run
SET idem:pay:abc processing NX EX 86400
SET idem:pay:abc processing NX EX 86400
SET idem:pay:abc "done:txn-77" XX EX 86400
GET idem:pay:abc
```

Pitfalls: if the worker crashes mid-flight the key stays `processing` until it expires — use a shorter
TTL for the processing state and the long TTL for the final response. Scope keys by user/tenant so
clients cannot collide. For money, also make the downstream write idempotent (unique constraint) —
Redis is the fast path, the database is the guarantee.

## Sessions

A session is a small object read on every request: a perfect hash with a TTL.

```redis run
HSET sess:s1 user u1 role admin csrf x9
EXPIRE sess:s1 1800
DEBUG SLEEP 1000
TTL sess:s1
EXPIRE sess:s1 1800
TTL sess:s1
HGET sess:s1 role
```

Re-running `EXPIRE` on each request gives a **sliding** timeout (30 minutes of inactivity). An absolute
cap (e.g. 12 hours) can be stored as a field and checked by the app.

Why Redis for sessions:

* Any app instance can serve any user — no sticky load balancing.
* **Revocation** is instant: `DEL sess:s1` (log out everywhere: keep a set `user:u1:sessions` of
  session IDs).
* Sub-millisecond reads.

Trade-offs vs stateless JWTs: JWTs need no lookup but cannot be revoked before expiry without a
deny-list — which is usually... a Redis set with TTLs. Keep sessions small and enable persistence or
replication if losing them (mass logout) is unacceptable.

## Exercise: idempotent charge

Handle request key `k1`: claim it (succeeds), a retry claims it again (fails), store the final response
`"ok:tx1"` only if the key exists, and read it back as the retry would.

```redis exercise id=idem-key
# TODO: SET NX EX 600 twice, SET XX EX 86400, GET
```

```text expect id=idem-key
OK
(nil)
OK
"ok:tx1"
```

```redis solution id=idem-key
SET idem:k1 processing NX EX 600
SET idem:k1 processing NX EX 600
SET idem:k1 ok:tx1 XX EX 86400
GET idem:k1
```

## Exercise: sliding session

Create `sess:42` with fields `user` = `ann` and `theme` = `dark`, expiring in 600 seconds. After 500
seconds the user makes a request, which slides the expiry back to 600. After another 500 seconds,
show the session still exists and read the user.

```redis exercise id=sliding-session
# TODO: HSET, EXPIRE, DEBUG SLEEP 500, EXPIRE, DEBUG SLEEP 500, TTL, HGET
```

```text expect id=sliding-session
(integer) 2
(integer) 1
OK
(integer) 1
OK
(integer) 100
"ann"
```

```redis solution id=sliding-session
HSET sess:42 user ann theme dark
EXPIRE sess:42 600
DEBUG SLEEP 500
EXPIRE sess:42 600
DEBUG SLEEP 500
TTL sess:42
HGET sess:42 user
```

## Interview check

- **How do you make a payment API idempotent with Redis?**
  > Client sends an idempotency key; server does `SET idem:<key> processing NX EX`. The winner processes and stores the response; duplicates either wait or receive the stored response. Back it with a DB unique constraint for the final guarantee.
- **What if the server crashes after claiming the key?**
  > The key stays "processing"; give that state a short TTL so the request can be retried, and make the downstream operation idempotent so a retry cannot double-charge.
- **Why store sessions in Redis instead of in-process memory?**
  > Horizontal scaling without sticky sessions, instant revocation, and survival across app restarts and deploys.
- **Sessions or JWTs?**
  > Sessions give instant revocation and small cookies at the cost of a lookup; JWTs avoid the lookup but need short lifetimes plus a deny-list to revoke.
