---
title: ETags and conditional requests
description: Validators (strong and weak ETags, Last-Modified), conditional GET with If-None-Match and If-Modified-Since, 304 Not Modified, the RFC 9110 evaluation order, and a FastAPI implementation.
minutes: 16
objectives:
  - Generate strong and weak ETags and compare them correctly
  - Serve 304 Not Modified for conditional GETs
  - Apply the RFC 9110 precedence between conditional headers
---

## Explain it like I'm 10

An ETag is a short label that changes whenever a resource changes. Clients can ask "has it changed since this label?" and, if not, the server replies "no change" without sending the data again. That saves time and bandwidth.

Think of a library book with an edition number on the spine. You already have edition 7 at home. You phone and ask: "Is there anything newer than edition 7?" If not, the librarian says "you already have the latest", and nobody has to post you the book again.

Tiny example: GET /profile returns ETag: "v7" and the data. Later the client sends If-None-Match: "v7". If nothing changed, the server sends 304 Not Modified with an empty body. If it did change, it sends 200 with the new data and ETag: "v8".

Words to know:
- **Validator**: a value used to check whether something changed.
- **ETag**: an entity tag, a version label for a representation.
- **Strong / weak ETag**: exact byte match, versus "meaning is the same".
- **Last-Modified**: the time a resource last changed.
- **Conditional request**: a request that depends on a validator.
- **If-None-Match / If-Modified-Since**: "send only if different" headers.
- **304 Not Modified**: "your copy is still good".

## Validators

A **validator** lets a client ask "has this changed since I fetched it?" without downloading it again.

* `ETag: "v7"` or `ETag: "a1b2c3"`: an opaque tag for the **representation** (so JSON and CSV of the
  same resource have different ETags; so do gzip and identity encodings, strictly).
* **Strong** `"abc"`: byte-for-byte identical. **Weak** `W/"abc"`: semantically equivalent (e.g. same
  data, different whitespace). Nginx turns strong ETags weak when it compresses on the fly.
* `Last-Modified: Wed, 28 Oct 2026 10:00:00 GMT`: one-second resolution, so weaker; use ETags for APIs.

How to compute an ETag: a version column (`"v" + str(row.version)`) is cheapest and exact; a hash of the
serialized body (`sha256(body)`) is generic but costs serialization. Never use something that differs
between replicas (inode numbers, per-instance timestamps).

## Conditional GET

```text
GET /products/42                        -> 200, ETag: "v7", body
GET /products/42  If-None-Match: "v7"   -> 304 Not Modified, ETag: "v7", no body
```

A 304 saves bandwidth and serialization, not the database read (unless your ETag check is cheaper than
the full load, e.g. reading only the version column or a cache entry).

**Comparison**: `If-None-Match` uses **weak** comparison (`W/"x"` matches `"x"`); `If-Match` uses
**strong** comparison (weak tags never match). `*` matches any current representation.

**Precedence** (RFC 9110 section 13.2.2), for a GET: evaluate `If-Match`, else `If-Unmodified-Since`;
then `If-None-Match`, and **only if it is absent**, `If-Modified-Since`.

```python run
import hashlib, json
from fastapi import FastAPI, Request, Response

app = FastAPI()
PRODUCTS = {42: {"id": 42, "name": "Lamp", "price": 3900, "version": 7}}

def etag_for(p):
    return f'"v{p["version"]}"'

def weak_match(header, etag):
    if header.strip() == "*":
        return True
    tags = [t.strip().removeprefix("W/") for t in header.split(",")]
    return etag.removeprefix("W/") in tags

@app.get("/products/{pid}")
async def get_product(pid: int, request: Request, response: Response):
    p = PRODUCTS[pid]
    etag = etag_for(p)
    inm = request.headers.get("if-none-match")
    if inm and weak_match(inm, etag):
        return Response(status_code=304, headers={"ETag": etag, "Cache-Control": "private, no-cache"})
    response.headers["ETag"] = etag
    response.headers["Cache-Control"] = "private, no-cache"       # store, but revalidate every time
    return {k: v for k, v in p.items() if k != "version"}

async def main():
    async with client(app) as c:
        r1 = await c.get("/products/42")
        print(r1.status_code, r1.headers["etag"], r1.json())
        r2 = await c.get("/products/42", headers={"If-None-Match": r1.headers["etag"]})
        print(r2.status_code, repr(r2.text), r2.headers["etag"])
        r3 = await c.get("/products/42", headers={"If-None-Match": 'W/"v6", W/"v7"'})
        print(r3.status_code, "(weak comparison matches)")
        PRODUCTS[42].update(price=4200, version=8)
        r4 = await c.get("/products/42", headers={"If-None-Match": r1.headers["etag"]})
        print(r4.status_code, r4.headers["etag"], r4.json())

asyncio.run(main())

body = json.dumps({"id": 42, "name": "Lamp"}, separators=(",", ":")).encode()
print("content-hash etag:", '"' + hashlib.sha256(body).hexdigest()[:16] + '"')
```

