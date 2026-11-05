---
title: Scopes, roles and API keys
description: OAuth2 scopes with Security and SecurityScopes, roles vs scopes vs resource ownership, API-key auth for service clients with hashed keys, and HTTPBearer.
minutes: 16
objectives:
  - Enforce per-endpoint scopes from a JWT with SecurityScopes
  - Separate authentication, coarse authorization and object-level checks
  - Implement API-key authentication safely
---

## Explain it like I'm 10

Knowing who someone is does not tell you what they may do. Scopes are named permissions in a token, like "read books". Roles, scopes and ownership are different checks. API keys let other services, not people, call your API.

Think of a library card with stickers: "may borrow", "may use computers". That is scopes. Being a "teacher" is a role that might come with many stickers. Ownership is "you can only renew your own loans". An API key is a staff badge given to the delivery van.

Tiny example: POST /items requires scope items:write. Ada's token has only items:read, so she gets 403. Bo's token has items:write, so he may create items. Ada asks for order 2, which belongs to Bo, and the ownership check answers 404, so she cannot even tell it exists. A billing service sends an X-API-Key header, and the server compares a hash of it with the stored hash.

**Words to know**
- **Scope**: a named permission granted to a token.
- **Security / SecurityScopes**: FastAPI tools for declaring and reading required scopes.
- **Role**: a group label, like admin, that implies permissions.
- **Resource ownership**: whether the user owns the thing being changed.
- **API key**: a secret string identifying a client service.
- **HTTPBearer**: a helper reading a bearer token from the header.
- **403**: authenticated but not allowed.

## Scopes in FastAPI

`Security(dep, scopes=[...])` is `Depends` plus a list of required scopes. A dependency that declares a
`SecurityScopes` parameter receives the **union** of scopes required by everything above it in the
graph, so one `get_current_user` can enforce whatever each endpoint asks for. The scopes also show up
in OpenAPI.

A hidden setup in this lesson provides `make_token(sub, scopes)` and `read_token(token)` (the HS256
code from the previous lesson, with a fixed clock).

```python run
from typing import Annotated
from fastapi import FastAPI, HTTPException, Security
from fastapi.security import OAuth2PasswordBearer, SecurityScopes

oauth2 = OAuth2PasswordBearer(tokenUrl="token", scopes={"items:read": "Read items", "items:write": "Modify items"})
app = FastAPI()

async def current_user(security_scopes: SecurityScopes, token: Annotated[str, Security(oauth2)]):
    auth = f'Bearer scope="{security_scopes.scope_str}"' if security_scopes.scopes else "Bearer"
    claims = read_token(token)
    if claims is None:
        raise HTTPException(401, "Invalid token", headers={"WWW-Authenticate": auth})
    granted = set(claims.get("scope", "").split())
    missing = [s for s in security_scopes.scopes if s not in granted]
    if missing:
        raise HTTPException(403, f"Missing scopes: {missing}", headers={"WWW-Authenticate": auth})
    return claims["sub"]

@app.get("/items")
async def list_items(user: Annotated[str, Security(current_user, scopes=["items:read"])]):
    return {"user": user, "items": ["lamp"]}

@app.post("/items")
async def create_item(user: Annotated[str, Security(current_user, scopes=["items:read", "items:write"])]):
    return {"created_by": user}

async def main():
    reader = make_token("ada", ["items:read"])
    writer = make_token("bo", ["items:read", "items:write"])
    async with client(app) as c:
        for m, tok in [("GET", reader), ("POST", reader), ("POST", writer), ("GET", "garbage")]:
            r = await c.request(m, "/items", headers={"Authorization": f"Bearer {tok}"})
            print(m, r.status_code, r.json(), r.headers.get("www-authenticate"))

asyncio.run(main())
```

401 means "who are you?" (a bad or missing token, and the client should re-authenticate). 403 means "I
know you, and you may not" (the client should not retry with the same token).

## Scopes, roles and ownership are different checks

