---
title: Headers and content negotiation
description: The headers every API uses, representation vs resource, proactive negotiation with Accept and q-values, Vary, and 406 vs 415.
minutes: 14
objectives:
  - Group headers by role (representation, request context, response control)
  - Implement Accept negotiation with q-values and specificity
  - Explain why negotiated responses need Vary
---

## Explain it like I'm 10

Headers carry extra information about a request or response, such as what format the data is in. Content negotiation is how a client and server agree on a format, like JSON or a particular language, for the same thing.

Think of a museum painting. The painting itself is the resource. You can get a photo of it, a postcard, or a description in French: each is a representation. You tell the shop which you prefer, "French please, or English if not", and the shop hands you the best match.

Tiny example: the client sends Accept: application/json and the server replies with Content-Type: application/json. If the client says Accept: text/csv but the server only does JSON, it replies 406. If the client sends a body in a format the server cannot read, the server replies 415. A Vary header warns caches that the answer depends on these request headers.

Words to know:
- **Header**: a named piece of extra information in a message.
- **Resource**: the thing being talked about, like order 7.
- **Representation**: one particular form of the resource, like its JSON.
- **Content-Type**: the format of the body being sent.
- **Accept / q-values**: the formats a client wants, with preference weights.
- **Vary**: names the request headers that changed the response.
- **406 / 415**: cannot produce an acceptable format, and cannot read the sent format.

## Resource vs representation

`/users/7` is a **resource**. What travels is a **representation** of its current state: JSON, CSV, a
PDF. Representation metadata travels in headers, so the same URI can serve several formats.

| Role | Headers |
|---|---|
| Representation | `Content-Type`, `Content-Length`, `Content-Encoding`, `Content-Language`, `ETag`, `Last-Modified` |
| Negotiation (request) | `Accept`, `Accept-Encoding`, `Accept-Language` |
| Context (request) | `Host`, `User-Agent`, `Authorization`, `Referer`, `Origin`, `traceparent` |
| Conditionals (request) | `If-Match`, `If-None-Match`, `If-Modified-Since`, `If-Unmodified-Since` |
| Control (response) | `Cache-Control`, `Vary`, `Location`, `Retry-After`, `Allow`, `WWW-Authenticate` |

Custom headers: do not use the `X-` prefix for new ones (RFC 6648 deprecated the convention). Name them
plainly (`Idempotency-Key`, `RateLimit`) and register or document them.

## Proactive negotiation

`Accept: text/csv;q=0.9, application/json;q=0.5, */*;q=0.1` means "CSV preferred, JSON fine, anything
as a last resort". Rules (RFC 9110 section 12.5.1):
* `q` is 0 to 1, default 1. `q=0` means **not acceptable**.
* The **most specific** matching range decides a type's q: `application/json` beats `application/*` beats `*/*`.
* If nothing is acceptable the server may answer **406**, or ignore the header and send its default.
  Many APIs do the latter; be explicit in docs.
* `415 Unsupported Media Type` is the other direction: the request *body's* `Content-Type` is wrong.

```python run
def parse_accept(header):
    ranges = []
    for part in header.split(","):
        bits = [b.strip() for b in part.split(";")]
        mtype, q = bits[0].lower(), 1.0
        for p in bits[1:]:
            if p.startswith("q="):
                q = float(p[2:])
        ranges.append((mtype, q))
    return ranges

def specificity(rng, mtype):
    if rng == mtype: return 3
    if rng.endswith("/*") and mtype.split("/")[0] == rng.split("/")[0]: return 2
    if rng == "*/*": return 1
    return 0

def q_for(mtype, ranges):
    best = (0, 0.0)                                   # (specificity, q)
    for rng, q in ranges:
        s = specificity(rng, mtype)
        if s > best[0]:
            best = (s, q)
    return best[1]

for accept in ["application/json", "text/csv;q=0.9, application/json;q=0.5", "*/*",
               "application/json;q=0, */*"]:
    ranges = parse_accept(accept)
    print(f"{accept!r:45} ->", {t: q_for(t, ranges) for t in ["application/json", "text/csv"]})
```

## Vary

If `/report` returns CSV or JSON depending on `Accept`, a shared cache must not hand the CSV to a JSON
client. `Vary: Accept` tells caches to key on that header too. Same for `Accept-Encoding` (gzip vs br)
and `Accept-Language`. Forgetting `Vary` is a classic CDN bug; adding `Vary: User-Agent` or
`Vary: Authorization` destroys your hit rate. Module 7 covers caches in detail.

