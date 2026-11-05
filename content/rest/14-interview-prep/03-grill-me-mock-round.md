---
title: Grill-me mock round
description: A strict interviewer's chain of follow-ups on one endpoint (capturing a payment), where each answer opens the next question; then implement the endpoint so it survives every follow-up.
minutes: 25
objectives:
  - Hold up under five levels of follow-up on one design
  - Combine idempotency, optimistic concurrency and state machines correctly
  - Get the order of checks right, and explain why
---

## Explain it like I'm 10

This lesson is a mock interview where a strict interviewer asks about one endpoint, capturing a payment, and every answer leads to a harder question. At the end, you build the endpoint so it survives every follow-up.

Think of building a sandcastle while a friend keeps pouring water on different sides. Each time, you add a wall where the water got in. By the end, your castle survives every wave, and you can explain why each wall is there.

Tiny example: "Design POST /payments/{id}/capture." Then: "What if the client retries?" Use an idempotency key. "What if two captures race?" Only one state change from "requires capture" to "captured" is allowed, done in one atomic step, so the loser gets 409. "What if the bank times out?" Answer 202 with the capture marked pending and reconcile later. Other codes you meet: 412 for a stale ETag, 422 for a bad amount, 428 when If-Match is missing.

The order of questions matters, because each fix uncovers the next risk.

Words to know:
- **Mock round**: a practice interview.
- **Capture (payment)**: actually taking money that was earlier authorised.
- **Race condition**: two actions clashing because of timing.
- **Reconcile**: later checking records against the bank to fix mismatches.
- **Escalating follow-up**: each question goes one step deeper.

## The round

Answer each question before reading the model answer. The interviewer only moves on when the answer
names a mechanism.

**Q1. Design an endpoint to capture an authorised payment.**
> `POST /payments/{id}/captures` with `{"amount": 800}` (a capture is a noun with its own record, and
> partial captures exist), or `POST /payments/{id}:capture`. Returns 200/201 with the capture and the
> payment's new state. Authenticated with a secret key, scope `payments:write`, object checked against the
> caller's account.

**Q2. The client times out and retries. What happens?**
> Without protection, a second capture attempt. Require an `Idempotency-Key`; the server stores the
> key scoped to the account with a fingerprint of the request and the first response, and replays it.

**Q3. Two different clerks capture the same payment at the same moment, with different keys.**
> Keys do not help: they are different operations. The payment's state machine does: only
> `requires_capture -> captured` is legal, enforced atomically
> (`UPDATE payments SET state='captured' WHERE id=? AND state='requires_capture'`). The loser gets 409.
> Optionally `If-Match` with the payment's ETag so clients act on the state they saw (412 when stale).

**Q4. A retry arrives with the original key but the payment's ETag has changed (because the first attempt
succeeded). Which check runs first?**
> The idempotency lookup. If `If-Match` ran first, the legitimate retry would get 412 although its
> operation succeeded, and the client would think it failed. Replay first, then preconditions, then
> business rules. (The cell below shows both orders.)

**Q5. The capture calls the card network, which times out after you sent the request. Now what?**
> Persist the attempt before calling out, send our own idempotency key to the processor, and on
> uncertainty mark the capture `pending` and reconcile (query the processor, or wait for its webhook).
> Respond 202 with the capture resource in `pending` rather than guessing. Never "retry blindly with a
> new key".

**Q6. How does the merchant learn the final state?**
> Webhook `payment.captured` / `payment.capture_failed` (signed, retried, deduped) plus `GET` on the
> capture for polling; both reflect the same state machine.

**Q7. What do you log and measure?**
> Request id, account, key hash (not raw), state transition, processor latency and outcome; metrics on
> captures by outcome, replay rate, 409/412 rates, reconciliation backlog. Never log card data.

## Why the order matters

```python run
def handle(order_of_checks, request, payment, store):
    for check in order_of_checks:
        result = check(request, payment, store)
        if result:
            return result
    payment.update(state="captured", version=payment["version"] + 1)
    store[request["key"]] = (200, "captured")
    return (200, "captured")

def idempotency(req, p, store):
    return store.get(req["key"])

def if_match(req, p, store):
    return (412, "stale") if req["if_match"] != p["version"] else None

def state(req, p, store):
    return (409, "already captured") if p["state"] != "requires_capture" else None

for name, order in [("replay first", [idempotency, if_match, state]), ("If-Match first", [if_match, idempotency, state])]:
    payment, store = {"state": "requires_capture", "version": 1}, {}
    req = {"key": "k1", "if_match": 1}
    first = handle(order, req, payment, store)
    retry = handle(order, req, payment, store)                 # same request, response was lost
    print(f"{name:15} first={first} retry={retry}")
```