| Layer | Question | Where |
|---|---|---|
| Authentication | Is the token valid, and who is it? | `get_current_user` |
| Scopes | What may this **token / client** do? (delegated, consented) | `Security(..., scopes=)` |
| Roles / permissions | What may this **user** do? | a `require_role` / `require_permission` dependency |
| Object-level (ownership, tenant) | May this user act on **this record**? | the service or query: `WHERE owner_id = :uid` |

The last row is the OWASP API Top 10 #1, **Broken Object Level Authorization**. A valid token with
`orders:read` must still not read other users' orders. Enforce it in the query (`WHERE tenant_id = ...`), not
by fetching the row and then checking.

## API keys for service clients

```python run
import hashlib, hmac
from typing import Annotated
from fastapi import FastAPI, Depends, HTTPException, Security
from fastapi.security import APIKeyHeader

api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)

def digest(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()   # keys are high-entropy random: a fast hash is fine

# store only hashes, plus metadata. The prefix lets you find and display the key without the secret.
KEYS = {digest("sk_live_9f8e7d6c5b4a"): {"client": "billing-svc", "scopes": {"invoices:read"}}}

async def api_client(key: Annotated[str | None, Security(api_key_header)]):
    if not key:
        raise HTTPException(401, "API key required")
    record = None
    for stored, meta in KEYS.items():
        if hmac.compare_digest(stored, digest(key)):
            record = meta
    if record is None:
        raise HTTPException(401, "Invalid API key")
    return record

app = FastAPI()

@app.get("/invoices")
async def invoices(c: Annotated[dict, Depends(api_client)]):
    return {"client": c["client"]}

async def main():
    async with client(app) as cl:
        for h in [{}, {"X-API-Key": "wrong"}, {"X-API-Key": "sk_live_9f8e7d6c5b4a"}]:
            r = await cl.get("/invoices", headers=h)
            print(r.status_code, r.json())

asyncio.run(main())
```

* `auto_error=False` lets you produce your own status and message. The built-in errors for missing
  credentials changed in **0.122.0**: before it, `HTTPBearer`, `HTTPDigest` and the `APIKeyHeader`/`APIKeyQuery`/
  `APIKeyCookie` classes answered a missing credential with **403**; from 0.122.0 they answer **401** (the
  correct code). `OAuth2PasswordBearer` already returned 401. The browser runtime here is 0.115.6, so it
  still gives 403. Pin the behaviour with `auto_error=False` and your own check rather than the version.
* Hash API keys at rest (SHA-256 is fine for random keys; passwords need a slow hash). Show only a
  prefix (`sk_live_9f8e…`), support several active keys per client for rotation, and record `last_used_at`.
* For service-to-service traffic inside a cluster, prefer mTLS (a service mesh) or OAuth2 client
  credentials with short-lived tokens over static keys.

`HTTPBearer()` is the generic alternative to `OAuth2PasswordBearer` when there is no password flow
(for example tokens from an external IdP). It returns `HTTPAuthorizationCredentials(scheme, credentials)`.

## Exercise: object-level authorization

Implement `get_order` so that:
* a user can read only their own orders, and others' orders return **404**, not 403, to avoid revealing that they exist
* a user with role `"support"` can read any order
* a missing order returns 404

The user comes from the `X-User` header in the form `name:role`, which is a stand-in for the JWT.

```python exercise id=bola
from typing import Annotated
from fastapi import FastAPI, Depends, Header, HTTPException

ORDERS = {1: {"id": 1, "owner": "ada"}, 2: {"id": 2, "owner": "bo"}}
app = FastAPI()

async def current_user(x_user: Annotated[str, Header()]) -> dict:
    name, role = x_user.split(":")
    return {"name": name, "role": role}

@app.get("/orders/{oid}")
async def get_order(oid: int, user: Annotated[dict, Depends(current_user)]):
    # TODO: enforce ownership / support role
    return ORDERS[oid]

async def main():
    async with client(app) as c:
        for u, oid in [("ada:customer", 1), ("ada:customer", 2), ("sam:support", 2), ("sam:support", 9)]:
            try:
                r = await c.get(f"/orders/{oid}", headers={"X-User": u})
                print(u, oid, r.status_code, r.json())
            except KeyError:
                print(u, oid, "crashed")

asyncio.run(main())
```

