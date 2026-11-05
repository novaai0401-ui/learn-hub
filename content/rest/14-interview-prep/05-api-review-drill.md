---
title: API review drill
description: A deliberately bad API to tear apart, a model review grouped by severity, the fixed design, and an automated reviewer you finish yourself.
minutes: 25
objectives:
  - Find design, correctness and security flaws in an API under time pressure
  - Prioritise findings by impact
  - Propose concrete, compatible fixes
---

## Explain it like I'm 10

Reviewing an API means reading its design and pointing out problems, from serious ones like security holes to small ones like inconsistent names. This lesson gives you a deliberately bad API to review, a model review, the fixed design, and an automatic reviewer to finish.

Think of marking a classmate's essay. Some mistakes are big, like copying someone else's work. Some are medium, like a paragraph in the wrong order. Some are small, like a spelling slip. A good marker groups them so the big ones are fixed first.

Tiny example: the bad API uses GET /api/order/delete?id=42 (an unsafe action behind a safe method), returns 200 with {"success": false} (wrong status), and lets clients send "total": 0 when updating an order (mass assignment: the price must be computed by the server). Fixes: a proper DELETE or a cancellation resource, real 4xx codes with Problem Details, and an input schema that does not accept total.

Words to know:
- **API review**: checking a design against good practice.
- **Severity**: how serious a problem is, such as critical, major or minor.
- **Model review**: an example answer showing what a strong review covers.
- **Automated reviewer**: code that checks a design for known problems.
- **Mass assignment**: letting clients set fields they should not control.

## The API under review

Give yourself ten minutes. Write down every problem before reading the review.

```text
GET  /api/getAllOrders?api_key=sk_live_123                 -> 200 [ {...}, ... all 2.3M orders ... ]
GET  /api/order?id=42                                       -> 200 {"Order_ID": 42, "Total": 19.99, "createdAt": "10/29/2026",
                                                                    "customer": {"id": 7, "email": "...", "password_hash": "..."}}
POST /api/order/create                                       -> 200 {"success": true, "id": 43}
POST /api/order/update   {"id": 42, "status": "SHIPPED", "total": 0}   -> 200 {"success": true}
GET  /api/order/delete?id=42                                  -> 200 {"success": false, "error": "not found"}
POST /api/payOrder       {"id": 42, "card_number": "4111..."}  -> 200 {"success": false, "error": "java.sql.SQLException: ..."}
GET  /api/v2/orders      (v1 still exists, nobody knows who uses it)
```

## Model review

**Critical (security, data loss, money)**
1. API key in the query string: logged everywhere. Move to `Authorization` header; rotate the leaked key.
2. `password_hash` and emails exposed in an embedded customer (API3 excessive data exposure).
3. `/order?id=42` with no ownership check implied: BOLA (API1). Scope by account; 404 for foreign ids.
4. `update` accepts `total` and `status` from the client: mass assignment (API3); price must be server-computed.
5. Raw card numbers sent to the API: PCI scope explosion. Tokenise on the client via the PSP.
6. `payOrder` POST with no idempotency key: retries double-charge.
7. Stack traces in errors (API8).

**Major (correctness, operability)**
8. `GET .../delete`: unsafe action behind GET; crawlers and prefetchers will delete orders.
9. Errors as `200 {"success": false}`: invisible to caches, monitors and retries. Use 4xx/5xx with Problem Details.
10. No pagination on a 2.3M row list (API4). Cursor pagination with a max page size.
11. Money as float `19.99`. Integer minor units + currency.
12. Non-ISO date `10/29/2026`. RFC 3339 UTC.
13. No concurrency control on updates: lost updates. ETag + If-Match.
14. Unknown v1 consumers (API9). Inventory, usage telemetry, Deprecation/Sunset, then 410.

**Minor (consistency, DX)**
15. Verbs in paths and singular nouns; `create` returns 200 instead of 201 + Location.
16. Mixed casing (`Order_ID`, `Total`, `createdAt`). Numeric ids instead of strings.
17. `SHIPPED` vs lower-case enum conventions; no documented unknown-value policy.

## Fixed design

```http
GET    /v1/orders?status=shipped&limit=50&cursor=...      Authorization: Bearer ...    -> 200 {"data": [...], "next_cursor": "..."}
GET    /v1/orders/ord_42                                  -> 200 ETag: "v7" {"id": "ord_42", "total": {"amount": 1999, "currency": "EUR"},
                                                                         "created_at": "2026-10-29T10:00:00Z", "customer_id": "cus_7", "status": "paid"}
POST   /v1/orders               Idempotency-Key: ...      -> 201 Location: /v1/orders/ord_43
PATCH  /v1/orders/ord_42        If-Match: "v7"  Content-Type: application/merge-patch+json  {"shipping_address": {...}}
POST   /v1/orders/ord_42/cancellations                     -> 201 | 409 (already shipped)
POST   /v1/orders/ord_42/payments  Idempotency-Key: ...  {"payment_method": "pm_tok_..."} -> 201 | 402 | 202 pending
errors: application/problem+json with type URIs and a trace_id; no internals
```

## An automated reviewer

Linters (Spectral rulesets, 42Crunch, API security scanners) automate the mechanical half of this.

