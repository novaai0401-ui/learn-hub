---
title: Validation design
description: Where to validate (syntax, schema, business rules), 400 vs 422, reporting every field error with JSON Pointers, strictness and unknown fields, and a FastAPI handler that turns Pydantic errors into Problem Details.
minutes: 15
objectives:
  - Layer validation into syntax, schema and business rules
  - Report all field errors at once, addressable by JSON Pointer
  - Decide how strict to be with unknown fields and types
---

## Explain it like I'm 10

Validation means checking that a request makes sense before acting on it. There are layers: is it readable at all, does it have the right shape, and does it follow the business rules? A good API reports every problem at once, clearly.

Think of handing in a school trip form. First: is it even a form, not a crumpled napkin? Second: are all boxes filled in the right way, like a date in the date box? Third: does it follow the rules, like "the trip must be after today"? A kind teacher circles every mistake at once, not one per visit.

Tiny example: a body that is not valid JSON gets 400. A body with "age": "ten" or a missing email gets 422 with a list: /age must be a number, /email is required. An unknown field, like a typo "quantitiy": 3, is often rejected on writes, which catches typos and sneaky extra fields; some APIs ignore unknown fields instead, to make upgrades easier.

Words to know:
- **Validation**: checking input before using it.
- **Syntax**: whether the data can be read at all.
- **Schema**: the expected shape, fields and types.
- **Business rule**: a real-world rule, like stock must be available.
- **400 vs 422**: unreadable request, versus readable but invalid.
- **JSON Pointer**: a path naming a field, like /email.
- **Pydantic**: a Python library FastAPI uses to validate data.

## Three layers

| Layer | Example failure | Typical status |
|---|---|---|
| Syntax | body is not JSON; `Content-Type` wrong | 400 / 415 |
| Schema | `quantity` missing, a string, or negative; `email` not an email | 422 (or 400) |
| Business rules | SKU discontinued; delivery date in the past for this region; insufficient stock | 422 or 409 (state) |

Validate at the **edge** (schema, cheap, before touching anything), then in the **domain** (rules that need
data). Do not trust client-side validation; it is UX, not security.

**Report every error at once**, each addressable. RFC 9457 suggests an `errors` extension; a JSON
Pointer (`#/items/0/quantity`) is unambiguous for nested bodies, a parameter name for query/header issues:

```json
{
  "type": "https://example.com/probs/validation",
  "title": "Your request is not valid.",
  "status": 422,
  "errors": [
    {"pointer": "#/quantity", "code": "greater_than", "detail": "must be greater than 0"},
    {"pointer": "#/items/0/sku", "code": "missing", "detail": "is required"},
    {"parameter": "limit", "code": "less_than_equal", "detail": "must be at most 100"}
  ]
}
```

## Strictness

* **Unknown fields in requests**: reject (`extra="forbid"`) to catch typos like `"quantitiy"` and
  mass-assignment attempts, or ignore for forward compatibility. Public APIs often reject on writes.
* **Type coercion**: `"5"` for an int? Lax parsing is friendly but hides client bugs. Pydantic's strict
  mode refuses it.
* **Limits**: max lengths on every string, max items on every array, max body size. Unbounded input is a
  resource-consumption vulnerability (OWASP API4).
* **Normalise before validating**: Unicode NFC, trimmed whitespace, lower-cased emails.

## FastAPI: Pydantic errors to Problem Details

```python run
from typing import Annotated
from fastapi import FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

app = FastAPI()

class Item(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sku: str = Field(min_length=1, max_length=32)
    quantity: int = Field(gt=0, le=1000)

class Order(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[Item] = Field(min_length=1, max_length=50)
    note: str | None = Field(default=None, max_length=500)

def to_error(e):
    loc = list(e["loc"])
    where = loc.pop(0)                                   # 'body', 'query', 'path', 'header'
    if where == "body":
        return {"pointer": "#/" + "/".join(str(p) for p in loc), "code": e["type"]}
    return {"parameter": str(loc[0]) if loc else where, "code": e["type"]}

@app.exception_handler(RequestValidationError)
async def validation_problem(request: Request, exc: RequestValidationError):
    return JSONResponse({"type": "https://example.com/probs/validation",
                         "title": "Your request is not valid.", "status": 422,
                         "errors": [to_error(e) for e in exc.errors()]},
                        status_code=422, media_type="application/problem+json")

@app.post("/orders", status_code=201)
async def create(order: Order, limit: Annotated[int, Query(le=100)] = 10):
    return {"ok": True, "lines": len(order.items)}

async def main():
    async with client(app) as c:
        bodies = [
            {"items": [{"sku": "A1", "quantity": 2}]},
            {"items": [{"sku": "", "quantity": 0}, {"quantity": 5}], "quantitiy": 3},
            {"items": []},
        ]
        for b in bodies:
            r = await c.post("/orders", json=b)
            print(r.status_code, r.json().get("errors", r.json()))
        r = await c.post("/orders?limit=500", json=bodies[0])
        print(r.status_code, r.json()["errors"])

asyncio.run(main())
```

