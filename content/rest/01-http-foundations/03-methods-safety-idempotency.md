---
title: Methods, safety and idempotency
description: What GET, HEAD, POST, PUT, PATCH, DELETE and OPTIONS promise, what "safe" and "idempotent" really mean, and why retries depend on them.
minutes: 14
objectives:
  - Classify each method as safe, idempotent, cacheable
  - Show by experiment why PUT is idempotent and POST is not
  - Choose PUT vs PATCH vs POST correctly
---

## Explain it like I'm 10

Each HTTP request has a method, like GET or POST, that says what kind of action you want. Some methods promise to be "safe" (they do not change anything) or "idempotent" (doing them twice has the same effect as once). Those promises decide when it is okay to retry.

Think of a light switch with two buttons. "Turn the light ON" is idempotent: pressing it twice still leaves the light on. "Toggle the light" is not: pressing twice puts it back off. Simply looking at the light is safe: it changes nothing.

Tiny example: GET /cart is safe. PUT /cart/item/7 with quantity 2 is idempotent: sending it three times still leaves quantity 2. POST /orders is neither: sending it three times can create three orders, so a blind retry is risky.

Words to know:
- **Method (verb)**: the action, like GET, HEAD, POST, PUT, PATCH, DELETE or OPTIONS.
- **Safe**: the client does not ask for any change on the server.
- **Idempotent**: repeating the request has the same intended effect as sending it once.
- **PUT**: replace a resource with the one sent.
- **PATCH**: change part of a resource.
- **POST**: send data for the server to process, often to create something.
- **Retry**: sending a request again after a failure.

## The definitions (RFC 9110 section 9.2)

* **Safe**: the client does not request any state change. The server may log, count or cache, but the
  client is not responsible for side effects. Crawlers, prefetchers and caches rely on this.
* **Idempotent**: the *intended effect on the server* of N identical requests equals the effect of one.
  The **response** may differ (the second `DELETE` can return 404). Idempotency is about state.
* Every safe method is idempotent. Not vice versa.

| Method | Safe | Idempotent | Cacheable | Typical use |
|---|---|---|---|---|
| GET | yes | yes | yes | read a representation |
| HEAD | yes | yes | yes | headers only (size, ETag) |
| OPTIONS | yes | yes | no | capabilities, CORS preflight |
| PUT | no | **yes** | no | create or replace at a known URI |
| DELETE | no | **yes** | no | remove |
| POST | no | no | only with explicit freshness (rare) | create in a collection, process, actions |
| PATCH | no | not by definition | no | partial update |

Why it matters: when a request times out, the client does not know whether it ran. Idempotent requests
can be **retried automatically** (browsers, proxies and SDKs do so). POST cannot, unless you add an
idempotency key (module 8).

```python run
import copy

state = {"accounts": {"a": {"balance": 100}}, "orders": []}

def PUT_balance(s, acct, value):           # replace: absolute value
    s["accounts"][acct] = {"balance": value}

def POST_order(s, item):                   # append: server assigns id
    s["orders"].append({"id": len(s["orders"]) + 1, "item": item})

def PATCH_increment(s, acct, delta):       # relative update
    s["accounts"][acct]["balance"] += delta

def PATCH_set(s, acct, value):             # absolute partial update
    s["accounts"][acct]["balance"] = value

def DELETE_account(s, acct):
    existed = s["accounts"].pop(acct, None) is not None
    return 204 if existed else 404

def effect_of(op, times):
    s = copy.deepcopy(state)
    for _ in range(times):
        op(s)
    return s

for name, op in [("PUT", lambda s: PUT_balance(s, "a", 50)),
                 ("POST", lambda s: POST_order(s, "pen")),
                 ("PATCH +10", lambda s: PATCH_increment(s, "a", 10)),
                 ("PATCH =70", lambda s: PATCH_set(s, "a", 70))]:
    print(f"{name:10} idempotent={effect_of(op, 1) == effect_of(op, 3)}")

s = copy.deepcopy(state)
print("DELETE responses:", DELETE_account(s, "a"), DELETE_account(s, "a"), "(state same after both)")
```

