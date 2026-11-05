---
title: CORS in depth, with preflight
description: The same-origin policy, what CORS relaxes (reading responses, not sending requests), simple vs preflighted requests, every Access-Control header, credentials, caching preflights, common misconfigurations, and a FastAPI CORSMiddleware experiment.
minutes: 18
objectives:
  - Predict when a browser sends a preflight
  - Configure CORS headers correctly, including credentials and Vary
  - Explain why CORS is not an API security control against non-browser clients
---

## Explain it like I'm 10

Browsers stop a web page from one site reading responses from another site, unless that other site says it is okay. CORS is the set of headers a server uses to say "this site may read my answers".

Think of a school rule: pupils from one school cannot read another school's notice board. A visiting pupil can still post a letter to the other school, but cannot read the reply unless the other school writes "Pupils from Hill School may read this". Sometimes, before sending an unusual letter, the browser first asks "may I send this kind of letter?". That first question is the preflight.

Tiny example: a page on app.example.com calls api.example.com. The API replies with Access-Control-Allow-Origin: https://app.example.com, so the browser lets the page read it. Allowing every origin together with cookies is a dangerous mistake.

Where the picture stops working: CORS controls reading responses in browsers; it does not stop requests being sent, and it does not protect against CSRF.

Words to know:
- **Origin**: scheme, host and port, like https://app.example.com.
- **Same-origin policy**: browsers block reading cross-origin responses by default.
- **CORS**: Cross-Origin Resource Sharing, headers that relax that rule.
- **Simple request**: a basic request sent without a preflight.
- **Preflight**: an OPTIONS request asking permission first.
- **Credentials**: cookies or auth data sent with a request.
- **CSRF**: tricking a browser into sending a request the user did not intend.

## What CORS is

The browser's **same-origin policy** stops JavaScript from `https://app.example.com` reading responses
from `https://api.example.com` (different origin = scheme + host + port). **CORS** lets the API opt in:
"responses to this origin may be read". Key facts:
* It is enforced **by browsers only**. curl, servers and attackers' scripts ignore it. It protects
  *users' browsers*, not your API. Authentication and authorization still do the real work.
* A "simple" cross-origin request is **sent** anyway; CORS only decides whether JS can read the response.
  That is why CSRF protection still matters for cookie-authenticated APIs.

## Simple vs preflighted

A request is **simple** (no preflight) when: method is GET, HEAD or POST; only CORS-safelisted headers
(`Accept`, `Accept-Language`, `Content-Language`, `Content-Type`, plus a few others); and `Content-Type`
is `application/x-www-form-urlencoded`, `multipart/form-data` or `text/plain`. Anything else, such as
`PUT`, `DELETE`, `Authorization`, or `Content-Type: application/json`, triggers a **preflight**:

```http
OPTIONS /orders HTTP/1.1
Origin: https://app.example.com
Access-Control-Request-Method: PUT
Access-Control-Request-Headers: authorization, content-type

HTTP/1.1 204 No Content
Access-Control-Allow-Origin: https://app.example.com
Access-Control-Allow-Methods: GET, POST, PUT, DELETE
Access-Control-Allow-Headers: authorization, content-type
Access-Control-Max-Age: 600
Vary: Origin
```

Then the real request goes out, and its response also needs `Access-Control-Allow-Origin` (and
`Access-Control-Expose-Headers: ETag, RateLimit` if JS must read non-safelisted response headers).

| Header | Rule |
|---|---|
| `Access-Control-Allow-Origin` | one origin or `*`. Not a list. Echo a validated origin and add `Vary: Origin` |
| `Access-Control-Allow-Credentials: true` | needed for cookies/HTTP auth; then Allow-Origin **cannot** be `*` (nor can methods/headers be `*`) |
| `Access-Control-Allow-Methods` / `-Headers` | what the actual request may use |
| `Access-Control-Max-Age` | seconds to cache the preflight (browsers cap it: Chromium at 2 hours) |
| `Access-Control-Expose-Headers` | response headers JS may read beyond the safelist |

## Misconfigurations

* Reflecting **any** `Origin` with `Allow-Credentials: true`: any website can read users' data with their
  cookies. Validate against an exact allow-list.
* Regex mistakes: `^https://.*example.com$` matches `https://evilexample.com`. Anchor and escape.
* Allowing `null` origin (sandboxed iframes and `file://` send it).
* Forgetting `Vary: Origin` when echoing origins: a CDN caches the header for one origin and serves it to others.
* Requiring auth on `OPTIONS` preflights: browsers never send credentials on preflights, so they fail.

