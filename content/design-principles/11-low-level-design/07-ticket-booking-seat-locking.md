---
title: Movie ticket booking (BookMyShow) with seat locking
description: The LLD prompt where concurrency is the whole point - shows, seat maps, temporary holds with expiry, atomic multi-seat claims, idempotent payment confirmation and pricing strategies.
minutes: 22
objectives:
  - Model cities, cinemas, screens, shows, seats and bookings with clear ownership
  - Implement seat holds with a TTL and an all-or-nothing claim over several seats
  - Explain the database-level options (unique constraint, conditional update, SKIP LOCKED) and payment idempotency
---

## Explain it like I'm 10

A movie ticket system must stop two people buying the same seat. The usual trick is to hold seats for a few minutes while someone pays, then confirm or release them.

**Picture it:** at a school play, you put your coat on two seats while you go to buy a programme. Others can see they are taken. If you do not come back in ten minutes, an usher removes the coat and the seats are free again.

**Tiny example:** Ana picks seats A1 and A2. Both are free, so both are held for her until 7:10. Ben tries A2 and A3 at the same moment; A2 is held, so his whole request fails, and A3 is not held either (all or nothing). If Ana's payment message arrives twice, the booking is confirmed only once.

**Words to know:**
- **Show**: one screening at one time in one hall.
- **Seat map**: the layout and status of seats.
- **Hold / lock**: a temporary reservation with an expiry time.
- **Expiry**: when a hold automatically ends.
- **All-or-nothing claim**: hold every requested seat, or none.
- **Idempotent confirmation**: repeated payment callbacks have one effect.
- **Pricing strategy**: swappable rules for seat prices.

## 1. Requirements

Functional: browse movies by city; list shows for a movie; view a show's **seat map** with
availability; select several seats and **hold** them for a few minutes while the user pays; confirm
on successful payment; release on timeout, cancellation or payment failure; prices vary by seat
category and show (weekend, premium).

Non-functional, and the reason this question is asked: **no double booking** under thousands of
concurrent users for a popular show; holds must expire even if the client disappears; payment
callbacks may arrive late or twice.

Ask about: partial holds (all-or-nothing is the norm), how long a hold lasts (5 to 10 minutes),
maximum seats per booking, refunds and cancellation windows (extension), waitlists (out).

## 2. Entities

```text
City 1──* Cinema 1──* Screen 1──* SeatLayout(seatId, row, category)
Movie                Show(id, movieId, screenId, startsAt)   1──* ShowSeat(showId, seatId, status, holdId?, holdExpiresAt?)
Hold(id, showId, userId, seatIds, expiresAt)                    status: available | held | booked
Booking(id, showId, userId, seatIds, amountCents, status: confirmed | cancelled, paymentRef)
«PricingStrategy» price(seat, show) -> cents      «PaymentGateway»      «Clock»
```

Two modelling points interviewers look for:

- **Seat vs ShowSeat**: the physical seat belongs to the screen layout. Availability belongs to the
  *show*, so the state lives on `ShowSeat` (one row per show and seat), never on `Seat`.
- **Hold vs Booking**: a hold is a short-lived lease; a booking is the durable result of payment.
  Keeping them separate makes expiry and payment failure simple.

## 3. Interfaces

```text
catalogue.showsFor(movieId, city, date) -> Show[]
seats.map(showId) -> { seatId, category, status }[]          (expired holds shown as available)
booking.hold(showId, userId, seatIds) -> Hold | "UNAVAILABLE"   all-or-nothing
booking.confirm(holdId, paymentRef) -> Booking | "EXPIRED"      idempotent per holdId
booking.release(holdId)
```

## 4. Patterns, and why

- **State** per `ShowSeat`: `available -> held -> booked`, `held -> available` on expiry or release.
  Illegal transitions (booking a seat you do not hold) are rejected in one place.
- **Lease with expiry** rather than a lock: the user's think time is minutes, so nothing may hold a
  database lock that long. The hold stores `expiresAt`, and every read treats an expired hold as
  free (lazy expiry). A background sweeper is only for cleanup and analytics.
- **Atomic multi-seat claim**: check all seats and claim all seats as one atomic step. In a database
  this is one transaction; in Redis a Lua script or `SET key holdId NX PX ttl` per seat with
  rollback of the ones already taken.
- **Strategy** for pricing (category base price, weekend surcharge, dynamic pricing later).
- **Idempotency** on confirm: the payment provider can call back twice; a second confirm for the same
  hold returns the same booking.
- **Observer** for "booking confirmed" (email, tickets, analytics) and "hold expired" events.

