---
title: "Case study: ticket booking (Ticketmaster-style)"
description: A flash-sale seat booking system end to end - seat holds with expiry, conditional writes and fencing, a virtual waiting room, seat-map caching and idempotent payment.
minutes: 20
objectives:
  - Scope a ticketing system and estimate flash-sale load against a small, fixed inventory
  - Implement seat holds with expiry using conditional writes so no seat is ever sold twice
  - Protect the core with a virtual waiting room and keep the seat map fast but eventually consistent
---

## Explain it like I'm 10

This case study designs a ticket booking site for huge concert sales. The number one rule: never sell the same seat to two people, even when a million fans arrive in the first minute.

Think of a cinema with paper seat tags. When you pick a seat, the usher hangs your name on it for 10 minutes while you pay (a hold). If your time runs out, the next person can take it. The usher only hangs a tag if the seat is free at that exact moment, so two people cannot grab it at once. Outside, a queue line with numbered wristbands lets people in at a steady pace instead of a stampede (the waiting room).

Tiny example: seat A7 is free. Lily and Omar click it at the same instant. The rule "mark HELD only if still AVAILABLE" lets Lily's update win; Omar's changes zero rows, so he is told to pick another seat.

Words to know:
- **Hold**: a temporary reservation that expires after a few minutes.
- **Conditional write**: an update that only applies if the current value matches a condition.
- **Check-then-act race**: two users both check "free" before either writes, so both think they won.
- **Fencing (hold id)**: tying a confirm to the exact hold, so an expired hold cannot confirm.
- **Idempotency key**: a unique id so a retried request does not create a second hold or booking.
- **Virtual waiting room**: a queue in front of the site that admits users at a safe rate.
- **Hot partition**: one event's data receiving almost all the writes.
- **Stale read**: data that might be a second or two out of date, fine for the seat map.

## 1. Requirements

**Functional.** Browse events, view a seat map, pick seats, hold them for a few minutes while paying, confirm the booking, receive tickets. General admission (a count) and reserved seating (named seats) both exist.

**Non-functional.**

- **Never double-sell a seat.** This is the correctness crux; everything else bends around it.
- Flash sales: 1M fans arrive in the first minute for a 50k-seat stadium.
- Seat map p99 < 500 ms; hold p99 < 300 ms; the booking flow must survive a PSP being slow.
- Fairness: first-come-first-served admission, bots throttled.
- Out of scope: resale marketplace, dynamic pricing (mention as follow-ups).

## 2. Estimates

```text
Normal day:   10M seat-map views, 200k bookings          -> ~115 view QPS, ~2 booking QPS
Flash sale:   1M users in 60 s, each refreshes the map ~5x  -> ~83k seat-map QPS
              hold attempts: 1M users x ~3 tries / 300 s    -> ~10k hold QPS, ALL on one event
Inventory:    50k seats x ~200 B                            -> 10 MB: fits in memory everywhere
```

The numbers say: reads are cacheable and huge; writes are modest but **concentrated on one event's rows** (a hot partition by construction). The data is tiny, so sharding for size is irrelevant; the problem is contention and admission.

## 3. API

```text
GET  /v1/events/{eventId}/seatmap                    -> {sections:[{id, seats:[{id, status}]}], version}
POST /v1/events/{eventId}/holds  {seatIds[]}  Idempotency-Key  -> 201 {holdId, expiresAt} | 409 {unavailable[]}
POST /v1/holds/{holdId}/confirm  {paymentToken}  Idempotency-Key -> 200 {bookingId} | 410 hold expired
DELETE /v1/holds/{holdId}                            -> 204 (user released)
GET  /v1/queue/{eventId}/position   (waiting room)   -> {position, etaSeconds, admitToken?}
```

Hold and confirm carry **idempotency keys**: the phone that retries a timed-out `POST /holds` must get the same hold back, not a second hold on other seats.

## 4. Data model

