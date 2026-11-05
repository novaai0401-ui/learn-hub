---
title: Idempotency keys for POST (the Stripe pattern)
description: Why retries duplicate POSTs, the Idempotency-Key header, request fingerprints, in-progress locking, replaying stored responses, expiry, and an implementation from scratch plus FastAPI middleware.
minutes: 18
objectives:
  - Explain exactly which failure an idempotency key fixes
  - Implement a key store with fingerprints, locking, replay and expiry
  - "Know the edge cases: concurrent retries, mismatched payloads, failures before execution"
---

## Explain it like I'm 10

Networks fail. If a client sends "create payment" and the reply is lost, it does not know whether the payment happened. Retrying might pay twice. An idempotency key lets the server spot a repeat and return the first result instead of acting again.

Think of a raffle ticket with a number on it. You hand in ticket 512 to claim a prize. If you are not sure it was received and hand in 512 again, the organiser says "512 already claimed, here is your prize receipt" instead of giving you a second prize.

Tiny example: POST /payments with Idempotency-Key: 7f3a and amount 500. The server saves the key and the result. A retry with the same key returns the same 201 and payment ID. The same key with a different amount gets an error, because it does not match the original request.

Words to know:
- **Idempotency key**: a unique value the client sends to mark one logical request.
- **Retry**: sending a request again after an uncertain failure.
- **Duplicate**: the same action happening twice by accident.
- **Request fingerprint**: a hash of the request used to check repeats match.
- **In-progress lock**: stops two copies of the same request running at once.
- **Replay**: returning the stored response for a repeat.
- **Expiry**: how long keys are remembered.

## The problem

A client sends `POST /charges`, the server charges the card, and the response is lost (timeout, dropped
connection, a gateway 504). The client cannot know whether it happened. Retrying risks a double charge;
not retrying risks no charge. PUT and DELETE are idempotent by definition; POST is not.

**Fix**: the client generates a unique key (a UUIDv4) per *logical operation* and sends it on every
attempt. The server records the key with the result of the first execution and replays that result for
retries.

```http
POST /v1/charges HTTP/1.1
Idempotency-Key: 5d3f1c1e-7a4a-4cde-9c1b-0b8b0d3a6f21
Content-Type: application/json

{"amount": 1999, "currency": "eur", "source": "tok_visa"}
```

Stripe's documented behaviour: the first result (status and body), including errors once execution
began, is saved and replayed for the same key; keys can be pruned after at least 24 hours; reusing a key
with different parameters is an error; results are not saved when the request failed validation before
executing or conflicted with a concurrent request with the same key. The IETF draft
`draft-ietf-httpapi-idempotency-key-header` standardises the header and suggests: 400 when a required key
is missing, **422** when a key is reused with a different payload, **409** while the first request is still
in progress.

## Design

```text
begin(key, fingerprint):
    row = SELECT ... WHERE key = ? FOR UPDATE   (or INSERT ... ON CONFLICT DO NOTHING)
    none        -> insert {state: in_progress, fingerprint}; execute
    in_progress -> 409 (a retry raced the original; client should back off)
    completed   -> fingerprint equal? replay stored status+body (+ Idempotent-Replayed: true)
                                    : 422 key reused with different request
```