```text expect id=bola
ada:customer 1 200 {'id': 1, 'owner': 'ada'}
ada:customer 2 404 {'detail': 'Order not found'}
sam:support 2 200 {'id': 2, 'owner': 'bo'}
sam:support 9 404 {'detail': 'Order not found'}
```

```python solution id=bola
from typing import Annotated
from fastapi import FastAPI, Depends, Header, HTTPException

ORDERS = {1: {"id": 1, "owner": "ada"}, 2: {"id": 2, "owner": "bo"}}
app = FastAPI()

async def current_user(x_user: Annotated[str, Header()]) -> dict:
    name, role = x_user.split(":")
    return {"name": name, "role": role}

@app.get("/orders/{oid}")
async def get_order(oid: int, user: Annotated[dict, Depends(current_user)]):
    order = ORDERS.get(oid)
    # in SQL: WHERE id = :oid AND (owner = :me OR :is_support)
    if order is None or (user["role"] != "support" and order["owner"] != user["name"]):
        raise HTTPException(404, "Order not found")
    return order

async def main():
    async with client(app) as c:
        for u, oid in [("ada:customer", 1), ("ada:customer", 2), ("sam:support", 2), ("sam:support", 9)]:
            try:
                r = await c.get(f"/orders/{oid}", headers={"X-User": u})
                print(u, oid, r.status_code, r.json())
            except KeyError:
                print(u, oid, "crashed")

asyncio.run(main())
```

## Interview check

**Q: How do scopes work in FastAPI?**
> Declare scopes on the security scheme for OpenAPI, then require them with `Security(dep, scopes=[...])` on endpoints or routers. The user dependency takes `SecurityScopes`, which aggregates every required scope in the graph, and compares them with the token's `scope` claim, raising 403 with a `WWW-Authenticate` header listing the needed scopes.

**Q: 401 vs 403?**
> 401 means unauthenticated: the credentials are missing or invalid, a `WWW-Authenticate` header is expected, and the client should log in again. 403 means authenticated but not allowed. For resources the user must not know exist, return 404.

**Q: What is BOLA and how do you prevent it in FastAPI?**
> Broken Object Level Authorization: accessing another user's object by changing an id. Prevent it by scoping every query by owner or tenant (in a repository or a base query), testing it explicitly, and preferring 404 for foreign objects. Endpoint-level scope checks do not catch it.

**Q: How do you store and rotate API keys?**
> Generate high-entropy random keys with an identifiable prefix, show them once, and store only a SHA-256 hash with metadata (client, scopes, created and last-used times). Allow several active keys per client so they can rotate without downtime, and revoke by deleting the hash.

**Q: Your platform has an IdP (Keycloak / Entra ID). What changes in FastAPI?**
> FastAPI only verifies: use `HTTPBearer` or `OAuth2AuthorizationCodeBearer`, fetch and cache the JWKS, verify RS256 signatures with the matching `kid`, and check `iss`, `aud`, `exp` and scopes or roles from the IdP's claims. Login, MFA and refresh live in the IdP, and the SPA uses the authorization-code flow with PKCE.

```python setup
import asyncio, httpx, base64, hashlib, hmac, json

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")

_KEY = b"lesson-secret-key-at-least-32-bytes!"
_NOW = 1_700_000_000

def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()

def make_token(sub: str, scopes: list, ttl: int = 900) -> str:
    h = _b64(b'{"alg":"HS256","typ":"JWT"}')
    p = _b64(json.dumps({"sub": sub, "scope": " ".join(scopes), "exp": _NOW + ttl}).encode())
    s = _b64(hmac.new(_KEY, f"{h}.{p}".encode(), hashlib.sha256).digest())
    return f"{h}.{p}.{s}"

def read_token(token: str):
    try:
        h, p, s = token.split(".")
        good = _b64(hmac.new(_KEY, f"{h}.{p}".encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(good, s):
            return None
        claims = json.loads(base64.urlsafe_b64decode(p + "=" * (-len(p) % 4)))
        return claims if claims["exp"] > _NOW else None
    except Exception:
        return None
```
