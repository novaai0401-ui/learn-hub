---
title: Documentation, DX and SDK design
description: What great API docs contain, time-to-first-call, consistency as DX, sandbox and test modes, changelogs, and SDK design (idiomatic methods, typed models, auto-pagination, retries with idempotency, timeouts, errors as types), with a tiny SDK built over a FastAPI app.
minutes: 16
objectives:
  - List what developers need from API docs and onboarding
  - Design an SDK surface that hides HTTP plumbing safely
  - Implement auto-pagination and typed errors in a client
---

## Explain it like I'm 10

Developer experience, or DX, is how easy and pleasant an API is to use. Great documentation, consistent design, safe test modes and well-made client libraries (SDKs) all make developers succeed quickly.

Think of a new board game. Some come with a clear quick-start card, sample turns and a practice mode, so you play in five minutes. Others hand you 40 pages and no examples. An SDK is like a starter kit with pieces already sorted, so you do not have to cut them out yourself.

Tiny example: a good SDK lets you write client.orders.list() and loops over pages for you, retries safely with an idempotency key, has a timeout by default, and raises a clear NotFoundError instead of a raw 404. The time from sign-up to first successful call should be minutes.

Words to know:
- **DX**: developer experience, how easy an API is to use.
- **Time-to-first-call**: how long a new developer takes to make a working request.
- **Sandbox / test mode**: a safe environment with fake data and money.
- **Changelog**: a dated list of changes.
- **SDK**: Software Development Kit, a client library for an API.
- **Idiomatic**: feeling natural in that programming language.
- **Auto-pagination**: the SDK fetches next pages for you.
- **Typed models / errors as types**: data and errors as named classes in code.

## Developer experience is the product

