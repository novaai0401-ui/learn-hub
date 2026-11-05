---
title: BOLA, mass assignment and input validation
description: Exploit and fix broken object level authorization (IDOR) and mass assignment in a FastAPI service, with scoped queries, explicit input/output schemas, 404 vs 403, and tests that prove the fix.
minutes: 18
objectives:
  - Find and fix a BOLA bug with scoped data access
  - Prevent mass assignment and data over-exposure with explicit schemas
  - Write authorization tests that would catch regressions
---

## Explain it like I'm 10

Two of the most common API security bugs are BOLA, where a user can reach another user's data just by changing an ID, and mass assignment, where a user sets fields they should never control. This lesson exploits both and then fixes them.

Think of school lockers. If any key opens any locker as long as you know the number, that is BOLA. Mass assignment is like a form where you are only meant to change your nickname, but you add the line "head teacher: yes" and the office copies it straight in.

Tiny example: Ana requests GET /invoices/43, which is Leo's invoice. The fix: look up invoices only where id = 43 and owner = Ana, and return 404 if not found. If a profile update accepts {"nickname":"A","is_admin":true}, the fix is an input schema that only allows nickname.

Words to know:
- **BOLA / IDOR**: Broken Object Level Authorization, or Insecure Direct Object Reference.
- **Scoped query**: a database lookup limited to the current user's data.
- **Mass assignment**: copying client fields straight onto a stored object.
- **Input / output schema**: explicit lists of fields allowed in and sent out.
- **404 vs 403**: hiding that something exists, versus saying "not allowed".
- **Regression test**: a test that proves a fixed bug stays fixed.

## BOLA / IDOR

Insecure Direct Object Reference: the API trusts the ID in the URL. Authentication passed, the route is
allowed, but nobody checked that **this caller may access this object**.

```python run
from fastapi import FastAPI, Header, HTTPException

app = FastAPI()
INVOICES = {1: {"id": 1, "owner": "alice", "amount": 100, "status": "open", "memo": None},
            2: {"id": 2, "owner": "bob", "amount": 900, "status": "open", "memo": None}}

def current_user(x_user: str = Header()):          # stands in for real token validation
    return x_user

@app.get("/vulnerable/invoices/{iid}")
async def vulnerable(iid: int, x_user: str = Header()):
    return INVOICES[iid]                            # authenticated... and that's all

@app.patch("/vulnerable/invoices/{iid}")
async def vulnerable_patch(iid: int, body: dict, x_user: str = Header()):
    inv = INVOICES[iid]
    if inv["owner"] != x_user:
        raise HTTPException(404)
    inv.update(body)                                # mass assignment: any field, including status/owner
    return inv

async def main():
    async with client(app) as c:
        r = await c.get("/vulnerable/invoices/2", headers={"x-user": "alice"})
        print("alice reads bob's invoice:", r.status_code, r.json())
        r = await c.patch("/vulnerable/invoices/1", headers={"x-user": "alice"},
                          json={"status": "paid", "amount": 0, "owner": "alice"})
        print("alice marks her invoice paid with amount 0:", r.json())

asyncio.run(main())
```

## Fixes

**Scope every query by the principal**, so a missing check fails closed:

```python
# Repository that cannot forget the tenant/owner
async def get_invoice(db, principal, invoice_id):
    row = await db.scalar(select(Invoice).where(Invoice.id == invoice_id, Invoice.account_id == principal.account_id))
    if row is None:
        raise HTTPException(404)                    # same answer for "missing" and "not yours"
    return row
```

* Return **404** (not 403) for objects in other tenants, so attackers cannot enumerate which IDs exist.
  Use 403 when the caller can know the object exists (same team, missing role).
* Random, non-sequential IDs make guessing harder but are **not** authorization.
* Centralise policy (a `can(principal, action, resource)` function, OPA/Cedar/Oso, Postgres row-level
  security) instead of ad-hoc `if` statements.
* Batch and search endpoints need the same scoping (`WHERE account_id = ?` on every list).

**Mass assignment**: bind requests to an explicit **input schema per operation and role**, never to the
persistence model or a raw dict. **Data exposure**: serialise through an explicit **output schema**.

```java
// Spring: DTOs instead of binding the @Entity; Jackson with FAIL_ON_UNKNOWN_PROPERTIES for writes
public record UpdateInvoiceRequest(@Size(max = 200) String memo) {}
```

## Validation as a security control

* Types, ranges, lengths, enums, formats on every field (also limits API4 abuse).
* Reject unknown fields on writes (`extra="forbid"`).
* Parameterised queries for SQL, no string-built shell commands, output encoding for HTML contexts.
* Canonicalise before checking (paths, Unicode, case) so the check and the use see the same value.

