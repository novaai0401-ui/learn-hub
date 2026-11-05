---
title: Resources and URI design
description: Finding the resources in a domain, collections vs items vs singletons vs sub-resources, modelling actions as nouns, and URI rules from RFC 3986.
minutes: 14
objectives:
  - Turn a domain description into resources and URIs
  - Model actions and processes as resources
  - Keep URIs stable, opaque where needed, and free of verbs
---

## Explain it like I'm 10

A REST API is organised around resources: the things worth naming, such as customers, orders or invoices. Each resource gets an address called a URI. Good modelling makes the API easy to guess and stable over time.

Think of a school's room plan. "Classrooms" is a corridor of many rooms (a collection). "Room 5" is one room (an item). "The head teacher's office" is a single special room (a singleton). "Room 5's cupboard" belongs inside room 5 (a sub-resource). Even an action like "fire drill" can be written down as a thing: "a fire drill record".

Tiny example: /orders is the collection, /orders/42 is one order, /orders/42/items is its items. Instead of /cancelOrder?id=42, you can create /orders/42/cancellation.

Words to know:
- **Resource**: anything important enough to have its own address.
- **URI**: Uniform Resource Identifier, the address of a resource.
- **Collection / item**: a list of resources, and one member of it.
- **Singleton**: a resource that exists only once, like /me.
- **Sub-resource**: a resource that belongs to another.
- **RFC 3986**: the standard defining URI syntax and rules.
- **Stable URI**: an address that does not change over time.

## A resource is anything worth naming

A resource is any concept a client needs to address: an order, a user's avatar, a search, a refund, the
*current* exchange rate, a running export job. It is **not** a database table. One table can back
several resources (`/orders`, `/customers/9/orders`), and one resource can join many tables.

| Shape | URI | Methods |
|---|---|---|
| Collection | `/orders` | GET (list), POST (create) |
| Item | `/orders/{id}` | GET, PUT, PATCH, DELETE |
| Sub-resource | `/orders/{id}/items` | the order's line items |
| Singleton | `/users/{id}/profile`, `/me` | GET, PUT, PATCH (no collection) |
| Process / action as noun | `/orders/{id}/cancellation`, `/payments/{id}/refunds` | POST to start, GET to read |
| Job / operation | `/exports/{id}` | GET status (module 4) |

**Verbs belong to HTTP methods, not to paths.** `POST /orders/7/cancel` is common and acceptable when
there is no state worth reading back; `POST /orders/7/cancellations` (a noun) is better when the
cancellation has its own data (reason, refund, who did it). Google's API guide calls non-CRUD actions
"custom methods" and writes them `POST /orders/7:cancel`. Pick one convention per API.

## URI rules (RFC 3986) that bite

* Paths are case-sensitive (`/Orders` and `/orders` differ). Use lowercase.
* Reserved characters in IDs must be percent-encoded: an ID `a/b` becomes `a%2Fb`, and many proxies
  decode `%2F` and break routing. Prefer IDs from a safe alphabet.
* Trailing slash: `/orders` and `/orders/` are different URIs. Pick one and redirect (308) the other.
* Do not put secrets or PII in URIs: they end up in logs, browser history and `Referer` headers.
* IDs: opaque, non-sequential IDs (UUIDv7, prefixed IDs like Stripe's `ch_...`) avoid leaking counts
  and resist enumeration; they do not replace authorization (module 9).

```python run
from urllib.parse import quote, unquote

ids = ["42", "a/b", "café", "x y", "order#1"]
for i in ids:
    print(f"{i!r:10} -> /items/{quote(i, safe='')}")

# A router that decodes before splitting breaks on encoded slashes:
raw = "/items/" + quote("a/b", safe="")
print("split after decode:", unquote(raw).split("/"))
print("split then decode :", [unquote(p) for p in raw.split("/")])
```

Always split the raw path first, then decode each segment.

## Stable URIs

A URI is a promise. Avoid encoding things that change: `/teams/platform/members` breaks when the team
is renamed; `/teams/t_8f2/members` does not. Implementation details (`/api/v1/getUsers.php`, database
names) also leak into the contract forever.

## Exercise: design the URIs

Write `route(intent)` returning `"METHOD /path"` for a library domain (books, members, loans). Use
plural nouns, ids as `{id}`, and a `returns` sub-resource for returning a loan.

```python exercise id=design
def route(intent: str) -> str:
    table = {
        # TODO
    }
    return table.get(intent, "?")

for intent in ["list books", "add a book", "get one book", "update part of a member",
               "a member's loans", "borrow a book (create a loan)", "return a loan", "remove a book"]:
    print(route(intent))
```

```text expect id=design
GET /books
POST /books
GET /books/{id}
PATCH /members/{id}
GET /members/{id}/loans
POST /loans
POST /loans/{id}/returns
DELETE /books/{id}
```

```python solution id=design
def route(intent: str) -> str:
    table = {
        "list books": "GET /books",
        "add a book": "POST /books",
        "get one book": "GET /books/{id}",
        "update part of a member": "PATCH /members/{id}",
        "a member's loans": "GET /members/{id}/loans",
        "borrow a book (create a loan)": "POST /loans",
        "return a loan": "POST /loans/{id}/returns",
        "remove a book": "DELETE /books/{id}",
    }
    return table.get(intent, "?")

for intent in ["list books", "add a book", "get one book", "update part of a member",
               "a member's loans", "borrow a book (create a loan)", "return a loan", "remove a book"]:
    print(route(intent))
```

Note "borrow" became the creation of a **loan** resource: finding the hidden noun is the key modelling move.

## Interview check

**Q: Is a resource the same as a database table?**
> No. Resources are the client's view of the domain. One table may back several resources, one resource may aggregate several tables, and processes (refunds, exports) are resources with no table of their own until you add one.

**Q: How do you model an action like "approve" or "cancel"?**
> Prefer a state change (`PATCH {"status": "approved"}`) for simple transitions, or a noun sub-resource (`POST /orders/7/cancellations`) when the action has data, rules or audit trail. If you need RPC-like actions, use one consistent convention (`POST /orders/7:cancel` in Google's style).

**Q: Why avoid sequential integer IDs in public URIs?**
> They leak business volume, invite enumeration and make BOLA bugs easier to exploit. Opaque IDs (UUIDv7, prefixed random IDs) help, but authorization checks are still required on every access.

**Q: Trailing slash: does it matter?**
> Yes, they are different URIs. Choose one canonical form and redirect the other with 308 (keeps the method) or simply reject, so caches and clients do not see duplicates.

**Q: What must never go in a URI?**
> Secrets, tokens, passwords and PII. URIs are logged by servers and proxies, stored in browser history and leaked in `Referer`. Put them in headers or bodies.