## Real frameworks

```python
# FastAPI: explicit negotiation in a handler
@app.get("/report")
def report(request: Request):
    if "text/csv" in request.headers.get("accept", ""):
        return Response(to_csv(rows), media_type="text/csv", headers={"Vary": "Accept"})
    return JSONResponse(rows, headers={"Vary": "Accept"})
```

```java
// Spring: negotiation via produces=, picks a converter from Accept
@GetMapping(value = "/report", produces = {"application/json", "text/csv"})
public List<Row> report() { return service.rows(); }
```

## Exercise: negotiate

Write `negotiate(accept, available)` returning the best available type, or `406` when none has q > 0.
Ties go to the earlier entry in `available` (server preference). Use the helpers above.

```python exercise id=negotiate
def parse_accept(header):
    ranges = []
    for part in header.split(","):
        bits = [b.strip() for b in part.split(";")]
        mtype, q = bits[0].lower(), 1.0
        for p in bits[1:]:
            if p.startswith("q="):
                q = float(p[2:])
        ranges.append((mtype, q))
    return ranges

def specificity(rng, mtype):
    if rng == mtype: return 3
    if rng.endswith("/*") and mtype.split("/")[0] == rng.split("/")[0]: return 2
    if rng == "*/*": return 1
    return 0

def q_for(mtype, ranges):
    best = (0, 0.0)
    for rng, q in ranges:
        s = specificity(rng, mtype)
        if s > best[0]:
            best = (s, q)
    return best[1]

def negotiate(accept, available):
    # TODO
    return 406

avail = ["application/json", "text/csv"]
for a in ["application/json", "text/csv;q=0.9, application/json;q=0.5", "*/*", "application/xml",
          "text/*;q=0.8, application/*;q=0.2", "application/json;q=0, */*"]:
    print(negotiate(a, avail))
```

```text expect id=negotiate
application/json
text/csv
application/json
406
text/csv
text/csv
```

```python solution id=negotiate
def parse_accept(header):
    ranges = []
    for part in header.split(","):
        bits = [b.strip() for b in part.split(";")]
        mtype, q = bits[0].lower(), 1.0
        for p in bits[1:]:
            if p.startswith("q="):
                q = float(p[2:])
        ranges.append((mtype, q))
    return ranges

def specificity(rng, mtype):
    if rng == mtype: return 3
    if rng.endswith("/*") and mtype.split("/")[0] == rng.split("/")[0]: return 2
    if rng == "*/*": return 1
    return 0

def q_for(mtype, ranges):
    best = (0, 0.0)
    for rng, q in ranges:
        s = specificity(rng, mtype)
        if s > best[0]:
            best = (s, q)
    return best[1]

def negotiate(accept, available):
    ranges = parse_accept(accept)
    best, best_q = None, 0.0
    for t in available:
        q = q_for(t, ranges)
        if q > best_q:
            best, best_q = t, q
    return best if best is not None else 406

avail = ["application/json", "text/csv"]
for a in ["application/json", "text/csv;q=0.9, application/json;q=0.5", "*/*", "application/xml",
          "text/*;q=0.8, application/*;q=0.2", "application/json;q=0, */*"]:
    print(negotiate(a, avail))
```

## Interview check

**Q: 406 vs 415?**
> 406: the server cannot produce any representation the client's `Accept` allows (response side). 415: the server does not accept the request body's `Content-Type` (request side).

**Q: How are q-values and wildcards combined?**
> Each available type takes the q of the most specific matching range (exact type over `type/*` over `*/*`). The type with the highest q wins; q=0 excludes it; ties are broken by server preference.

**Q: Why does a negotiated response need `Vary`?**
> Shared caches key on the URL by default. `Vary: Accept` adds the request header to the cache key so a CSV response is not served to a JSON client. Vary on high-cardinality headers (User-Agent, Cookie) kills the hit rate.

**Q: Should you version an API with media types (`application/vnd.acme.v2+json`)?**
> It is the most "RESTful" option (same resource, different representation) and works with negotiation, but it is harder to test in a browser, poorly supported by some tooling and gateways, and invisible in logs. Most public APIs choose URI or header-date versioning (module 6).

**Q: Why is the `X-` prefix discouraged?**
> RFC 6648: when an experimental `X-Foo` header becomes standard you are stuck with two names forever (`X-Forwarded-For` vs `Forwarded`). Give new headers a real name from the start.