```sql
-- Strongly consistent store, partitioned by event_id (Postgres/Spanner/DynamoDB with conditional writes)
CREATE TABLE seats (
  event_id    text,
  seat_id     text,
  status      text NOT NULL,          -- AVAILABLE | HELD | SOLD
  hold_id     text,
  hold_until  timestamptz,
  version     bigint NOT NULL,        -- incremented on every change: a fencing token for the seat
  PRIMARY KEY (event_id, seat_id)
);
CREATE TABLE holds    (hold_id PK, event_id, user_id, seat_ids[], expires_at, status);
CREATE TABLE bookings (booking_id PK, hold_id UNIQUE, user_id, payment_id UNIQUE, created_at);
```

`hold_id UNIQUE` on bookings means a confirm retried ten times creates one booking. Seat rows, not a JSON blob per event, so each seat is an independently lockable unit.

## 5. High-level design

```text
                    +-------------------- CDN (seat map, 1-2 s TTL) <------- seat-map builder (from change stream)
client -> edge ----> waiting room (queue tokens, rate of admission) 
                    |  admitted (signed admit token, short TTL)
                    v
               booking API (stateless) --conditional write--> seats/holds DB (partition = event)
                    |                                            |
                    +--> payment service (idempotent, PSP) ----> confirm: HELD -> SOLD (same hold_id, version)
               hold expiry: lazy (hold_until < now counts as free) + sweeper releasing expired holds
               events: outbox -> stream -> tickets, email, analytics, seat-map builder
```

## 6. Deep dive: seat holds with expiry

The naive "read status, if AVAILABLE then write HELD" from the application is a **check-then-act race**: two users read AVAILABLE, both write HELD, both pay. The fix is to make the check and the act **one atomic conditional write** in the database:

```sql
-- Hold: succeeds only if nobody holds it, or the previous hold has expired
UPDATE seats
   SET status = 'HELD', hold_id = :hold, hold_until = now() + interval '8 minutes', version = version + 1
 WHERE event_id = :e AND seat_id = :s
   AND (status = 'AVAILABLE' OR (status = 'HELD' AND hold_until < now()));
-- 1 row updated = you hold it; 0 rows = someone else does.

-- Confirm: only the current holder, only before expiry
UPDATE seats SET status = 'SOLD', version = version + 1
 WHERE event_id = :e AND seat_id = :s AND hold_id = :hold AND status = 'HELD' AND hold_until >= now();
```

Multi-seat holds ("4 seats together") run all the updates in **one transaction** in the same partition and abort if any returns 0 rows: all or nothing. Equivalent mechanisms elsewhere: DynamoDB `ConditionExpression`, Redis `SET seat:{id} holdId NX PX 480000` (fast, but Redis is not the source of truth for a sale, so the final SOLD write still goes to the database).

**Expiry** is lazy: an expired hold is simply treated as free by the next conditional write, so correctness never depends on a sweeper running on time. A sweeper still flips expired rows back to AVAILABLE so the seat map shows them.

**Why `hold_id` matters at confirm time:** user A's hold expires during a slow payment, user B takes the seat, then A's payment callback arrives. Without the `hold_id = :hold` check, A's confirm would overwrite B. With it, A's confirm updates 0 rows, and A's payment is refunded (or voided before capture). This is the fencing-token idea from module 06 applied to one row.

```js run
// Check-then-act in the app vs one conditional write, with an explicit interleaving of two requests.
function makeSeat() { return { status: "AVAILABLE", holder: null }; }

// Naive: read, (other request runs here), write.
const naive = makeSeat();
const readA = naive.status, readB = naive.status;          // both read AVAILABLE
if (readA === "AVAILABLE") naive.holder = "alice";
if (readB === "AVAILABLE") naive.holder = "bob";            // overwrites; both were told "you hold it"
console.log("naive: alice told ok, bob told ok, holder =", naive.holder, "-> DOUBLE SOLD");

// Conditional write: the DB evaluates the predicate and the update atomically.
const seat = makeSeat();
function casHold(s, user) {
  if (s.status !== "AVAILABLE") return false;   // predicate
  s.status = "HELD"; s.holder = user;          // update, same atomic step
  return true;
}
console.log("conditional: alice", casHold(seat, "alice"), "| bob", casHold(seat, "bob"), "| holder =", seat.holder);
```