PATCH is idempotent or not depending on the **document** you send: "set to 70" is, "add 10" is not.
That is why RFC 5789 says PATCH is not idempotent *by definition*, and why you combine it with `If-Match`.

## PUT vs PATCH vs POST

* `PUT /users/7` with a full representation: "make the resource at this URI look like this". Missing
  fields mean *absent*, not *unchanged*. The client chooses the URI, so PUT can also create (`201`).
* `PATCH /users/7` with a patch document (module 4): change only these parts.
* `POST /users`: "here is data, server, process it". The server chooses the URI and answers
  `201 Created` with `Location: /users/8`. POST is also the escape hatch for actions that are not CRUD
  (`POST /payments/9/refunds`).

GET with a body has no defined semantics (RFC 9110); many proxies drop it. For complex searches use
`POST /searches` or the new **`QUERY`** method (an IETF HTTP WG draft: safe and idempotent like GET,
but with a body). QUERY is not yet widely supported, so check your stack before using it.

```http
QUERY /orders HTTP/1.1
Host: api.example.com
Content-Type: application/json
Accept: application/json

{"status": ["paid", "shipped"], "total_gt": 100}
```

## Exercise: classify and retry

Write `can_auto_retry(method, headers)` returning True when a client may retry without asking the
user: idempotent methods always, POST/PATCH only when an `Idempotency-Key` header is present (header
lookup must be case-insensitive).

```python exercise id=retry
def can_auto_retry(method: str, headers: dict) -> bool:
    # TODO
    return False

cases = [("GET", {}), ("put", {}), ("DELETE", {}), ("POST", {}),
         ("POST", {"idempotency-key": "k1"}), ("PATCH", {"Idempotency-Key": "k2"}),
         ("PATCH", {}), ("OPTIONS", {})]
for m, h in cases:
    print(m, can_auto_retry(m, h))
```

```text expect id=retry
GET True
put True
DELETE True
POST False
POST True
PATCH True
PATCH False
OPTIONS True
```

```python solution id=retry
IDEMPOTENT = {"GET", "HEAD", "OPTIONS", "TRACE", "PUT", "DELETE"}

def can_auto_retry(method: str, headers: dict) -> bool:
    if method.upper() in IDEMPOTENT:
        return True
    return any(k.lower() == "idempotency-key" for k in headers)

cases = [("GET", {}), ("put", {}), ("DELETE", {}), ("POST", {}),
         ("POST", {"idempotency-key": "k1"}), ("PATCH", {"Idempotency-Key": "k2"}),
         ("PATCH", {}), ("OPTIONS", {})]
for m, h in cases:
    print(m, can_auto_retry(m, h))
```

(Method names are case-sensitive in HTTP itself; normalising here is a client convenience.)

## Interview check

**Q: Define safe and idempotent precisely.**
> Safe: the client is not requesting a state change (GET, HEAD, OPTIONS, TRACE). Idempotent: repeating the identical request has the same intended effect on server state as sending it once (safe methods plus PUT and DELETE). Responses may differ.

**Q: The second DELETE returns 404. Is DELETE still idempotent?**
> Yes. Idempotency concerns the resulting state, not the status code. After one or many deletes the resource is gone. Returning 204 for both is also acceptable; pick one and document it.

**Q: Is PATCH idempotent?**
> Not by definition. A patch that sets values is; one that appends or increments is not. Make it safe to retry with `If-Match` (the retry fails with 412 if the first attempt applied) or an idempotency key.

**Q: When does PUT create, and what do you return?**
> When the client knows the URI (e.g. `PUT /buckets/b/objects/photo.jpg`) and nothing exists there: 201 Created. When replacing: 200 with the body or 204 without one.

**Q: Your GET endpoint increments a "views" counter. Does that break safety?**
> No: safety is about what the client requested, and incidental side effects like logging or counters are allowed. But anything the client would be held responsible for (sending email, charging money, deleting) must never be behind GET: prefetchers and crawlers will trigger it.