The `type` values (`greater_than`, `missing`, `extra_forbidden`, `string_too_short`, `too_short`) are
Pydantic's stable error type identifiers; the human `msg` text can change between versions, which is
exactly why clients should branch on codes.

## Exercise: business-rule validation

Schema validation passed; now write `validate_booking(b, today)` returning a list of `(pointer, code)`
for business rules, checking **all** of them:
* `#/check_in` `"in_past"` if `check_in < today`
* `#/check_out` `"before_check_in"` if `check_out <= check_in`
* `#/guests` `"exceeds_capacity"` if `guests > ROOMS[room]["capacity"]`
* `#/room` `"unknown_room"` if the room does not exist (and then skip the capacity check)

Dates are ISO strings, so string comparison works.

```python exercise id=rules
ROOMS = {"r1": {"capacity": 2}, "r2": {"capacity": 4}}

def validate_booking(b, today):
    errors = []
    # TODO
    return errors

today = "2026-10-29"
print(validate_booking({"room": "r1", "check_in": "2026-11-01", "check_out": "2026-11-03", "guests": 2}, today))
print(validate_booking({"room": "r1", "check_in": "2026-10-01", "check_out": "2026-10-01", "guests": 3}, today))
print(validate_booking({"room": "r9", "check_in": "2026-11-01", "check_out": "2026-11-02", "guests": 9}, today))
```

```text expect id=rules
[]
[('#/check_in', 'in_past'), ('#/check_out', 'before_check_in'), ('#/guests', 'exceeds_capacity')]
[('#/room', 'unknown_room')]
```

```python solution id=rules
ROOMS = {"r1": {"capacity": 2}, "r2": {"capacity": 4}}

def validate_booking(b, today):
    errors = []
    if b["check_in"] < today:
        errors.append(("#/check_in", "in_past"))
    if b["check_out"] <= b["check_in"]:
        errors.append(("#/check_out", "before_check_in"))
    room = ROOMS.get(b["room"])
    if room is None:
        errors.append(("#/room", "unknown_room"))
    elif b["guests"] > room["capacity"]:
        errors.append(("#/guests", "exceeds_capacity"))
    return errors

today = "2026-10-29"
print(validate_booking({"room": "r1", "check_in": "2026-11-01", "check_out": "2026-11-03", "guests": 2}, today))
print(validate_booking({"room": "r1", "check_in": "2026-10-01", "check_out": "2026-10-01", "guests": 3}, today))
print(validate_booking({"room": "r9", "check_in": "2026-11-01", "check_out": "2026-11-02", "guests": 9}, today))
```

Note the order of checks determines the order of errors; keep it stable (document order, or sort by pointer).

## Interview check

**Q: 400 or 422 for a validation failure?**
> 400 for malformed syntax (not JSON, wrong content type gives 415). 422 for well-formed content that fails schema or business validation. Many APIs use 400 throughout; either is fine if consistent and the body lists each error precisely.

**Q: Should you return the first error or all of them?**
> All schema errors at once, each with a pointer and a code, so clients (and form UIs) can fix everything in one round trip. Business rules that depend on earlier checks can short-circuit.

**Q: Reject or ignore unknown fields?**
> Rejecting catches typos and mass-assignment attempts and keeps the contract tight; ignoring eases rolling upgrades where newer clients send newer fields. A common rule: reject on writes in public APIs, tolerate on reads (clients must ignore unknown response fields).

**Q: Is client-side validation enough?**
> No. It improves UX but any client can send any request. The server validates everything, including limits on lengths, counts and sizes, which are also a denial-of-service defence.

**Q: Where do validation rules live in a layered service?**
> Shape and range rules in the request schema (Pydantic, Bean Validation, Zod), evaluated at the edge; invariants and rules needing data in the domain layer, raised as domain errors that the edge maps to 422/409. Ideally the schema comes from or feeds the OpenAPI document, so docs and validation agree.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