The metric API teams watch is **time to first successful call** (TTFC). What gets it down:
* A **quickstart** with copy-paste curl and SDK snippets that work with a test key.
* **Test mode / sandbox** with fake data and test cards (Stripe's `sk_test_` keys, `4242 4242 4242 4242`).
* Reference docs generated from OpenAPI (Redoc, Scalar, Mintlify, Readme) with **examples for every
  operation and every error**.
* Guides for concepts: auth, pagination, errors, idempotency, webhooks, rate limits, versioning.
* A changelog and deprecation page; status page; SDKs in the main languages; a Postman collection.
* **Consistency**: same pagination, error shape, naming and filters everywhere. Every inconsistency is a
  thing a developer must learn and an SDK must special-case. Write an API style guide (Google AIPs,
  Zalando, Microsoft guidelines are good templates) and lint for it.
* Machine-readable docs for AI agents too: a clean OpenAPI document, `llms.txt`, and MCP servers are
  becoming a common distribution channel for APIs.

## SDK design

| Concern | Good SDK behaviour |
|---|---|
| Surface | resource-oriented, idiomatic: `client.orders.create(...)`, `await client.orders.list()` |
| Types | typed request/response models, enums with an "unknown" fallback |
| Pagination | auto-iterators: `for order in client.orders.list(status="paid"):` fetches pages lazily |
| Errors | exception classes per category: `RateLimitError`, `NotFoundError`, `ValidationError(errors=[...])`, carrying status, request id and the problem `type` |
| Retries | on by default for safe cases, with backoff + jitter and `Retry-After`; **automatic idempotency keys** for POST so retries are safe |
| Timeouts | sensible defaults, configurable per call |
| Versioning | pin the API version the SDK was generated for; semver the SDK itself |
| Escape hatch | raw request method for endpoints the SDK lacks |
| Telemetry | `User-Agent: acme-python/4.2.0` so you know which SDK versions call you |

```python run
from fastapi import FastAPI, HTTPException

app = FastAPI()
ORDERS = [{"id": f"o{i}", "status": "paid" if i % 2 else "pending"} for i in range(1, 8)]

@app.get("/orders")
async def list_orders(limit: int = 3, after: str | None = None):
    start = 0 if after is None else [o["id"] for o in ORDERS].index(after) + 1
    page = ORDERS[start:start + limit]
    return {"data": page, "has_more": start + limit < len(ORDERS)}

@app.get("/orders/{oid}")
async def get_order(oid: str):
    for o in ORDERS:
        if o["id"] == oid:
            return o
    raise HTTPException(404, f"order {oid} not found")

class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(f"{status}: {message}")
        self.status = status
class NotFoundError(ApiError): pass

class Orders:
    def __init__(self, http): self.http = http
    async def retrieve(self, oid):
        r = await self.http.get(f"/orders/{oid}")
        if r.status_code == 404:
            raise NotFoundError(404, r.json()["detail"])
        r.raise_for_status()
        return r.json()
    async def list(self, page_size=3):
        after = None
        while True:
            params = {"limit": page_size, **({"after": after} if after else {})}
            body = (await self.http.get("/orders", params=params)).json()
            for o in body["data"]:
                yield o
            if not body["has_more"]:
                return
            after = body["data"][-1]["id"]

class Acme:
    def __init__(self, http): self.orders = Orders(http)

async def main():
    async with client(app) as http:
        acme = Acme(http)
        print([o["id"] async for o in acme.orders.list()])       # 3 requests, one loop for the user
        print(await acme.orders.retrieve("o2"))
        try:
            await acme.orders.retrieve("o99")
        except NotFoundError as e:
            print(type(e).__name__, e.status, e)

asyncio.run(main())
```

```python
# What a polished SDK call looks like (Stripe's Python SDK)
import stripe
client = stripe.StripeClient("sk_test_...", max_network_retries=2)
charge = client.payment_intents.create(params={"amount": 1999, "currency": "eur"},
                                       options={"idempotency_key": "order-42-attempt"})
for pi in client.payment_intents.list(params={"limit": 100}).auto_paging_iter():
    ...
```

## Exercise: auto-pagination with a cap

Write a **sync** generator `iterate(fetch_page, max_items=None)` where `fetch_page(cursor)` returns
`{"data": [...], "next_cursor": str | None}`. Yield items lazily across pages, stop at `max_items`
without fetching more pages than necessary, and count calls in `CALLS`.

```python exercise id=paginate
PAGES = {None: {"data": [1, 2, 3], "next_cursor": "c1"},
         "c1": {"data": [4, 5, 6], "next_cursor": "c2"},
         "c2": {"data": [7], "next_cursor": None}}
CALLS = []

def fetch_page(cursor):
    CALLS.append(cursor)
    return PAGES[cursor]

def iterate(fetch_page, max_items=None):
    # TODO
    yield from ()

print(list(iterate(fetch_page)), len(CALLS))
CALLS.clear()
print(list(iterate(fetch_page, max_items=4)), len(CALLS))
CALLS.clear()
print(list(iterate(fetch_page, max_items=3)), len(CALLS))
```

```text expect id=paginate
[1, 2, 3, 4, 5, 6, 7] 3
[1, 2, 3, 4] 2
[1, 2, 3] 1
```

```python solution id=paginate
PAGES = {None: {"data": [1, 2, 3], "next_cursor": "c1"},
         "c1": {"data": [4, 5, 6], "next_cursor": "c2"},
         "c2": {"data": [7], "next_cursor": None}}
CALLS = []

def fetch_page(cursor):
    CALLS.append(cursor)
    return PAGES[cursor]

def iterate(fetch_page, max_items=None):
    cursor, count = None, 0
    while True:
        page = fetch_page(cursor)
        for item in page["data"]:
            yield item
            count += 1
            if max_items is not None and count >= max_items:
                return
        cursor = page["next_cursor"]
        if cursor is None:
            return

print(list(iterate(fetch_page)), len(CALLS))
CALLS.clear()
print(list(iterate(fetch_page, max_items=4)), len(CALLS))
CALLS.clear()
print(list(iterate(fetch_page, max_items=3)), len(CALLS))
```

The `max_items=3` case is the subtle one: stopping *inside* the loop, before asking for the next page,
saves a request.

## Interview check

**Q: How do you measure and improve API developer experience?**
> Time to first successful call, activation and error rates per endpoint, support tickets by topic, SDK adoption. Improve with a working quickstart, test mode, examples for every operation and error, consistent conventions enforced by linting, and fast, searchable reference docs.

**Q: What should an SDK do that raw HTTP calls do not?**
> Typed models, idiomatic resource methods, auto-pagination, typed errors carrying request ids and problem types, retries with backoff and automatic idempotency keys, timeouts, version pinning and telemetry headers, plus an escape hatch for raw calls.

**Q: Generated or hand-written SDKs?**
> Generate from OpenAPI to keep coverage and types in sync, then customise templates or wrap for idiomatic ergonomics (pagination, errors, retries). Purely hand-written SDKs drift; purely generated ones are often clunky.

**Q: What belongs in an API style guide?**
> Naming and casing, URI patterns, standard methods and custom actions, pagination, filtering/sorting syntax, error format, versioning and deprecation policy, idempotency, rate-limit headers, date/money/ID formats, and the linter rules that enforce it.

**Q: How do you communicate changes to API consumers?**
> A changelog per version, deprecation notices with dates in docs, `Deprecation`/`Sunset` headers, emails to affected accounts identified by usage telemetry, SDK release notes, and a status page for incidents.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
