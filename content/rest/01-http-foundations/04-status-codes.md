---
title: Status codes and choosing the right one
description: The five classes, the twenty codes an API actually uses, and a decision procedure for 400 vs 422, 401 vs 403, 404 vs 410, 409 vs 412 and 200 vs 201 vs 202 vs 204.
minutes: 15
objectives:
  - Know the meaning of the common codes from RFC 9110
  - Apply an ordered decision procedure to pick a code
  - Explain why clients branch on the class first
---

## Explain it like I'm 10

Every HTTP response starts with a three-digit status code that says how the request went. The first digit gives the family: success, redirect, your mistake, or the server's mistake. Picking the right code helps clients react correctly.

Think of a parcel service's stamps. 2 means "delivered". 3 means "moved, go here instead". 4 means "your label was wrong". 5 means "our van broke down". Inside each family, the exact stamp says more, like "nobody lives here" or "you are not allowed in".

Tiny example: 200 OK for a normal read. 201 Created after making a new order. 404 Not Found if the order does not exist. 401 means "who are you? please log in"; 403 means "I know who you are, but you may not". 503 means the server is temporarily unavailable.

Words to know:
- **Status code**: the three-digit result number in a response.
- **1xx, 2xx, 3xx, 4xx, 5xx**: information, success, redirect, client error, server error.
- **400 vs 422**: badly formed request, versus well formed but invalid content.
- **401 vs 403**: not authenticated, versus not allowed.
- **409 vs 412**: conflicts with current state, versus a stated precondition failed.
- **202 / 204**: accepted for later processing, and success with no body.

## Classes

| Class | Meaning | Client reaction |
|---|---|---|
| 1xx | informational (`100 Continue`, `103 Early Hints`) | keep waiting |
| 2xx | success | use the response |
| 3xx | redirection (`301`, `302`, `303`, `304 Not Modified`, `307`, `308`) | follow / use cache |
| 4xx | **client** error: do not retry unchanged | fix the request |
| 5xx | **server** error: maybe retry | back off, retry if idempotent |

A client that does not know a code must treat it as `x00` of its class (RFC 9110). So an exotic code
degrades safely; a wrong class does not. Returning `200 {"error": ...}` is the worst sin: caches store
it, monitors count it as success, and retries never happen.

## The codes an API uses

| Code | When |
|---|---|
| 200 OK | success with body |
| 201 Created | resource created; send `Location` |
| 202 Accepted | queued for async processing; point at a status resource |
| 204 No Content | success, nothing to return (DELETE, PUT without body) |
| 301 / 308 | permanent move (308 keeps the method and body) |
| 302 / 307 | temporary (307 keeps the method and body) |
| 303 See Other | "go GET this other URI" (after POST, or LRO completion) |
| 304 Not Modified | conditional GET, your cached copy is still valid |
| 400 Bad Request | malformed syntax: unparsable JSON, wrong type in query |
| 401 Unauthorized | **unauthenticated**: no/invalid credentials. Must send `WWW-Authenticate` |
| 403 Forbidden | authenticated but not allowed |
| 404 Not Found | no such resource, *or* you are hiding its existence |
| 405 Method Not Allowed | send `Allow: GET, POST` |
| 406 Not Acceptable | cannot produce any type in `Accept` |
| 409 Conflict | conflicts with current state (duplicate, invalid transition) |
| 410 Gone | existed, permanently removed (sunset endpoints) |
| 412 Precondition Failed | `If-Match` / `If-Unmodified-Since` failed |
| 413 Content Too Large | body too big |
| 415 Unsupported Media Type | wrong `Content-Type` |
| 422 Unprocessable Content | well-formed but semantically invalid (validation) |
| 428 Precondition Required | you require `If-Match` and it was missing |
| 429 Too Many Requests | rate limited; send `Retry-After` |
| 500 Internal Server Error | bug |
| 502 / 504 | bad gateway / gateway timeout (upstream problem) |
| 503 Service Unavailable | overloaded or maintenance; `Retry-After` |

**400 vs 422.** 400 = "I could not even parse this". 422 = "I parsed it, but `quantity` must be > 0".
RFC 9110 now defines 422 in core HTTP, so it is no longer a WebDAV-only code. Many APIs (Stripe, Google)
use 400 for all of it; that is defensible if consistent and the body says which field failed.

**401 vs 403.** 401 means "who are you?" (and the client should authenticate and retry). 403 means
"I know who you are and the answer is no". Returning 404 instead of 403 hides that a resource exists,
which is the right call for other tenants' objects (BOLA, module 9).

## A decision procedure

Order matters: a request without credentials for a nonexistent resource should get 401, not 404,
otherwise you leak which IDs exist to anonymous users.