## Exercise: the endpoint that survives the round

Implement `capture(p, key, if_match, amount)` over the in-memory stores. Order: (1) idempotency replay
(same fingerprint `(payment id, amount)`) or 422 on mismatch; (2) `428` without `If-Match`; (3) `412`
if `if_match != f'"{p["version"]}"'`; (4) `409` if the state is not `requires_capture`; (5) `422` if
`amount > p["authorized"]`; then capture, bump the version, store the response under the key, and return
`(200, {"state": "captured", "captured": amount}, new_etag)`. Error results are `(status, message, None)`
and are **not** stored.

```python exercise id=capture
KEYS = {}

def capture(p, key, if_match, amount):
    # TODO
    return (500, "todo", None)

P1 = {"id": "pi_1", "state": "requires_capture", "authorized": 1000, "version": 1}
P2 = {"id": "pi_2", "state": "requires_capture", "authorized": 500, "version": 1}
print(capture(P1, "k1", '"1"', 800))
print(capture(P1, "k1", '"1"', 800))
print(capture(P1, "k2", '"2"', 800))
print(capture(P1, "k3", '"1"', 100))
print(capture(P1, "k4", None, 100))
print(capture(P1, "k1", '"2"', 900))
print(capture(P2, "k5", '"1"', 600))
```

```text expect id=capture
(200, {'state': 'captured', 'captured': 800}, '"2"')
(200, {'state': 'captured', 'captured': 800}, '"2"')
(409, 'payment is captured', None)
(412, 'stale etag', None)
(428, 'If-Match required', None)
(422, 'idempotency key reused with different request', None)
(422, 'amount exceeds authorized', None)
```

```python solution id=capture
KEYS = {}

def capture(p, key, if_match, amount):
    fp = (p["id"], amount)
    if key in KEYS:
        stored_fp, response = KEYS[key]
        if stored_fp != fp:
            return (422, "idempotency key reused with different request", None)
        return response
    if if_match is None:
        return (428, "If-Match required", None)
    if if_match != f'"{p["version"]}"':
        return (412, "stale etag", None)
    if p["state"] != "requires_capture":
        return (409, f"payment is {p['state']}", None)
    if amount > p["authorized"]:
        return (422, "amount exceeds authorized", None)
    p.update(state="captured", version=p["version"] + 1)
    response = (200, {"state": "captured", "captured": amount}, f'"{p["version"]}"')
    KEYS[key] = (fp, response)
    return response

P1 = {"id": "pi_1", "state": "requires_capture", "authorized": 1000, "version": 1}
P2 = {"id": "pi_2", "state": "requires_capture", "authorized": 500, "version": 1}
print(capture(P1, "k1", '"1"', 800))
print(capture(P1, "k1", '"1"', 800))
print(capture(P1, "k2", '"2"', 800))
print(capture(P1, "k3", '"1"', 100))
print(capture(P1, "k4", None, 100))
print(capture(P1, "k1", '"2"', 900))
print(capture(P2, "k5", '"1"', 600))
```

Line 3 is the follow-up trap: a *fresh* key with the *current* ETag still fails, with 409, because the
state machine forbids a second capture. Keys dedupe retries; state machines prevent double business
actions; ETags prevent acting on stale views. You need all three.

## Interview check

**Q: Idempotency key vs If-Match: which problem does each solve?**
> The key makes retries of the same operation safe (replay). If-Match prevents acting on a stale view of the resource (lost updates). State-machine guards prevent invalid transitions regardless of either.

**Q: Why check the idempotency key before preconditions?**
> A retry of an operation that already succeeded would otherwise fail the precondition (the ETag changed because of that very operation) and report a false failure.

**Q: How do you guarantee only one capture under concurrency?**
> An atomic conditional transition in the database (`UPDATE ... WHERE state = 'requires_capture'`, check rowcount) or a row lock, plus a unique constraint on the key; never check-then-act in application memory.

**Q: What do you return when the downstream processor's result is unknown?**
> 202 with the capture in `pending` state, then reconcile via the processor's status API or webhook and notify the client by webhook; do not guess success or failure.

**Q: Which responses are stored under an idempotency key?**
> Responses produced once execution began (success and failures during processing). Rejections before execution (auth, validation, precondition, rate limit) are not stored, so the client can correct the request and retry with the same key.