Framework support: Spring's `ShallowEtagHeaderFilter` hashes the body (saves bandwidth, not work);
`ResponseEntity.ok().eTag("v7")` with `request.checkNotModified(etag)` lets you skip the work. In Express,
`res.set('ETag', ...)` plus `req.fresh` handles the comparison (Express also auto-generates weak ETags).

## Exercise: evaluate a conditional GET

Implement `conditional_get(etag, last_modified, headers)` returning 304 or 200 following the precedence:
use `If-None-Match` (weak comparison, `*` matches) when present; otherwise `If-Modified-Since`: 304 when
`last_modified <= if_modified_since`. Dates are given as integers (seconds) to keep it simple.

```python exercise id=cget
def conditional_get(etag, last_modified, headers):
    # TODO
    return 200

E, LM = '"v7"', 1000
cases = [{}, {"if-none-match": '"v7"'}, {"if-none-match": 'W/"v7"'}, {"if-none-match": '"v6", "v5"'},
         {"if-none-match": "*"}, {"if-modified-since": 1000}, {"if-modified-since": 999},
         {"if-none-match": '"v6"', "if-modified-since": 2000}]
print([conditional_get(E, LM, h) for h in cases])
```

```text expect id=cget
[200, 304, 304, 200, 304, 304, 200, 200]
```

```python solution id=cget
def weak_match(header, etag):
    if header.strip() == "*":
        return True
    tags = [t.strip().removeprefix("W/") for t in header.split(",")]
    return etag.removeprefix("W/") in tags

def conditional_get(etag, last_modified, headers):
    if "if-none-match" in headers:
        return 304 if weak_match(headers["if-none-match"], etag) else 200
    if "if-modified-since" in headers:
        return 304 if last_modified <= headers["if-modified-since"] else 200
    return 200

E, LM = '"v7"', 1000
cases = [{}, {"if-none-match": '"v7"'}, {"if-none-match": 'W/"v7"'}, {"if-none-match": '"v6", "v5"'},
         {"if-none-match": "*"}, {"if-modified-since": 1000}, {"if-modified-since": 999},
         {"if-none-match": '"v6"', "if-modified-since": 2000}]
print([conditional_get(E, LM, h) for h in cases])
```

## Exercise: strong vs weak comparison

RFC 9110 section 8.8.3.2 defines both comparisons with a four-row table. Write `compare(a, b)` returning
`(strong, weak)` booleans: **strong** matches only when neither tag is weak and the opaque parts are equal;
**weak** matches when the opaque parts are equal, whatever the `W/` prefixes.

```python exercise id=etagcmp
def compare(a, b):
    # TODO
    return (False, False)

for a, b in [('W/"1"', 'W/"1"'), ('W/"1"', 'W/"2"'), ('W/"1"', '"1"'), ('"1"', '"1"'), ('"1"', '"2"')]:
    print(a, b, compare(a, b))
```

```text expect id=etagcmp
W/"1" W/"1" (False, True)
W/"1" W/"2" (False, False)
W/"1" "1" (False, True)
"1" "1" (True, True)
"1" "2" (False, False)
```

```python solution id=etagcmp
def opaque(tag):
    return tag[2:] if tag.startswith("W/") else tag

def compare(a, b):
    same = opaque(a) == opaque(b)
    strong = same and not a.startswith("W/") and not b.startswith("W/")
    return (strong, same)

for a, b in [('W/"1"', 'W/"1"'), ('W/"1"', 'W/"2"'), ('W/"1"', '"1"'), ('"1"', '"1"'), ('"1"', '"2"')]:
    print(a, b, compare(a, b))
```

These rows are exactly the RFC's table. They explain two production surprises: a proxy that compresses
on the fly and weakens your ETag silently breaks `If-Match` writes (strong comparison never matches a weak
tag), while `If-None-Match` revalidation keeps working.

The last case of the `cget` exercise is the trap: `If-Modified-Since` alone would give 304, but `If-None-Match` is present and
does not match, so it wins and the answer is 200.

## Interview check

**Q: What is an ETag and how do you generate one?**
> An opaque validator for a specific representation. Generate from a version number or update counter (cheap and exact) or a hash of the serialized body (generic). It must be identical across replicas and change whenever the representation changes.

**Q: Strong vs weak ETags?**
> Strong (`"x"`) promises byte-identical representations and is required for `If-Match` and range requests. Weak (`W/"x"`) promises semantic equivalence and is fine for cache revalidation via `If-None-Match`.

**Q: What does a 304 response contain?**
> No body; it repeats the validators and caching headers (`ETag`, `Cache-Control`, `Expires`, `Vary`) so the client can refresh its stored metadata and reuse the cached body.

**Q: Does an ETag reduce database load?**
> Only if checking it is cheaper than building the response: read just the version, or keep ETags in a cache. Body-hash ETag filters save bandwidth only, because the full response is still generated.

**Q: Both If-None-Match and If-Modified-Since are sent. Which wins?**
> `If-None-Match`. RFC 9110 says a recipient must ignore `If-Modified-Since` when `If-None-Match` is present, because ETags are more precise.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