```typescript run
type SeatStatus = "available" | "held" | "booked";
type ShowSeat = { seatId: string; category: "regular" | "premium"; status: SeatStatus; holdId?: string; expiresAt?: number };
interface Clock { now(): number }
interface PricingStrategy { price(category: ShowSeat["category"]): number }
const weekday: PricingStrategy = { price: (c) => (c === "premium" ? 450 : 250) };

class ShowSeats {
  private seats = new Map<string, ShowSeat>();
  private holds = new Map<string, { userId: string; seatIds: string[]; expiresAt: number }>();
  private bookings = new Map<string, string>();       // holdId -> bookingId (idempotent confirm)
  private seq = 0;
  constructor(layout: [string, ShowSeat["category"]][], private clock: Clock, private holdMs: number, private pricing: PricingStrategy) {
    for (const [seatId, category] of layout) this.seats.set(seatId, { seatId, category, status: "available" });
  }
  private effective(s: ShowSeat): SeatStatus {          // lazy expiry: an expired hold reads as available
    return s.status === "held" && s.expiresAt! <= this.clock.now() ? "available" : s.status;
  }
  // All-or-nothing: verify every seat first, then claim every seat. No await in between, so in this
  // single-threaded store it is atomic; in a database it is one transaction or one conditional UPDATE.
  hold(userId: string, seatIds: string[]): string {
    const wanted = seatIds.map((id) => this.seats.get(id));
    if (wanted.some((s) => !s || this.effective(s) !== "available")) return `${userId}: UNAVAILABLE`;
    const holdId = `H${++this.seq}`, expiresAt = this.clock.now() + this.holdMs;
    for (const s of wanted as ShowSeat[]) Object.assign(s, { status: "held", holdId, expiresAt });
    this.holds.set(holdId, { userId, seatIds, expiresAt });
    return holdId;
  }
  confirm(holdId: string, paymentRef: string): string {
    const existing = this.bookings.get(holdId);
    if (existing) return `${existing} (duplicate callback)`;
    const h = this.holds.get(holdId);
    const seats = h ? h.seatIds.map((id) => this.seats.get(id)!) : [];
    if (!h || h.expiresAt <= this.clock.now() || seats.some((s) => s.holdId !== holdId)) return `${holdId}: EXPIRED, refund ${paymentRef}`;
    for (const s of seats) Object.assign(s, { status: "booked", expiresAt: undefined });
    const amount = seats.reduce((sum, s) => sum + this.pricing.price(s.category), 0);
    const bookingId = `B${this.bookings.size + 1}:${h.userId}:${h.seatIds.join("+")}:${amount}`;
    this.bookings.set(holdId, bookingId);
    return bookingId;
  }
  map() { return [...this.seats.values()].map((s) => `${s.seatId}:${this.effective(s)[0]}`).join(" "); }
}

let t = 0;
const show = new ShowSeats([["A1", "regular"], ["A2", "regular"], ["A3", "premium"]], { now: () => t }, 5 * 60_000, weekday);
const h1 = show.hold("ada", ["A1", "A2"]);
console.log(h1, show.hold("bo", ["A2", "A3"]), show.map());     // bo is refused: A2 is held, and A3 is NOT partially taken
console.log(show.confirm(h1, "pay_1"), "|", show.confirm(h1, "pay_1"));
const h2 = show.hold("bo", ["A3"]);
t = 6 * 60_000;                                                   // bo's hold expires before payment completes
console.log(show.map(), "|", show.hold("cy", ["A3"]), "|", show.confirm(h2, "pay_2"));
```

## The database version (what you say in the interview)

The in-memory version is atomic because nothing yields between check and claim. With many app
servers the database must enforce it:

```sql
-- One row per (show, seat). Claim several seats atomically: the update succeeds only if
-- every requested seat is free or its hold has expired.
UPDATE show_seats
   SET status = 'held', hold_id = $hold, hold_expires_at = now() + interval '5 minutes'
 WHERE show_id = $show
   AND seat_id = ANY($seats)
   AND (status = 'available' OR (status = 'held' AND hold_expires_at < now()));
-- If rowCount <> cardinality($seats): ROLLBACK (someone else got one of them) and return UNAVAILABLE.

-- Confirm only if we still own the hold (a late payment for an expired, re-held seat must fail):
UPDATE show_seats SET status = 'booked'
 WHERE show_id = $show AND hold_id = $hold AND hold_expires_at > now();

-- Last line of defence against bugs: at most one confirmed booking per seat per show.
CREATE UNIQUE INDEX one_booking_per_seat ON booking_seats (show_id, seat_id) WHERE status = 'confirmed';
```

Alternatives and trade-offs:

