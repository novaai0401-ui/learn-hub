---
title: "Design questions: a payments API and a booking API"
description: Two full "design the API for X" answers with a repeatable structure, resources and state machines, endpoints, money, idempotency, concurrency, webhooks, errors and limits, plus a runnable hold-and-confirm booking core.
minutes: 30
objectives:
  - Use a repeatable structure for API design interviews
  - Design a payments API with state machines, idempotency and webhooks
  - Prevent double booking with holds, expiry and atomic overlap checks
---

## Explain it like I'm 10

"Design the API for X" is a common senior interview question. This lesson gives a repeatable structure for answering and works through two full examples: a payments API and a booking API.

Think of planning a school play. You decide the characters (resources), what happens to them in each scene (states), the script lines (endpoints), what happens if an actor is missing (errors), and who may go backstage (security). The same checklist works for any play.

Tiny example: booking a hotel room. First, a hold: POST /holds reserves room r1 for two nights for 10 minutes. Then POST /bookings with that hold and a payment method turns it into a booking, or gets 410 if the hold has expired. If two people try to hold overlapping nights, only one wins; the other gets 409. Money is stored in minor units, like 2500 for £25.00, and every create uses an idempotency key.

Words to know:
- **Resource**: a thing the API manages, like a payment or a booking.
- **State machine**: the allowed states of a resource and how it moves between them.
- **Endpoint**: one method and path, like POST /holds.
- **Hold**: a temporary reservation that expires.
- **Idempotency**: safe repeats of the same request.
- **Concurrency**: handling many users acting at once.
- **Webhook**: a callback to tell clients about events.

## The structure (say it out loud)

1. **Clarify**: consumers (first-party apps, merchants, partners), scale, latency, consistency, compliance.
2. **Resources and state machines**: nouns, relationships, lifecycle.
3. **Endpoints**: methods, URIs, status codes, a couple of request/response examples.
4. **Cross-cutting**: auth and scopes, pagination, filtering, errors (Problem Details), idempotency,
   concurrency, rate limits, versioning, webhooks.
5. **Walk one flow end to end**, including a failure.
6. **Operate it**: observability, abuse, evolution.

## Design 1: payments (Stripe-like)

**Resources**: `customers`, `payment_methods` (tokenised; raw card data never touches the merchant, PCI
scope), `payment_intents` (the state machine), `captures`/`refunds` (sub-resources), `events`, `webhook_endpoints`.

```text
requires_payment_method -> requires_confirmation -> (requires_action: 3DS) -> processing
        -> requires_capture -> succeeded
        -> canceled | failed
succeeded -> partially_refunded -> refunded
```

```http
POST /v1/payment_intents                     Idempotency-Key: ...  -> 201
  {"amount": 1999, "currency": "eur", "customer": "cus_1", "capture_method": "manual"}
POST /v1/payment_intents/pi_1/confirm        Idempotency-Key: ...  -> 200 {"status": "requires_action", "next_action": {...}}
POST /v1/payment_intents/pi_1/capture        Idempotency-Key: ...  -> 200 {"status": "succeeded"}
POST /v1/payment_intents/pi_1/refunds        Idempotency-Key: ...  -> 201 {"id": "re_1", "amount": 500, "status": "pending"}
GET  /v1/payment_intents?customer=cus_1&created[gte]=1790000000&limit=20&starting_after=pi_0
```

Decisions to state:
* Money as integer minor units + ISO currency; amounts validated per currency exponent.
* **Every POST takes an Idempotency-Key**; SDKs add one automatically.
* State transitions are server-enforced (409 on illegal transitions) and atomic in the database.
* Asynchronous outcomes (3DS, bank transfers, disputes) are delivered by **signed webhooks**
  (`payment_intent.succeeded`), with polling as a fallback.
* Errors: Problem Details or Stripe-style `{"type": "card_error", "code": "card_declined", "decline_code": ...}`;
  402 for declined payments is defensible (Stripe uses 402).
* Keys: publishable (client, create tokens only) vs secret (server) vs restricted (scoped); test mode.
* Cursor pagination, `expand[]`, date-pinned versions per account.
* Ledger: append-only, double-entry; balances are derived; refunds are new entries, never edits.

## Design 2: booking (hotel rooms, restaurant tables, appointments)

The hard part is **no double booking** with many concurrent users, and abandoned checkouts.

**Resources**: `listings` / `rooms`, `availability` (derived, read-optimised), `holds` (temporary
reservations with `expires_at`), `bookings` (confirmed), `payments`.

```http
GET  /v1/rooms/r1/availability?from=2026-11-01&to=2026-11-05      -> 200 (cacheable briefly, stale-while-revalidate)
POST /v1/holds        {"room": "r1", "check_in": "2026-11-01", "check_out": "2026-11-03"}
                      Idempotency-Key: ...                         -> 201 {"id": "h_1", "expires_at": "...+10m"}
                                                                   -> 409 {"type": ".../not-available"}
POST /v1/bookings     {"hold": "h_1", "payment_method": "pm_1"}    -> 201 | 410 hold expired | 402 payment failed
POST /v1/bookings/b_1/cancellations                                -> 201 {"refund": {...}}
```