```python run
import re

def quick_lint(line):
    method, path = line.split()[:2]
    issues = []
    if re.search(r"/(get|create|update|delete|pay)[A-Za-z]*", path, re.I):
        issues.append("verb in path")
    if "api_key=" in path or "token=" in path:
        issues.append("secret in URL")
    if method == "GET" and re.search(r"delete|cancel|pay", path, re.I):
        issues.append("unsafe action behind GET")
    return issues

for line in ["GET /api/getAllOrders?api_key=sk_live_123", "GET /api/order/delete?id=42", "GET /v1/orders/ord_42"]:
    print(f"{line:45} {quick_lint(line)}")
```

## Exercise: finish the reviewer

Implement `review(e)` returning finding codes in this order: `VERB_IN_PATH` (a segment starts with
`get`, `create`, `update`, `delete` or `do`, case-insensitive), `GET_UNSAFE` (GET with `side_effect`),
`200_ERRORS` (`error_status == 200`), `NO_PAGINATION` (`returns_list` and not `paginated`),
`POST_NO_IDEMPOTENCY` (POST without `idempotency_key`), `SECRET_IN_QUERY` (any of `api_key`, `token`,
`password` in `query`), `NO_AUTH` (`auth` is False).

```python exercise id=review
def review(e):
    findings = []
    # TODO
    return findings

endpoints = [
    {"method": "GET", "path": "/getUsers", "returns_list": True, "paginated": False, "auth": True, "query": ["api_key"]},
    {"method": "GET", "path": "/orders/{id}/cancel", "side_effect": True, "auth": True},
    {"method": "POST", "path": "/payments", "auth": True, "error_status": 200},
    {"method": "DELETE", "path": "/admin/users/{id}", "auth": False},
    {"method": "GET", "path": "/orders", "returns_list": True, "paginated": True, "auth": True},
    {"method": "POST", "path": "/orders", "auth": True, "idempotency_key": True},
]
for e in endpoints:
    print(e["method"], e["path"], review(e))
```

```text expect id=review
GET /getUsers ['VERB_IN_PATH', 'NO_PAGINATION', 'SECRET_IN_QUERY']
GET /orders/{id}/cancel ['GET_UNSAFE']
POST /payments ['200_ERRORS', 'POST_NO_IDEMPOTENCY']
DELETE /admin/users/{id} ['NO_AUTH']
GET /orders []
POST /orders []
```

```python solution id=review
VERBS = ("get", "create", "update", "delete", "do")

def review(e):
    findings = []
    if any(seg.lower().startswith(VERBS) for seg in e["path"].split("/") if seg):
        findings.append("VERB_IN_PATH")
    if e["method"] == "GET" and e.get("side_effect"):
        findings.append("GET_UNSAFE")
    if e.get("error_status") == 200:
        findings.append("200_ERRORS")
    if e.get("returns_list") and not e.get("paginated"):
        findings.append("NO_PAGINATION")
    if e["method"] == "POST" and not e.get("idempotency_key"):
        findings.append("POST_NO_IDEMPOTENCY")
    if any(q in ("api_key", "token", "password") for q in e.get("query", [])):
        findings.append("SECRET_IN_QUERY")
    if e.get("auth") is False:
        findings.append("NO_AUTH")
    return findings

endpoints = [
    {"method": "GET", "path": "/getUsers", "returns_list": True, "paginated": False, "auth": True, "query": ["api_key"]},
    {"method": "GET", "path": "/orders/{id}/cancel", "side_effect": True, "auth": True},
    {"method": "POST", "path": "/payments", "auth": True, "error_status": 200},
    {"method": "DELETE", "path": "/admin/users/{id}", "auth": False},
    {"method": "GET", "path": "/orders", "returns_list": True, "paginated": True, "auth": True},
    {"method": "POST", "path": "/orders", "auth": True, "idempotency_key": True},
]
for e in endpoints:
    print(e["method"], e["path"], review(e))
```

A linter catches shapes; it cannot catch BOLA, mass assignment of `total`, or a float price in a
response body. Those need a human reading the semantics, which is what the interviewer is testing.

## Interview check

**Q: You have 10 minutes to review an API. What is your order?**
> Security and money first (authN/authZ, BOLA, data exposure, secrets in URLs, idempotency of payments), then correctness (methods, status codes, concurrency, pagination, types), then consistency and DX (naming, errors, versioning).

**Q: How do you fix a GET that deletes without breaking existing clients?**
> Add the correct `DELETE` (or `POST .../cancellations`), mark the GET deprecated with `Deprecation`/`Sunset` headers, require a confirmation token on the GET meanwhile, track usage, then remove it. If crawlers are already triggering it, disable it immediately: data loss outranks compatibility.

**Q: Why is `200 {"success": false}` worse than it looks?**
> Caches store it, monitoring counts it as success, retry logic never fires, SDKs cannot map it to exceptions, and every client must parse bodies to detect failure.

**Q: How do you find unknown consumers of an old version?**
> Per-request logging of API version and client identity (key, OAuth client id, User-Agent), dashboards of traffic by client, outreach, Deprecation/Sunset headers, brownouts, and finally 410.

**Q: What can a linter not catch in an API review?**
> Authorization semantics (who may access which object or field), business-rule correctness, computed versus client-supplied values, consistency guarantees and abuse cases. Those need threat modelling and domain review.