| Approach | Notes |
|---|---|
| Conditional `UPDATE` (above) | no long locks; short row locks only for the statement; losers get a clear answer |
| `SELECT ... FOR UPDATE` then update | pessimistic; lock rows in a consistent order (by seat id) to avoid deadlocks between overlapping requests |
| Optimistic version column | fine at low contention; hot shows cause many retries |
| Redis `SET seat:{show}:{seat} hold NX PX 300000` per seat | fast for flash sales; multi-seat needs a Lua script (all keys in one hash slot) or undo on partial failure; the DB still records bookings |
| Virtual queue / waiting room | for huge launches: admit users in batches so the seat store sees bounded concurrency |

**Payment flow**: create the hold, then a payment intent with the hold id as the **idempotency key**.
The provider's webhook calls `confirm`. If the hold has expired, refund automatically. Keep the hold
slightly longer than the payment page timeout so the common case does not race.

## 5. Extensions

| Change | Where it lands |
|---|---|
| Dynamic or weekend pricing | a new `PricingStrategy`; price locked at hold time and stored on the hold |
| Seat-gap rule (no single empty seat between bookings) | a validation step in `hold` (a chain of booking rules) |
| Cancellation with refund window | `Booking.cancel()` state transition, a refund policy strategy, seats back to `available` |
| Group booking across sections | still one all-or-nothing claim; larger seat sets per request |
| Real-time seat map | publish `SeatHeld` / `SeatReleased` / `SeatBooked` events to a WebSocket fan-out; clients still get the final answer from `hold` |

## Exercise: all-or-nothing hold with expiry

Implement `hold(user, seats, now)` and `seatState(seat, now)` for a show where holds last 300 time
units. A hold succeeds only if **every** requested seat is free (never held, or its hold expired, and
not booked); otherwise nothing is claimed. Implement `book(holdId, now)`, which succeeds only if the
hold has not expired and still owns its seats.

```typescript exercise id=seat-hold
type Seat = { holdId?: string; expiresAt?: number; booked?: boolean };
const seats: Record<string, Seat> = { A1: {}, A2: {}, A3: {} };
const holds: Record<string, string[]> = {};
let seq = 0;
function seatState(id: string, now: number): "free" | "held" | "booked" {
  return "free"; // TODO
}
function hold(user: string, ids: string[], now: number): string {
  return "TODO"; // return the hold id, or `${user}: unavailable`
}
function book(holdId: string, now: number): string {
  return "TODO"; // `${holdId} booked` or `${holdId} expired`
}
const show = (now: number) => Object.keys(seats).map((s) => `${s}=${seatState(s, now)}`).join(" ");
const a = hold("ada", ["A1", "A2"], 0);
console.log(a, hold("bo", ["A2", "A3"], 10), show(10));
console.log(book(a, 200), show(200));
const b = hold("bo", ["A3"], 250);
console.log(b, show(600), hold("cy", ["A3"], 600));
console.log(book(b, 601), show(601));
```

```text expect id=seat-hold
H1 bo: unavailable A1=held A2=held A3=free
H1 booked A1=booked A2=booked A3=free
H2 A1=booked A2=booked A3=free H3
H2 expired A1=booked A2=booked A3=held
```

```typescript solution id=seat-hold
type Seat = { holdId?: string; expiresAt?: number; booked?: boolean };
const seats: Record<string, Seat> = { A1: {}, A2: {}, A3: {} };
const holds: Record<string, string[]> = {};
let seq = 0;
const HOLD_FOR = 300;
function seatState(id: string, now: number): "free" | "held" | "booked" {
  const s = seats[id];
  if (s.booked) return "booked";
  return s.holdId && s.expiresAt! > now ? "held" : "free";
}
function hold(user: string, ids: string[], now: number): string {
  if (ids.some((id) => seatState(id, now) !== "free")) return `${user}: unavailable`;
  const holdId = `H${++seq}`;
  for (const id of ids) seats[id] = { holdId, expiresAt: now + HOLD_FOR };
  holds[holdId] = ids;
  return holdId;
}
function book(holdId: string, now: number): string {
  const ids = holds[holdId] ?? [];
  const valid = ids.length > 0 && ids.every((id) => seats[id].holdId === holdId && seats[id].expiresAt! > now && !seats[id].booked);
  if (!valid) return `${holdId} expired`;
  for (const id of ids) seats[id].booked = true;
  return `${holdId} booked`;
}
const show = (now: number) => Object.keys(seats).map((s) => `${s}=${seatState(s, now)}`).join(" ");
const a = hold("ada", ["A1", "A2"], 0);
console.log(a, hold("bo", ["A2", "A3"], 10), show(10));
console.log(book(a, 200), show(200));
const b = hold("bo", ["A3"], 250);
console.log(b, show(600), hold("cy", ["A3"], 600));
console.log(book(b, 601), show(601));
```