## Exercise: fix the service

Implement `GET /invoices/{iid}` and `PATCH /invoices/{iid}` safely: 404 for missing or not-owned
invoices; PATCH accepts only `memo` (max 200 chars), rejects any other field with 422; both respond
through `InvoiceOut` (no `owner`).

```python exercise id=bola
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field

app = FastAPI()
INVOICES = {1: {"id": 1, "owner": "alice", "amount": 100, "status": "open", "memo": None},
            2: {"id": 2, "owner": "bob", "amount": 900, "status": "open", "memo": None}}

class InvoiceOut(BaseModel):
    id: int
    amount: int
    status: str
    memo: str | None

# TODO: InvoiceUpdate model, a scoped lookup, GET and PATCH routes

async def main():
    async with client(app) as c:
        steps = [("GET", 1, "alice", None), ("GET", 2, "alice", None), ("PATCH", 1, "alice", {"memo": "Q3"}),
                 ("PATCH", 1, "alice", {"status": "paid"}), ("PATCH", 1, "bob", {"memo": "x"})]
        for method, iid, user, body in steps:
            r = await c.request(method, f"/invoices/{iid}", headers={"x-user": user}, json=body)
            print(r.status_code, r.json()) if r.status_code == 200 else print(r.status_code)

asyncio.run(main())
```

```text expect id=bola
200 {'id': 1, 'amount': 100, 'status': 'open', 'memo': None}
404
200 {'id': 1, 'amount': 100, 'status': 'open', 'memo': 'Q3'}
422
404
```

```python solution id=bola
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field

app = FastAPI()
INVOICES = {1: {"id": 1, "owner": "alice", "amount": 100, "status": "open", "memo": None},
            2: {"id": 2, "owner": "bob", "amount": 900, "status": "open", "memo": None}}

class InvoiceOut(BaseModel):
    id: int
    amount: int
    status: str
    memo: str | None

class InvoiceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    memo: str | None = Field(default=None, max_length=200)

def owned_invoice(iid: int, user: str):
    inv = INVOICES.get(iid)
    if inv is None or inv["owner"] != user:
        raise HTTPException(404)
    return inv

@app.get("/invoices/{iid}", response_model=InvoiceOut)
async def read(iid: int, x_user: str = Header()):
    return owned_invoice(iid, x_user)

@app.patch("/invoices/{iid}", response_model=InvoiceOut)
async def patch(iid: int, body: InvoiceUpdate, x_user: str = Header()):
    inv = owned_invoice(iid, x_user)
    inv.update(body.model_dump(exclude_unset=True))
    return inv

async def main():
    async with client(app) as c:
        steps = [("GET", 1, "alice", None), ("GET", 2, "alice", None), ("PATCH", 1, "alice", {"memo": "Q3"}),
                 ("PATCH", 1, "alice", {"status": "paid"}), ("PATCH", 1, "bob", {"memo": "x"})]
        for method, iid, user, body in steps:
            r = await c.request(method, f"/invoices/{iid}", headers={"x-user": user}, json=body)
            print(r.status_code, r.json()) if r.status_code == 200 else print(r.status_code)

asyncio.run(main())
```

Note the last step: Bob gets 404 for Alice's invoice even though his body is valid, because FastAPI
validates the body first and then our handler hides the object. If validation ran *after* the ownership
check you would leak nothing either way; just be consistent.

## Interview check

**Q: What is BOLA and how do you prevent it systematically?**
> The API returns or modifies an object identified by a client-supplied ID without checking the caller's right to that object. Prevent it with data access that is always scoped by the principal/tenant (repositories, RLS), a central policy function, and automated tests that try every endpoint with another user's IDs.

**Q: 403 or 404 for another tenant's resource?**
> 404, so the response does not reveal that the ID exists. Use 403 when the caller legitimately knows the resource exists but lacks a permission.

**Q: What is mass assignment?**
> Binding request JSON directly onto a model so clients can set fields they should not (`role`, `status`, `owner_id`, `price`). Fix with per-operation input DTOs/schemas, unknown-field rejection, and field-level authorization.

**Q: Do UUIDs fix IDOR?**
> They make guessing harder but IDs leak (URLs, logs, shared links, other API responses). Authorization must still be enforced on every access.

**Q: How do you test authorization?**
> A matrix of roles x endpoints x ownership in integration tests (user A's token against user B's objects must get 404/403), contract tests for response fields per role, and tooling or DAST that replays requests with swapped identities.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