## FastAPI experiment

```python run
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["https://app.example.com"], allow_credentials=True,
                   allow_methods=["GET", "POST", "PUT"], allow_headers=["authorization", "content-type"],
                   expose_headers=["etag"], max_age=600)

@app.put("/orders/{oid}")
async def put_order(oid: int):
    return {"id": oid}

async def main():
    async with client(app) as c:
        pre = {"Origin": "https://app.example.com", "Access-Control-Request-Method": "PUT",
               "Access-Control-Request-Headers": "authorization, content-type"}
        r = await c.options("/orders/1", headers=pre)
        print("preflight ok :", r.status_code, r.headers.get("access-control-allow-origin"),
              r.headers.get("access-control-allow-credentials"), r.headers.get("access-control-max-age"))
        r = await c.options("/orders/1", headers={**pre, "Origin": "https://evil.example"})
        print("evil origin  :", r.status_code, r.text, r.headers.get("access-control-allow-origin"))
        r = await c.options("/orders/1", headers={**pre, "Access-Control-Request-Method": "DELETE"})
        print("DELETE       :", r.status_code, r.text)
        r = await c.put("/orders/1", headers={"Origin": "https://app.example.com"})
        print("actual PUT   :", r.status_code, r.headers.get("access-control-allow-origin"),
              r.headers.get("access-control-expose-headers"), "vary:", r.headers.get("vary"))

asyncio.run(main())
```

Spring: `@CrossOrigin(origins = "https://app.example.com")` or a `CorsConfigurationSource` bean;
Express: the `cors` package with an `origin` allow-list function. Gateways (Kong, API Gateway) can
answer preflights at the edge.

## CSRF: the attack CORS does not stop

If the API authenticates with **cookies** (a BFF session, for example), the browser attaches them to
requests from *any* site. A form on `evil.example` that auto-submits `POST /transfers` with
`Content-Type: application/x-www-form-urlencoded` is a *simple* request: no preflight, it is sent, the
cookie rides along, and the transfer happens. CORS only stops the attacker from *reading* the response.

Defences, layered:
* **`SameSite` cookies**: `SameSite=Lax` (the browser default for cookies without the attribute in
  Chromium) withholds the cookie on cross-site subresource requests and POSTs; `Strict` also on top-level
  navigations. Note "site" (registrable domain) is wider than "origin": `evil.example.com` is same-site with
  `api.example.com`.
* **Check `Origin`** (and `Sec-Fetch-Site`, sent by modern browsers) on every state-changing request
  against an allow-list; reject when it is missing on cookie-authenticated writes.
* **Require a non-simple request**: accept only `application/json` bodies, or require a custom header
  (`X-CSRF-Token`, or just any custom header): that forces a preflight the attacker's origin will fail.
* **Synchronizer or double-submit tokens** for classic form posts.
* Bearer tokens in `Authorization` are not sent automatically, so token-authenticated APIs are not
  CSRF-able (they have the XSS problem instead).

## Exercise: a CSRF guard

Write `csrf_check(method, headers, allowed_origins)` for a cookie-authenticated API, returning `"ok"` or a
rejection reason, in this order: safe methods (`GET`, `HEAD`, `OPTIONS`) -> `"ok"`; requests carrying an
`Authorization` header (not cookie-based) -> `"ok"`; `Sec-Fetch-Site: cross-site` -> `"reject: cross-site"`;
an `Origin` that is present but not allowed -> `"reject: origin"`; no `Origin` at all ->
`"reject: missing origin"`; otherwise `"ok"`. Header names are case-insensitive.

```python exercise id=csrf
def csrf_check(method, headers, allowed_origins):
    # TODO
    return "ok"

ALLOWED = {"https://app.example.com"}
cases = [("GET", {"Origin": "https://evil.example"}),
         ("POST", {"Origin": "https://app.example.com", "Sec-Fetch-Site": "same-site"}),
         ("POST", {"origin": "https://evil.example"}),
         ("POST", {"Sec-Fetch-Site": "cross-site", "Origin": "https://app.example.com"}),
         ("DELETE", {}),
         ("POST", {"Authorization": "Bearer t"}),
         ("PUT", {"Origin": "null"})]
for m, h in cases:
    print(m, csrf_check(m, h, ALLOWED))
```

```text expect id=csrf
GET ok
POST ok
POST reject: origin
POST reject: cross-site
DELETE reject: missing origin
POST ok
PUT reject: origin
```

