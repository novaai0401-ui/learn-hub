---
title: Bulk and batch operations
description: Bulk endpoints for one resource type vs batch envelopes for many requests, atomic vs partial success, per-item results, 207 Multi-Status, limits and idempotency.
minutes: 14
objectives:
  - Distinguish bulk operations from request batching
  - Design per-item results for partial success
  - Set limits and make bulk writes retry-safe
---

## Explain it like I'm 10

Sometimes clients need to create or update many things at once. A bulk endpoint handles many items of one kind in one request. A batch endpoint wraps several different requests in one envelope. Either way, you must decide what happens if some items fail.

Think of posting letters. Bulk is handing over a stack of 50 birthday cards to the same post office counter. Batch is a big envelope holding a card, a parcel slip and a bill payment, each a different job. If 3 of the 50 cards have bad addresses, do you send the other 47 (partial success) or return the whole stack (atomic)?

Tiny example: POST /contacts:batchCreate with 3 contacts returns 207 Multi-Status listing contact 1 created, contact 2 invalid email, contact 3 created. Limits stop someone sending a million items at once.

Words to know:
- **Bulk endpoint**: one request acting on many items of the same type.
- **Batch**: one request carrying several separate requests.
- **Atomic**: all succeed or none do.
- **Partial success**: some items succeed while others fail.
- **Per-item result**: a status for each item.
- **207 Multi-Status**: a code meaning "see each item's own result".
- **Idempotency**: safe repeats, which bulk requests also need.

## Two different things

* **Bulk**: one operation over many items of the same type. `POST /contacts:batchCreate` (Google AIP-233),
  `POST /orders/bulk`, `DELETE /messages?ids=1,2,3`.
* **Batch**: many independent HTTP requests in one envelope. Microsoft Graph `POST /$batch` with
  `{"requests": [{"id": "1", "method": "GET", "url": "/me"}, ...]}`; Google's older multipart batch.
  On HTTP/2, batching saves far less than it used to (multiplexing already removes connection cost), so
  prefer bulk endpoints for real throughput needs.

## Atomic or partial?

| Mode | Meaning | Response |
|---|---|---|
| Atomic (all-or-nothing) | one transaction; any invalid item rejects all | 201/200, or a single 4xx with per-item errors |
| Partial | each item succeeds or fails independently | 200 (or 207) with a result per item, in request order |

**207 Multi-Status** comes from WebDAV (RFC 4918) and means "look inside for individual statuses". Many
APIs instead return 200 with a `results` array where each element has its own `status`. Either way, the
client **must** inspect every item, so document that clearly; a naive client checking only the top-level
2xx will miss failures.

```python run
import json

EXISTING_EMAILS = {"taken@example.com"}

def create_contact(item):
    if "@" not in item.get("email", ""):
        return {"status": 422, "error": {"field": "email", "code": "invalid"}}
    if item["email"] in EXISTING_EMAILS:
        return {"status": 409, "error": {"code": "duplicate"}}
    EXISTING_EMAILS.add(item["email"])
    return {"status": 201, "id": f"c_{len(EXISTING_EMAILS)}"}

def bulk_create(items, atomic=False, max_items=100):
    if len(items) > max_items:
        return 413, {"error": f"at most {max_items} items"}
    if atomic:
        errors = [(i, it) for i, it in enumerate(items) if "@" not in it.get("email", "")]
        if errors:
            return 422, {"errors": [{"index": i, "field": "email"} for i, _ in errors]}
    results = [{"index": i, **create_contact(it)} for i, it in enumerate(items)]
    statuses = {r["status"] for r in results}
    top = 201 if statuses == {201} else 207
    return top, {"results": results}

status, body = bulk_create([{"email": "a@example.com"}, {"email": "nope"}, {"email": "taken@example.com"}])
print(status)
for r in body["results"]:
    print(json.dumps(r))
print(bulk_create([{"email": "b@example.com"}, {"email": "bad"}], atomic=True))
```

## Design checklist

* **Limits**: maximum items per request (and maximum body size: 413). Document them.
* **Ordering**: results in request order, each echoing an `index` or client-supplied reference.
* **Idempotency**: bulk POSTs are the worst to retry blindly. Require an `Idempotency-Key` for the whole
  request (module 8) or per-item client IDs so a retry can skip already-created items.
* **Time**: large bulks belong in an async job (next lesson): `202 Accepted` + status resource.
* **Authorization per item**: a bulk delete must check each ID (BOLA scales with batch size).
* **Rate limits**: count items, not requests, or one bulk call becomes a limiter bypass.

```http
POST /v1/contacts:batchCreate HTTP/1.1
Idempotency-Key: 6f1e6c4c-1b6e-4d1c-9f43-1d1f0f8e2a11
Content-Type: application/json

{"requests": [{"email": "a@example.com"}, {"email": "b@example.com"}]}
```

## Exercise: summarise a bulk response

Given per-item statuses, return the top-level status for a **partial** bulk endpoint: all items `2xx` ->
`200`; all items failed with the *same* status -> that status; anything else -> `207`. Also return the
counts `{"succeeded": n, "failed": m}`.

```python exercise id=bulk
def summarise(statuses):
    # TODO
    return 0, {}

for s in [[201, 201], [422, 422], [201, 409, 422], [409, 422], [200]]:
    print(s, *summarise(s))
```

```text expect id=bulk
[201, 201] 200 {'succeeded': 2, 'failed': 0}
[422, 422] 422 {'succeeded': 0, 'failed': 2}
[201, 409, 422] 207 {'succeeded': 1, 'failed': 2}
[409, 422] 207 {'succeeded': 0, 'failed': 2}
[200] 200 {'succeeded': 1, 'failed': 0}
```

```python solution id=bulk
def summarise(statuses):
    ok = [s for s in statuses if 200 <= s < 300]
    bad = [s for s in statuses if not 200 <= s < 300]
    counts = {"succeeded": len(ok), "failed": len(bad)}
    if not bad:
        return 200, counts
    if not ok and len(set(bad)) == 1:
        return bad[0], counts
    return 207, counts

for s in [[201, 201], [422, 422], [201, 409, 422], [409, 422], [200]]:
    print(s, *summarise(s))
```

## Interview check

**Q: Bulk vs batch?**
> Bulk: one operation on many resources of one type (`batchCreate` contacts). Batch: an envelope of independent HTTP requests (`/$batch`). Bulk lets the server optimise (one transaction, one insert); batch mostly saves round trips, which HTTP/2 already reduces.

**Q: How do you report partial failure?**
> Per-item results in request order, each with its own status and error, inside a 207 or 200 response. Document that clients must check each result. Alternatively offer an atomic mode where any failure rejects the whole request.

**Q: How do you make a bulk create safe to retry?**
> An `Idempotency-Key` on the request so the server replays the stored result, and/or client-generated item IDs (or `request_id` per item) with unique constraints so duplicates are detected item by item.

**Q: What limits do you put on bulk endpoints?**
> Maximum items and bytes per request (413 beyond), per-item rate limit accounting, timeouts that push large jobs to async processing, and per-item authorization checks.

**Q: When does a bulk operation become a long-running operation?**
> When it cannot finish reliably within the request timeout (gateways often cut at 30 to 60 s) or touches many rows: accept it with 202, persist a job, and expose `/jobs/{id}` with progress and per-item results.