Details that matter:
* **Scope** keys per account/API key, or two customers' keys can collide.
* **Fingerprint** = hash of method, path and canonicalised body (not headers like `Date`).
* Store the key **in the same transaction** as the business write when possible, so "charged but key not
  recorded" cannot happen. When calling external systems, pass the key downstream (Stripe and most PSPs
  accept their own idempotency keys), or use recovery points (Brandur Leach's "atomic phases" pattern).
* Crashed in-progress rows need a lock timeout so the key is not stuck forever.
* Expire after a window (24 h is common) and document it.

```python run
import hashlib, json

class IdempotencyStore:
    def __init__(self, ttl=86400):
        self.rows, self.ttl = {}, ttl

    def begin(self, scope, key, fingerprint, now):
        k = (scope, key)
        row = self.rows.get(k)
        if row and now - row["created"] > self.ttl:
            row = None                                           # expired: treat as new
        if row is None:
            self.rows[k] = {"state": "in_progress", "fp": fingerprint, "created": now}
            return ("execute", None)
        if row["state"] == "in_progress":
            return ("conflict", (409, {"title": "request with this key is in progress"}))
        if row["fp"] != fingerprint:
            return ("mismatch", (422, {"title": "key reused with a different request"}))
        return ("replay", row["response"])

    def complete(self, scope, key, response):
        self.rows[(scope, key)].update(state="completed", response=response)

def fingerprint(method, path, body):
    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(f"{method} {path} {canonical}".encode()).hexdigest()

CHARGES = []
store = IdempotencyStore()

def post_charge(account, key, body, now):
    action, resp = store.begin(account, key, fingerprint("POST", "/charges", body), now)
    if action != "execute":
        return action, resp
    CHARGES.append(body["amount"])                                # the side effect
    resp = (201, {"id": f"ch_{len(CHARGES)}", "amount": body["amount"]})
    store.complete(account, key, resp)
    return action, resp

print(post_charge("acct_1", "k1", {"amount": 1999}, now=0))
print(post_charge("acct_1", "k1", {"amount": 1999}, now=5))        # network retry
print(post_charge("acct_1", "k1", {"amount": 5000}, now=6))        # client bug: reused key
print(post_charge("acct_2", "k1", {"amount": 1999}, now=7))        # other account, same key string
print("charges executed:", CHARGES)
```

## FastAPI middleware sketch (production shape)

```python
@app.middleware("http")
async def idempotency(request: Request, call_next):
    key = request.headers.get("idempotency-key")
    if request.method != "POST" or key is None:
        return await call_next(request)
    body = await request.body()
    scope = request.state.account_id
    fp = sha256(request.method.encode() + request.url.path.encode() + body).hexdigest()
    async with db.transaction():
        row = await db.fetchrow("INSERT INTO idem (scope, key, fp, state) VALUES ($1,$2,$3,'in_progress') "
                                "ON CONFLICT (scope, key) DO NOTHING RETURNING key", scope, key, fp)
    if row is None:                                    # existed already
        existing = await db.fetchrow("SELECT fp, state, status, body FROM idem WHERE scope=$1 AND key=$2", scope, key)
        if existing["state"] == "in_progress": return problem(409, ...)
        if existing["fp"] != fp: return problem(422, ...)
        return Response(existing["body"], existing["status"], headers={"Idempotent-Replayed": "true"})
    response = await call_next(request)
    ... # read the body, store status+body, state='completed'
    return response
```

## Exercise: expiry and the full state machine

Use the class shape above: implement `begin` and `complete` (no scope this time, one account) and print
the action for each step.

```python exercise id=idem
class Store:
    def __init__(self, ttl=86400):
        self.rows, self.ttl = {}, ttl

    def begin(self, key, fp, now):
        # TODO: return ("execute", None) | ("conflict", 409) | ("mismatch", 422) | ("replay", response)
        return ("execute", None)

    def complete(self, key, response):
        pass

s = Store()
print(s.begin("k1", "fpA", 0))
print(s.begin("k1", "fpA", 1))
s.complete("k1", (201, {"id": "ch_1"}))
print(s.begin("k1", "fpA", 2))
print(s.begin("k1", "fpB", 3))
print(s.begin("k1", "fpA", 86401))
```

```text expect id=idem
('execute', None)
('conflict', 409)
('replay', (201, {'id': 'ch_1'}))
('mismatch', 422)
('execute', None)
```

```python solution id=idem
class Store:
    def __init__(self, ttl=86400):
        self.rows, self.ttl = {}, ttl

    def begin(self, key, fp, now):
        row = self.rows.get(key)
        if row and now - row["created"] > self.ttl:
            row = None
        if row is None:
            self.rows[key] = {"state": "in_progress", "fp": fp, "created": now}
            return ("execute", None)
        if row["state"] == "in_progress":
            return ("conflict", 409)
        if row["fp"] != fp:
            return ("mismatch", 422)
        return ("replay", row["response"])

    def complete(self, key, response):
        self.rows[key].update(state="completed", response=response)

s = Store()
print(s.begin("k1", "fpA", 0))
print(s.begin("k1", "fpA", 1))
s.complete("k1", (201, {"id": "ch_1"}))
print(s.begin("k1", "fpA", 2))
print(s.begin("k1", "fpB", 3))
print(s.begin("k1", "fpA", 86401))
```

## Interview check

**Q: How do you make POST safe to retry?**
> Idempotency keys: the client sends a unique `Idempotency-Key` per logical operation; the server stores the key (scoped to the account) with a request fingerprint and the first response, replays it for retries, rejects reuse with a different payload (422) and concurrent duplicates (409), and expires keys after a window like 24 h.

**Q: Who generates the key and when?**
> The client, once per logical operation (e.g. when the user clicks Pay), and reuses it for every retry of that operation. A new key per HTTP attempt defeats the purpose.

**Q: Two retries arrive at the same time. What happens?**
> The first inserts the key row atomically (unique constraint / `ON CONFLICT DO NOTHING`) and executes; the second sees `in_progress` and gets 409, then retries later and receives the replayed response.

**Q: The server crashed after charging the card but before storing the response. Now what?**
> Avoid this by committing the key and the business write in one transaction; for external side effects, pass an idempotency key to the downstream provider so a re-execution is deduplicated there, and use recovery points so a retry resumes at the right phase. Stale in-progress rows need a lock timeout.

**Q: Do you store error responses?**
> Store results once execution began (including 500s, so the retry does not re-run a half-done operation; Stripe does this). Do not store results of requests rejected before execution (validation, auth, rate limits) so the client can fix and retry with the same key.