Concurrency options: a Postgres exclusion constraint (`EXCLUDE USING gist (room_id WITH =, daterange(check_in,
check_out) WITH &&)`), per-night inventory rows decremented with `UPDATE ... WHERE available > 0`, or
optimistic versions on the room's calendar. Availability reads can be stale; the **hold** is the
consistency point. Expired holds are released lazily (ignored when `expires_at < now`) and swept by a job.

```python run
# The exclusion-constraint idea, in memory: half-open intervals [start, end) on the same room
def overlaps(a_start, a_end, b_start, b_end):
    return a_start < b_end and b_start < a_end

print(overlaps(1, 3, 3, 5), "(checkout day 3 = next check-in day 3: no overlap)")
print(overlaps(1, 4, 3, 5), "(nights 3 overlap)")
print(overlaps(2, 3, 1, 5), "(contained)")
```

## Exercise: holds and confirmation

Implement `hold(room, start, end, now)` and `confirm(hold_id, now)` over `HOLDS`. A hold conflicts with
any **confirmed** booking or any **unexpired** hold (`expires_at > now`) on the same room with an
overlapping half-open interval: return `(409, "overlaps <id>")` for the first conflict in creation order.
Otherwise create `h<n>` (n = count of holds ever created + 1) with `expires_at = now + 600` and return
`(201, id)`. `confirm` returns `(410, "hold expired")` if `now >= expires_at`, else marks it confirmed
and returns `(200, "confirmed")`.

```python exercise id=booking
HOLDS = []      # dicts: id, room, start, end, expires_at, confirmed

def hold(room, start, end, now):
    # TODO
    return (500, None)

def confirm(hold_id, now):
    # TODO
    return (500, None)

print(hold("r1", 10, 12, now=0))
print(hold("r1", 11, 13, now=100))
print(hold("r1", 12, 14, now=100))
print(hold("r2", 11, 13, now=100))
print(confirm("h1", now=500))
print(confirm("h2", now=800))
print(hold("r1", 13, 15, now=800))
print(hold("r1", 9, 11, now=900))
```

```text expect id=booking
(201, 'h1')
(409, 'overlaps h1')
(201, 'h2')
(201, 'h3')
(200, 'confirmed')
(410, 'hold expired')
(201, 'h4')
(409, 'overlaps h1')
```

```python solution id=booking
HOLDS = []

def overlaps(a_start, a_end, b_start, b_end):
    return a_start < b_end and b_start < a_end

def hold(room, start, end, now):
    for h in HOLDS:
        active = h["confirmed"] or h["expires_at"] > now
        if h["room"] == room and active and overlaps(start, end, h["start"], h["end"]):
            return (409, f"overlaps {h['id']}")
    hid = f"h{len(HOLDS) + 1}"
    HOLDS.append({"id": hid, "room": room, "start": start, "end": end, "expires_at": now + 600, "confirmed": False})
    return (201, hid)

def confirm(hold_id, now):
    h = next(x for x in HOLDS if x["id"] == hold_id)
    if now >= h["expires_at"]:
        return (410, "hold expired")
    h["confirmed"] = True
    return (200, "confirmed")

print(hold("r1", 10, 12, now=0))
print(hold("r1", 11, 13, now=100))
print(hold("r1", 12, 14, now=100))
print(hold("r2", 11, 13, now=100))
print(confirm("h1", now=500))
print(confirm("h2", now=800))
print(hold("r1", 13, 15, now=800))
print(hold("r1", 9, 11, now=900))
```

Trace: h2 `[12,14)` expired at 700, so at 800 the new hold `[13,15)` only checks h1 `[10,12)` (confirmed, no
overlap). In a real system `hold` runs as a single atomic statement guarded by the exclusion constraint;
this loop is only correct because the cell is single-threaded.

## Interview check

**Q: How do you prevent double booking?**
> Make the write the consistency point: a database exclusion constraint on (room, date range) or atomic decrements of per-night inventory, with temporary holds that expire. Availability reads can be cached and slightly stale; the hold or booking insert is authoritative and returns 409 on conflict.

**Q: Why holds instead of booking at payment time?**
> Payment takes seconds to minutes (3DS); without a hold two users can both pay for the last room. A short TTL hold reserves inventory during checkout and is released automatically if abandoned.

**Q: Model a payment's lifecycle in REST.**
> A payment intent resource with a server-enforced state machine; transitions via action sub-resources (`/confirm`, `/capture`, `/refunds`) that are idempotent with keys; async outcomes via webhooks; 409 for illegal transitions.

**Q: What status for a declined card?**
> 402 Payment Required is used by Stripe for declines; 422 or 409 are also defensible. More important: a stable machine-readable decline code and no leaking of fraud-rule details.

**Q: How do you handle refunds and corrections?**
> As new resources and ledger entries (refund records), never by editing the original payment; partial refunds supported; idempotency keys on each refund; webhooks for completion.
