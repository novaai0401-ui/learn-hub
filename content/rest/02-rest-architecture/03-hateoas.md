---
title: HATEOAS, and why few use it
description: Hypermedia controls driven by resource state, the formats (HAL, JSON:API, Siren, Link header), a FastAPI example, and the honest reasons most APIs stop at level 2.
minutes: 14
objectives:
  - Build responses whose links depend on resource state
  - Compare HAL, JSON:API links and the Link header
  - Argue for and against HATEOAS in an interview
---

## Explain it like I'm 10

HATEOAS means the server's responses include links that tell the client what it can do next, based on the current situation. The client follows links instead of building addresses itself.

Think of a choose-your-own-adventure book. Each page ends with "to open the door, turn to page 12; to run away, turn to page 30". You never guess page numbers. If the door is locked, the page simply stops offering "open the door".

Tiny example: an order that is still pending comes back with links for "pay" and "cancel". Once it is shipped, "cancel" disappears and the reply only offers "deliver". The client shows buttons for whatever links appear, but the server still checks every action, because links are hints, not permission.

There are standard formats for these links, but in practice most APIs stop before this level because clients are usually written for one known API.

Words to know:
- **HATEOAS**: Hypermedia As The Engine Of Application State.
- **Hypermedia control**: a link or form in a response that describes a possible action.
- **Resource state**: the current condition of a thing, like unpaid or shipped.
- **HAL, JSON:API, Siren**: standard JSON formats for links.
- **Link header**: an HTTP header that carries links.

## The idea

A web browser knows nothing about Amazon, yet it can buy a book: it follows links and submits forms the
server sends. **Hypermedia as the engine of application state** asks API clients to work the same way.
The server tells the client what it can do *now*:

```json
{
  "id": 7, "status": "paid", "total": 4200,
  "_links": {
    "self":   {"href": "/orders/7"},
    "cancel": {"href": "/orders/7/cancellation", "method": "POST"},
    "refund": {"href": "/orders/7/refunds", "method": "POST"}
  }
}
```

When the order ships, `cancel` disappears. The client shows a Cancel button only if the link is present,
so the business rule ("you cannot cancel a shipped order") lives in one place: the server.

## In FastAPI

```python run
from fastapi import FastAPI, HTTPException

app = FastAPI()
ORDERS = {7: {"id": 7, "status": "paid"}, 8: {"id": 8, "status": "shipped"}}
NEXT = {"pending": ["pay", "cancel"], "paid": ["cancel", "ship"], "shipped": ["deliver"], "delivered": [], "cancelled": []}

def links(o):
    l = {"self": {"href": f"/orders/{o['id']}"}}
    for action in NEXT[o["status"]]:
        l[action] = {"href": f"/orders/{o['id']}/{action}", "method": "POST"}
    return l

@app.get("/orders/{oid}")
async def get_order(oid: int):
    o = ORDERS.get(oid)
    if not o:
        raise HTTPException(404)
    return {**o, "_links": links(o)}

@app.post("/orders/{oid}/cancel")
async def cancel(oid: int):
    o = ORDERS[oid]
    if "cancel" not in NEXT[o["status"]]:
        raise HTTPException(409, f"cannot cancel a {o['status']} order")
    o["status"] = "cancelled"
    return {**o, "_links": links(o)}

async def main():
    async with client(app) as c:
        for oid in (7, 8):
            print(sorted((await c.get(f"/orders/{oid}")).json()["_links"]))
        r = await c.post("/orders/8/cancel"); print(r.status_code, r.json())
        r = await c.post("/orders/7/cancel"); print(r.status_code, r.json()["status"], sorted(r.json()["_links"]))

asyncio.run(main())
```

## Formats

* **HAL** (`application/hal+json`): `_links` and `_embedded`. Simple, widely copied (Spring HATEOAS default).
* **JSON:API**: top-level `links` (`self`, `next`, `prev`, `first`, `last`), relationships with links, plus conventions for includes, sparse fieldsets and errors.
* **Siren**: links plus **actions** with method and fields (closest to HTML forms).
* **`Link` header** (RFC 8288): `Link: </orders?cursor=abc>; rel="next"`. GitHub uses this for pagination. Works for any media type.

```java
// Spring HATEOAS
EntityModel<Order> model = EntityModel.of(order,
    linkTo(methodOn(OrderController.class).get(order.getId())).withSelfRel());
if (order.isCancellable()) model.add(linkTo(methodOn(OrderController.class).cancel(order.getId())).withRel("cancel"));
```

## Why few use it

* Clients are written by humans against documentation; they hard-code URIs and flows anyway. The
  promised "server can rename URIs freely" rarely materialises.
* Generic hypermedia clients never became common for APIs (no "browser" for JSON).
* Payload size and complexity grow; frontend teams prefer flags like `"can_cancel": true`.
* Tooling (OpenAPI, codegen) centres on fixed paths, not link relations.

Where it pays: **pagination links** (opaque `next` cursors), state-dependent **action availability**,
long-running operation `Location`s, and very long-lived clients you cannot redeploy. A pragmatic stance:
use links where they carry information the client cannot compute.

## Exercise: available actions

Return the sorted list of link relations for an `invoice` given its `status` and whether the caller
`is_admin`. Rules: always `self`; `draft` -> `finalize`, `delete`; `open` -> `pay`, `void` (void only
for admins); `paid` -> `refund` (admins only); `void` -> nothing extra.

```python exercise id=links
def rels(status: str, is_admin: bool) -> list:
    # TODO
    return ["self"]

for status in ["draft", "open", "paid", "void"]:
    print(status, rels(status, False), rels(status, True))
```

```text expect id=links
draft ['delete', 'finalize', 'self'] ['delete', 'finalize', 'self']
open ['pay', 'self'] ['pay', 'self', 'void']
paid ['self'] ['refund', 'self']
void ['self'] ['self']
```

```python solution id=links
RULES = {"draft": [("finalize", False), ("delete", False)],
         "open": [("pay", False), ("void", True)],
         "paid": [("refund", True)],
         "void": []}

def rels(status: str, is_admin: bool) -> list:
    out = ["self"]
    for rel, admin_only in RULES[status]:
        if is_admin or not admin_only:
            out.append(rel)
    return sorted(out)

for status in ["draft", "open", "paid", "void"]:
    print(status, rels(status, False), rels(status, True))
```

Permission-aware links let the UI hide what the user cannot do, but the server **must still check**
on the action endpoint. Links are hints, never authorization.

## Interview check

**Q: What is HATEOAS?**
> Hypermedia as the engine of application state: responses include links (and sometimes forms/actions) describing the transitions available from the current state, so clients navigate by following them instead of constructing URIs from documentation.

**Q: Why do so few APIs implement it?**
> Clients are hand-written against docs and hard-code flows anyway; there is no generic JSON hypermedia client; tooling centres on fixed paths; payloads grow. The decoupling benefit rarely outweighs the cost for first-party clients.

**Q: Where is hypermedia worth it even in a level-2 API?**
> Pagination (`next` links with opaque cursors), `Location` after create and for async operation status, and state-dependent actions so business rules for "can I cancel?" live on the server.

**Q: HAL vs the Link header?**
> HAL embeds `_links` in the JSON body (and `_embedded` resources). The `Link` header (RFC 8288) carries links outside the body, works with any media type and is easy for generic clients, but is awkward for many links or per-item links.

**Q: If the `cancel` link is absent, can the server skip the permission check on POST /cancel?**
> Never. Links are a UX hint. Any client can send any request; authorization and state checks must run on every action endpoint.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