> Simplified: JavaScript runs one statement at a time, so the interleaving is written out by hand. In a real database the conditional `UPDATE ... WHERE` is atomic per row under any isolation level, which is exactly why it is the right primitive.

## 7. Deep dive: the virtual waiting room

Even with perfect row-level correctness, 1M users hitting the booking API at once melts it and the hot partition. A **waiting room** at the edge (Queue-it, Cloudflare Waiting Room, or home-grown) issues each arrival a queue position, then admits users at a fixed rate (say 2,000/s) with a short-lived **signed admit token** that the booking API requires.

- Admission rate is set from measured capacity of the hold path, with headroom.
- Position is assigned at arrival (randomised within the first minute before sale start, so refreshing early does not help).
- Bots: proof of work or CAPTCHA at the edge, per-account limits, purchase limits per event.
- The queue page polls its position cheaply from the edge (cached per bucket of positions), not from the core.

## 8. Deep dive: seat map reads

The seat map is read 100x more than it is written and may be **slightly stale**: a seat shown as available might be gone when you click, and the hold returns `409` with the unavailable ids so the UI can update. So:

- Build the map from the seat change stream into a precomputed document per event (sections → status bitmaps), versioned.
- Serve it from the CDN with a 1-2 s TTL and `stale-while-revalidate`; clients can also subscribe via SSE for deltas.
- Never read the seat map from the primary in the hot path.

## 9. Bottlenecks and trade-offs

| Decision | Gain | Cost |
|---|---|---|
| Conditional writes on seat rows | no double-sell, simple | hot partition per event; contention on popular sections |
| Hold expiry (8 min) | users can pay calmly | seats look sold, then reappear; scalpers hoard holds (limit seats per account) |
| Waiting room | protects the core, fairness | added latency, an extra system to run |
| Seat map 1-2 s stale | huge read scale | some 409s on hold; UI must handle gracefully |
| General admission as a counter | one row, `UPDATE ... SET left = left - n WHERE left >= n` | single hot row: shard the counter into N buckets and sum |

Failure modes to mention: PSP slow → hold expires mid-payment (extend once, or authorise before hold expiry and void on loss); DB primary failover during the sale (synchronous replica so no confirmed SOLD is lost: RPO 0 for this table); retries creating duplicate holds (idempotency keys).

## Exercise: seat hold with expiry and fencing

Implement `hold(user, now)` and `confirm(user, holdId, now)` for one seat. A hold lasts 600 s. `hold` succeeds if the seat is AVAILABLE, or HELD with `holdUntil <= now` (expired); it returns a new `holdId` (`h1`, `h2`, ...) or `"taken"` / `"sold"`. `confirm` succeeds only if the seat is HELD by that `holdId` and `now < holdUntil`; it returns `"booked"` or `"rejected"`.

```js exercise id=sd-seat-hold
const seat = { status: "AVAILABLE", holdId: null, holder: null, holdUntil: 0 };
let nextHold = 1;
const TTL = 600;
function hold(user, now) {
  // TODO
  return "taken";
}
function confirm(user, holdId, now) {
  // TODO
  return "rejected";
}
const h1 = hold("u1", 0);
console.log("t=0   u1 hold   ->", h1);
console.log("t=10  u2 hold   ->", hold("u2", 10));
const h2 = hold("u2", 700);
console.log("t=700 u2 hold   ->", h2);
console.log("t=710 u1 confirm->", confirm("u1", h1, 710));
console.log("t=720 u2 confirm->", confirm("u2", h2, 720));
console.log("t=730 u3 hold   ->", hold("u3", 730));
```

```text expect id=sd-seat-hold
t=0   u1 hold   -> h1
t=10  u2 hold   -> taken
t=700 u2 hold   -> h2
t=710 u1 confirm-> rejected
t=720 u2 confirm-> booked
t=730 u3 hold   -> sold
```

