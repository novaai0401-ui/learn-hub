---
title: Evolution and deprecation
description: Breaking vs non-breaking changes for requests and responses, the tolerant reader, expand/contract, and announcing removal with the Deprecation (RFC 9745) and Sunset (RFC 8594) headers, implemented in FastAPI.
minutes: 16
objectives:
  - Classify a change as breaking or not, for request and response sides
  - Evolve with expand/contract and tolerant readers
  - Emit Deprecation, Sunset and Link headers and return 410 after sunset
---

## Explain it like I'm 10

Evolution means changing an API safely over time. Some changes are harmless to clients, some break them. When something must be removed, you warn clients early with standard headers.

Think of a bus route. Adding a new stop is fine; passengers who do not need it ignore it. Removing a stop people use is breaking. A good bus company puts up notices months ahead: "This stop is going away. Last bus here on 1 March."

Tiny example: adding a new optional field to a response is non-breaking. Renaming "name" to "fullName" is breaking. The safe way is expand and contract: add fullName, keep name, wait for clients to move, then remove name. Responses can carry Deprecation and Sunset headers with the date of removal.

Clients help by being tolerant readers that ignore fields they do not know.

Words to know:
- **Breaking change**: a change that makes existing clients fail.
- **Non-breaking change**: a change old clients can safely ignore.
- **Tolerant reader**: a client that ignores unknown fields.
- **Expand / contract**: add the new thing, move clients, then remove the old.
- **Deprecation**: marking something as going away.
- **Deprecation / Sunset headers**: standard headers announcing deprecation and the removal date.

## What breaks a client

The rule flips depending on direction. For **responses** (server writes, client reads) you may add; for
**requests** (client writes, server reads) you may relax.