```python run
def choose(req):
    if req.get("malformed"):                        return 400
    if not req.get("authenticated"):                return 401
    if req.get("rate_limited"):                     return 429
    if not req.get("route_exists"):                 return 404
    if req["method"] not in req.get("allowed", []): return 405
    if req.get("content_type_ok") is False:         return 415
    if not req.get("visible", True):                return 404      # other tenant: hide existence
    if not req.get("permitted", True):              return 403
    if req.get("precondition_failed"):              return 412
    if req.get("invalid_fields"):                   return 422
    if req.get("conflict"):                         return 409
    if req.get("async"):                            return 202
    if req["method"] == "POST" and req.get("created"): return 201
    if req.get("no_body"):                          return 204
    return 200

base = {"authenticated": True, "route_exists": True, "allowed": ["GET", "POST", "PUT", "DELETE"]}
scenarios = {
    "bad JSON":                     {**base, "method": "POST", "malformed": True},
    "no token, bogus id":           {"method": "GET", "route_exists": False},
    "PATCH not supported":          {**base, "method": "PATCH"},
    "another tenant's order":       {**base, "method": "GET", "visible": False},
    "viewer tries delete":          {**base, "method": "DELETE", "permitted": False},
    "stale If-Match":               {**base, "method": "PUT", "precondition_failed": True},
    "email already registered":     {**base, "method": "POST", "conflict": True},
    "quantity = -1":                {**base, "method": "POST", "invalid_fields": ["quantity"]},
    "create order":                 {**base, "method": "POST", "created": True},
    "start export job":             {**base, "method": "POST", "async": True},
    "delete ok":                    {**base, "method": "DELETE", "no_body": True},
}
for name, req in scenarios.items():
    print(f"{choose(req)}  {name}")
```

Real frameworks follow a similar order: authentication middleware runs before routing to a
handler, validation runs before the handler's business checks.

## Exercise: pick the code

Implement `pick(situation)` for these situation strings and print the code for each.

```python exercise id=pick
def pick(situation: str) -> int:
    table = {
        # TODO: fill in the codes
    }
    return table.get(situation, 500)

for s in ["resource permanently removed", "Accept: application/xml only, we serve JSON",
          "Content-Type: text/plain on a JSON endpoint", "required If-Match missing",
          "upstream payment provider timed out", "deploy in progress, try in 30s",
          "body is 50 MB, limit 1 MB", "POST then redirect the browser to the GET"]:
    print(pick(s), s)
```

```text expect id=pick
410 resource permanently removed
406 Accept: application/xml only, we serve JSON
415 Content-Type: text/plain on a JSON endpoint
428 required If-Match missing
504 upstream payment provider timed out
503 deploy in progress, try in 30s
413 body is 50 MB, limit 1 MB
303 POST then redirect the browser to the GET
```

```python solution id=pick
def pick(situation: str) -> int:
    table = {
        "resource permanently removed": 410,
        "Accept: application/xml only, we serve JSON": 406,
        "Content-Type: text/plain on a JSON endpoint": 415,
        "required If-Match missing": 428,
        "upstream payment provider timed out": 504,
        "deploy in progress, try in 30s": 503,
        "body is 50 MB, limit 1 MB": 413,
        "POST then redirect the browser to the GET": 303,
    }
    return table.get(situation, 500)

for s in ["resource permanently removed", "Accept: application/xml only, we serve JSON",
          "Content-Type: text/plain on a JSON endpoint", "required If-Match missing",
          "upstream payment provider timed out", "deploy in progress, try in 30s",
          "body is 50 MB, limit 1 MB", "POST then redirect the browser to the GET"]:
    print(pick(s), s)
```

## Interview check

**Q: 401 vs 403?**
> 401: not authenticated (missing, expired or invalid credentials); include `WWW-Authenticate` so the client knows how to authenticate. 403: authenticated but lacks permission; re-authenticating will not help.

**Q: 400 vs 422?**
> 400 for syntactically malformed requests (bad JSON, wrong types the parser rejects). 422 for well-formed content that fails semantic validation. Using 400 for both is acceptable if consistent and the error body is precise.

**Q: When do you use 202?**
> When the work is accepted but not done: return 202 with a `Location` (or body link) to a status resource the client can poll, and optionally `Retry-After`. Never 202 if you have not durably recorded the job.

**Q: Why not return 200 with an error in the body?**
> Caches, proxies, monitoring, retry logic and SDKs all key off the status code. A 200 error gets cached, counted as success and never retried. The status code is part of the contract.

**Q: 409 vs 412?**
> 412 is specifically a failed conditional header (`If-Match`). 409 is a general state conflict detected by business logic (duplicate unique key, invalid state transition like cancelling a shipped order). With optimistic concurrency via ETags, use 412; with a version number in the body, 409 is common.