```python solution id=csrf
def csrf_check(method, headers, allowed_origins):
    h = {k.lower(): v for k, v in headers.items()}
    if method.upper() in ("GET", "HEAD", "OPTIONS"):
        return "ok"
    if "authorization" in h:
        return "ok"
    if h.get("sec-fetch-site") == "cross-site":
        return "reject: cross-site"
    if "origin" in h:
        return "ok" if h["origin"] in allowed_origins else "reject: origin"
    return "reject: missing origin"

ALLOWED = {"https://app.example.com"}
cases = [("GET", {"Origin": "https://evil.example"}),
         ("POST", {"Origin": "https://app.example.com", "Sec-Fetch-Site": "same-site"}),
         ("POST", {"origin": "https://evil.example"}),
         ("POST", {"Sec-Fetch-Site": "cross-site", "Origin": "https://app.example.com"}),
         ("DELETE", {}),
         ("POST", {"Authorization": "Bearer t"}),
         ("PUT", {"Origin": "null"})]
for m, h in cases:
    print(m, csrf_check(m, h, ALLOWED))
```

The fourth case shows why `Sec-Fetch-Site` is checked first: the browser computes it and page script
cannot forge it, whereas an allowed `Origin` paired with `cross-site` means something upstream is wrong.
This only works if GET really is safe (module 1): a state-changing GET bypasses every check here.

## Exercise: will the browser preflight?

Implement `needs_preflight(method, headers)` from the rules above (header names case-insensitive; treat
only `accept`, `accept-language`, `content-language` and `content-type` as safelisted, and `content-type`
only with the three simple values, ignoring parameters like `; charset=utf-8`).

```python exercise id=preflight
def needs_preflight(method, headers):
    # TODO
    return True

cases = [("GET", {}), ("POST", {"Content-Type": "application/json"}), ("POST", {"content-type": "text/plain; charset=utf-8"}),
         ("PUT", {}), ("GET", {"Authorization": "Bearer x"}),
         ("POST", {"Content-Type": "application/x-www-form-urlencoded", "Accept": "*/*"}),
         ("GET", {"Content-Language": "en"}), ("DELETE", {})]
print([needs_preflight(m, h) for m, h in cases])
```

```text expect id=preflight
[False, True, False, True, True, False, False, True]
```

```python solution id=preflight
SIMPLE_METHODS = {"GET", "HEAD", "POST"}
SAFE_HEADERS = {"accept", "accept-language", "content-language", "content-type"}
SIMPLE_TYPES = {"application/x-www-form-urlencoded", "multipart/form-data", "text/plain"}

def needs_preflight(method, headers):
    if method.upper() not in SIMPLE_METHODS:
        return True
    for name, value in headers.items():
        n = name.lower()
        if n not in SAFE_HEADERS:
            return True
        if n == "content-type" and value.split(";")[0].strip().lower() not in SIMPLE_TYPES:
            return True
    return False

cases = [("GET", {}), ("POST", {"Content-Type": "application/json"}), ("POST", {"content-type": "text/plain; charset=utf-8"}),
         ("PUT", {}), ("GET", {"Authorization": "Bearer x"}),
         ("POST", {"Content-Type": "application/x-www-form-urlencoded", "Accept": "*/*"}),
         ("GET", {"Content-Language": "en"}), ("DELETE", {})]
print([needs_preflight(m, h) for m, h in cases])
```

## Interview check

**Q: What problem does CORS solve, and what does it not?**
> It lets a server relax the browser's same-origin policy so specific origins' JavaScript can read its responses. It does not protect the API from non-browser clients and does not stop simple requests from being sent; authN/authZ and CSRF defences are still required.

**Q: When does a browser send a preflight?**
> For non-simple requests: methods other than GET/HEAD/POST, non-safelisted headers (e.g. `Authorization`), or a `Content-Type` other than form-urlencoded, multipart or text/plain (so any JSON POST).

**Q: Why can't you use `Access-Control-Allow-Origin: *` with credentials?**
> The spec forbids it: credentialed responses must name the exact origin. Otherwise any site could read authenticated data. Echo a validated origin from an allow-list and send `Vary: Origin`.

**Q: How do you reduce preflight overhead?**
> `Access-Control-Max-Age` to cache preflights (capped by browsers), serve the frontend and API from the same origin (a reverse proxy or BFF path like `/api`), or answer preflights at the edge.

**Q: A developer "fixes" CORS by reflecting the Origin header. Problem?**
> With credentials allowed, any malicious site can make authenticated requests in the victim's browser and read the responses. Use an exact allow-list; never reflect arbitrary origins or allow `null`.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