```js solution id=sd-seat-hold
const seat = { status: "AVAILABLE", holdId: null, holder: null, holdUntil: 0 };
let nextHold = 1;
const TTL = 600;
function hold(user, now) {
  if (seat.status === "SOLD") return "sold";
  const free = seat.status === "AVAILABLE" || (seat.status === "HELD" && seat.holdUntil <= now);
  if (!free) return "taken";
  Object.assign(seat, { status: "HELD", holdId: "h" + nextHold++, holder: user, holdUntil: now + TTL });
  return seat.holdId;
}
function confirm(user, holdId, now) {
  if (seat.status !== "HELD" || seat.holdId !== holdId || now >= seat.holdUntil) return "rejected";
  seat.status = "SOLD";
  return "booked";
}
const h1 = hold("u1", 0);
console.log("t=0   u1 hold   ->", h1);
console.log("t=10  u2 hold   ->", hold("u2", 10));
const h2 = hold("u2", 700);
console.log("t=700 u2 hold   ->", h2);
console.log("t=710 u1 confirm->", confirm("u1", h1, 710));
console.log("t=720 u2 confirm->", confirm("u2", h2, 720));
console.log("t=730 u3 hold   ->", hold("u3", 730));
```

## Exercise: waiting-room ETA and admission

The waiting room admits `rate` users per second, in queue order, starting at t=0 (positions 1..rate are admitted in second 1). Print the second in which each position is admitted (`Math.ceil(position / rate)`), then the total time to drain the whole queue in minutes (1 decimal), for 1,000,000 users at 2,000/s.

```js exercise id=sd-waiting-room
const rate = 2000, total = 1_000_000;
const positions = [1, 2000, 2001, 150_000, 1_000_000];
// TODO
for (const p of positions) console.log("position", p, "-> admitted in second", 0);
console.log("drain minutes", "0.0");
```

```text expect id=sd-waiting-room
position 1 -> admitted in second 1
position 2000 -> admitted in second 1
position 2001 -> admitted in second 2
position 150000 -> admitted in second 75
position 1000000 -> admitted in second 500
drain minutes 8.3
```

```js solution id=sd-waiting-room
const rate = 2000, total = 1_000_000;
const positions = [1, 2000, 2001, 150_000, 1_000_000];
for (const p of positions) console.log("position", p, "-> admitted in second", Math.ceil(p / rate));
console.log("drain minutes", (Math.ceil(total / rate) / 60).toFixed(1));
```

> Reading the result: with 50k seats and a 4-seat limit, the sale is likely over before the last fans are admitted. Tell users their realistic chance early (show "tickets likely sold out at your position") rather than letting them wait eight minutes.

## Interview check

**Q: How do you guarantee a seat is never sold twice?**
> Make the availability check and the state change one atomic conditional write on the seat row (`UPDATE ... WHERE status = 'AVAILABLE' OR hold expired`), confirm only with the matching `hold_id` before expiry, and put a unique constraint on the booking per hold. Application-level read-then-write is a race.

**Q: How do holds expire, and what if the sweeper is down?**
> Expiry is lazy: the hold predicate treats `hold_until < now()` as free, so the next buyer can take the seat whatever the sweeper does. The sweeper only tidies rows back to AVAILABLE for the seat map. Correctness never depends on a background job running on time.

**Q: The payment succeeded but the hold had expired and someone else bought the seat. What now?**
> The confirm updates zero rows because the `hold_id` no longer matches, so no overwrite happens. Void the authorisation (or refund the capture) and tell the user. To make it rare, authorise payment before confirming and allow one hold extension while a payment is in flight.

**Q: Why a waiting room instead of just autoscaling?**
> The bottleneck is contention on one event's rows and the fixed inventory, not stateless compute. Admitting at a measured rate keeps the hold path inside capacity, gives fairness, and lets bot defences run at the edge. Autoscaling the API would only move the pile-up to the database.

**Q: How do you handle general admission (no named seats) at high concurrency?**
> A counter with a conditional decrement (`SET left = left - n WHERE left >= n`). A single row becomes hot, so split it into N bucket rows and decrement a random bucket, falling back to others when one is empty; the sum is the remaining count.