| Change | Breaking? |
|---|---|
| Add an optional response field | no (if clients are tolerant readers) |
| Remove or rename a response field | **yes** |
| Change a field's type or format (int to string, date format) | **yes** |
| Add a value to a response enum | often, for strict generated clients; announce it |
| Add an optional request field / query parameter | no |
| Make an optional request field required | **yes** |
| Tighten validation (max length 100 to 50) | **yes** |
| Loosen validation | no |
| Change default sort order, page size, or error codes | **yes** (Hyrum's law) |
| New endpoint | no |
| Change auth requirements or rate limits downward | **yes** in practice |

**Tolerant reader** (Postel's law applied carefully): clients ignore unknown fields and unknown enum
values, and do not depend on field order. Publish this as a client obligation in your docs.

**Expand / contract** for renames: (1) add the new field alongside the old one and write both, (2)
migrate clients, measured by usage telemetry, (3) deprecate the old, (4) remove it in the next major
version or after the sunset date.

## Announcing removal

* `Deprecation` (RFC 9745, 2025): a structured-field date when the resource is or was deprecated:
  `Deprecation: @1767225600` (Unix seconds; this one is 2026-01-01T00:00:00Z).
* `Sunset` (RFC 8594): HTTP-date after which it may stop working: `Sunset: Thu, 31 Dec 2026 23:59:59 GMT`.
* `Link: <https://developer.example.com/deprecations/v1-orders>; rel="deprecation"` for the migration
  guide (and `rel="sunset"` for the sunset policy).
* After the sunset: **410 Gone** with a Problem Details body pointing to the migration guide. Some teams
  do scheduled "brownouts" (fail for an hour) beforehand so unattended clients surface.

```python run
from email.utils import format_datetime
from datetime import datetime, timezone
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

app = FastAPI()
app.state.now = datetime(2026, 6, 1, tzinfo=timezone.utc)        # injectable clock, no real time

DEPRECATED = {
    "/v1/orders": {"deprecated": datetime(2026, 1, 1, tzinfo=timezone.utc),
                   "sunset": datetime(2026, 12, 31, 23, 59, 59, tzinfo=timezone.utc),
                   "link": "https://developer.example.com/deprecations/v1-orders"},
}

@app.middleware("http")
async def deprecation_headers(request: Request, call_next):
    info = DEPRECATED.get(request.url.path)
    if info and app.state.now > info["sunset"]:
        return JSONResponse({"type": "https://example.com/probs/sunset", "title": "This endpoint was removed",
                             "status": 410, "see": info["link"]}, status_code=410, media_type="application/problem+json")
    response = await call_next(request)
    if info:
        response.headers["Deprecation"] = f"@{int(info['deprecated'].timestamp())}"
        response.headers["Sunset"] = format_datetime(info["sunset"], usegmt=True)
        response.headers["Link"] = f'<{info["link"]}>; rel="deprecation"'
    return response

@app.get("/v1/orders")
async def v1_orders():
    return [{"id": "o1", "amount": 100}]

@app.get("/v2/orders")
async def v2_orders():
    return {"data": [{"id": "o1", "amount": {"value": 100, "currency": "EUR"}}], "has_more": False}

async def main():
    async with client(app) as c:
        r = await c.get("/v1/orders")
        print(r.status_code, r.headers["deprecation"], "|", r.headers["sunset"], "|", r.headers["link"])
        print("v2 deprecation header:", (await c.get("/v2/orders")).headers.get("deprecation"))
        app.state.now = datetime(2027, 1, 2, tzinfo=timezone.utc)
        r = await c.get("/v1/orders")
        print(r.status_code, r.json()["title"])

asyncio.run(main())
```

Before deprecating, **measure**: log the API version and client identity (API key, `User-Agent`, OAuth
client id) per endpoint, so you know who is still calling and can contact them.

## Exercise: is this change breaking?

`breaking(change)` gets a dict `{"side": "request"|"response", "kind": ..., ...}`. Return True for
breaking changes using the table above. Kinds: `add_field` (with `required` for requests), `remove_field`,
`rename_field`, `change_type`, `tighten` (request validation tightened), `loosen`, `add_enum_value`
(treat as breaking only on the response side).

```python exercise id=breaking
def breaking(change):
    # TODO
    return False

changes = [
    {"side": "response", "kind": "add_field"},
    {"side": "response", "kind": "remove_field"},
    {"side": "request", "kind": "add_field", "required": False},
    {"side": "request", "kind": "add_field", "required": True},
    {"side": "request", "kind": "tighten"},
    {"side": "request", "kind": "loosen"},
    {"side": "response", "kind": "add_enum_value"},
    {"side": "request", "kind": "add_enum_value"},
    {"side": "response", "kind": "change_type"},
]
print([breaking(c) for c in changes])
```

```text expect id=breaking
[False, True, False, True, True, False, True, False, True]
```

```python solution id=breaking
def breaking(change):
    side, kind = change["side"], change["kind"]
    if kind in ("remove_field", "rename_field", "change_type", "tighten"):
        return True
    if kind == "add_field":
        return side == "request" and change.get("required", False)
    if kind == "add_enum_value":
        return side == "response"
    return False

changes = [
    {"side": "response", "kind": "add_field"},
    {"side": "response", "kind": "remove_field"},
    {"side": "request", "kind": "add_field", "required": False},
    {"side": "request", "kind": "add_field", "required": True},
    {"side": "request", "kind": "tighten"},
    {"side": "request", "kind": "loosen"},
    {"side": "response", "kind": "add_enum_value"},
    {"side": "request", "kind": "add_enum_value"},
    {"side": "response", "kind": "change_type"},
]
print([breaking(c) for c in changes])
```

## Exercise: emit the deprecation fields

Write `lifecycle(deprecated, sunset, link, now)` (all datetimes in UTC) returning `(status, headers)`.
After `sunset`: `(410, {"Link": ...})`. Otherwise `200` with `Deprecation` as an RFC 9745 structured
Date (`@` + integer Unix seconds; it may lie in the future, meaning "will be deprecated"), `Sunset` as an
RFC 8594 IMF-fixdate (`email.utils.format_datetime(dt, usegmt=True)`), and
`Link: <link>; rel="deprecation"`. Before `deprecated` and when `deprecated` is `None` (not planned), send no
`Deprecation` header and no `Sunset` header at all, only `(200, {})`.

```python exercise id=lifecycle
from datetime import datetime, timezone
from email.utils import format_datetime

def lifecycle(deprecated, sunset, link, now):
    # TODO
    return (200, {})

UTC = timezone.utc
dep, sun = datetime(2026, 3, 1, tzinfo=UTC), datetime(2027, 3, 1, tzinfo=UTC)
guide = "https://developer.example.com/migrate/v1"
for now in [datetime(2026, 2, 1, tzinfo=UTC), datetime(2026, 6, 1, tzinfo=UTC), datetime(2027, 3, 2, tzinfo=UTC)]:
    print(lifecycle(dep, sun, guide, now))
print(lifecycle(None, None, guide, datetime(2026, 6, 1, tzinfo=UTC)))
```

```text expect id=lifecycle
(200, {})
(200, {'Deprecation': '@1772323200', 'Sunset': 'Mon, 01 Mar 2027 00:00:00 GMT', 'Link': '<https://developer.example.com/migrate/v1>; rel="deprecation"'})
(410, {'Link': '<https://developer.example.com/migrate/v1>; rel="deprecation"'})
(200, {})
```

```python solution id=lifecycle
from datetime import datetime, timezone
from email.utils import format_datetime

def lifecycle(deprecated, sunset, link, now):
    link_header = f'<{link}>; rel="deprecation"'
    if sunset is not None and now > sunset:
        return (410, {"Link": link_header})
    if deprecated is None or now < deprecated:
        return (200, {})
    return (200, {"Deprecation": f"@{int(deprecated.timestamp())}",
                  "Sunset": format_datetime(sunset, usegmt=True), "Link": link_header})

UTC = timezone.utc
dep, sun = datetime(2026, 3, 1, tzinfo=UTC), datetime(2027, 3, 1, tzinfo=UTC)
guide = "https://developer.example.com/migrate/v1"
for now in [datetime(2026, 2, 1, tzinfo=UTC), datetime(2026, 6, 1, tzinfo=UTC), datetime(2027, 3, 2, tzinfo=UTC)]:
    print(lifecycle(dep, sun, guide, now))
print(lifecycle(None, None, guide, datetime(2026, 6, 1, tzinfo=UTC)))
```

Check the number by hand: 2026-01-01T00:00:00Z is 1767225600; January (31 days) plus February 2026
(28 days) is 59 x 86400 = 5097600 s more, so 1 March 2026 is 1772323200. RFC 9745 deliberately chose a
Unix-seconds structured Date, while Sunset (older, RFC 8594) uses the HTTP-date format: two encodings for
two timestamps, a classic interview "gotcha". (Sending `Deprecation` ahead of the date is also allowed;
this exercise keeps it simple and starts on the day.)

In CI the breaking-change check from the earlier exercise runs on OpenAPI diffs: `oasdiff breaking old.yaml new.yaml` fails the build on breaking
changes (module 11).

## Interview check

**Q: Which changes are non-breaking?**
> Adding endpoints, adding optional request fields or parameters, loosening validation, adding response fields (given tolerant readers). Removing/renaming fields, changing types, tightening validation, making fields required and changing defaults are breaking.

**Q: How do you rename a field without a new version?**
> Expand/contract: add the new field and populate both, migrate clients (track usage), mark the old one deprecated in docs and OpenAPI, and remove it only in a new major version or after a published sunset date.

**Q: What are the Deprecation and Sunset headers?**
> `Deprecation` (RFC 9745) signals that the resource is deprecated (as a structured date, e.g. `@1767225600`); `Sunset` (RFC 8594) gives the HTTP-date after which it may stop responding. Pair them with a `Link rel="deprecation"` to a migration guide; return 410 after the sunset.

**Q: How do you know when it is safe to remove an old version?**
> Per-client usage telemetry (by API key/client id and version). Contact remaining users, run brownouts, and remove when traffic is at an agreed threshold or the contractual date has passed.

**Q: Is adding an enum value breaking?**
> For response enums it can break clients with exhaustive switches or strict generated SDKs. Document "clients must handle unknown values" from day one and announce additions; on the request side it is additive.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