## Exercise: concurrent holds against a shared store

Two users race for overlapping seats on a store where every call is an `await`. Implement
`holdAll(user, ids)` so it is correct: use the store's atomic `claimMany(ids, user)` (which checks
and claims in one step) instead of reading statuses first and writing later. Print who got what.

```typescript exercise id=concurrent-holds
const tick = () => Promise.resolve();
class SeatStore {
  private owner = new Map<string, string | null>([["A1", null], ["A2", null], ["A3", null]]);
  async statuses(ids: string[]) { await tick(); return ids.map((id) => this.owner.get(id)); }
  async set(ids: string[], user: string) { await tick(); for (const id of ids) this.owner.set(id, user); }
  async claimMany(ids: string[], user: string) {
    await tick();
    if (ids.some((id) => this.owner.get(id) !== null)) return false;   // check and claim with no await between
    for (const id of ids) this.owner.set(id, user);
    return true;
  }
  dump() { return [...this.owner].map(([s, u]) => `${s}=${u}`).join(" "); }
}
async function holdAll(store: SeatStore, user: string, ids: string[]): Promise<string> {
  const st = await store.statuses(ids);            // TODO: replace this check-then-act with claimMany
  if (st.some((s) => s !== null)) return `${user}: unavailable`;
  await store.set(ids, user);
  return `${user}: held ${ids.join("+")}`;
}
const store = new SeatStore();
console.log((await Promise.all([holdAll(store, "ada", ["A1", "A2"]), holdAll(store, "bo", ["A2", "A3"])])).join(" | "));
console.log(store.dump());
```

```text expect id=concurrent-holds
ada: held A1+A2 | bo: unavailable
A1=ada A2=ada A3=null
```

```typescript solution id=concurrent-holds
const tick = () => Promise.resolve();
class SeatStore {
  private owner = new Map<string, string | null>([["A1", null], ["A2", null], ["A3", null]]);
  async statuses(ids: string[]) { await tick(); return ids.map((id) => this.owner.get(id)); }
  async set(ids: string[], user: string) { await tick(); for (const id of ids) this.owner.set(id, user); }
  async claimMany(ids: string[], user: string) {
    await tick();
    if (ids.some((id) => this.owner.get(id) !== null)) return false;
    for (const id of ids) this.owner.set(id, user);
    return true;
  }
  dump() { return [...this.owner].map(([s, u]) => `${s}=${u}`).join(" "); }
}
async function holdAll(store: SeatStore, user: string, ids: string[]): Promise<string> {
  return (await store.claimMany(ids, user)) ? `${user}: held ${ids.join("+")}` : `${user}: unavailable`;
}
const store = new SeatStore();
console.log((await Promise.all([holdAll(store, "ada", ["A1", "A2"]), holdAll(store, "bo", ["A2", "A3"])])).join(" | "));
console.log(store.dump());
```

## Interview check

**Q: How do you prevent double booking of a seat?**
> Keep availability per show seat and make the claim atomic in the shared store: a conditional
> `UPDATE ... WHERE status = 'available' OR hold expired` across all requested seats in one
> transaction, checking the affected row count, or a Redis `SET NX` / Lua script. Back it with a
> unique index on confirmed (show, seat) so a bug can never produce two bookings.

**Q: Why a hold with a TTL instead of a lock while the user pays?**
> Payment takes minutes, and a database lock held that long would block everyone and survive
> crashes badly. A hold is a lease: it records an expiry, reads treat expired holds as free, and no
> cleanup job is needed for correctness. Confirmation succeeds only if the hold is still valid and
> still owns the seats.

**Q: What if the payment succeeds after the hold expired?**
> Confirm fails (the seats may already be held by someone else), and the system refunds
> automatically using the payment reference. To make this rare, extend the hold slightly beyond the
> payment page timeout. Confirm must also be idempotent, since webhooks are retried.

**Q: How do you hold several seats without partial success or deadlock?**
> All-or-nothing in one atomic step: one statement or transaction over all seats, rolling back if any
> is taken. If you use explicit row locks, always lock in a consistent order (by seat id) so two
> overlapping requests cannot deadlock.

**Q: How would you handle a flash sale with a million users?**
> Put a virtual waiting room in front so only a bounded number of users reach seat selection, serve
> the seat map from a cache with real-time updates, do the claims in Redis with atomic scripts
> partitioned by show, persist confirmed bookings in the database, and rate limit per user.
