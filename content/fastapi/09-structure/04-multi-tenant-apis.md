---
title: Multi-tenant APIs
description: Resolving and trusting the tenant, isolation models (shared schema, schema per tenant, database per tenant), enforcing tenant scoping in repositories, SQLAlchemy global filters and Postgres row-level security, and noisy-neighbour controls.
minutes: 18
objectives:
  - Resolve the tenant from a trusted source in a dependency and propagate it
  - Choose an isolation model and enforce it so a forgotten filter fails closed
  - Apply per-tenant limits, caching and observability without leaking data
---

## Explain it like I'm 10

A multi-tenant API serves many customer organisations from one system, keeping each one's data separate. You must work out which tenant a request belongs to, trust that safely, and make sure every query is limited to that tenant.

Think of a block of flats with a shared post room. Each letter must go only into the right flat's box. The postman checks the flat number on a trusted label, not a note scribbled by a stranger. And the boxes are built so a letter for flat 3 physically cannot fit into flat 5's slot.

Tiny example: the tenant id comes from the signed token, not a header anyone could change. A repository adds where tenant_id = 7 to every query. Forgetting that filter in one query would leak data, so Postgres row-level security acts as a safety net that fails closed. A noisy tenant gets its own rate limit.

**Words to know**
- **Tenant**: one customer organisation.
- **Shared schema / schema per tenant / database per tenant**: three isolation models.
- **Tenant scoping**: limiting every query to the current tenant.
- **Fail closed**: when something is missing, deny access rather than allow it.
- **Global filter**: a rule applied to every query automatically.
- **Row-level security**: database rules that filter rows per tenant.
- **Noisy neighbour**: one tenant using so much that others suffer.

## Where the tenant comes from, and whether to trust it

| Source | Example | Trust it when |
|---|---|---|
| Token claim | `tid` / `org_id` in a JWT from your IdP | the signature is verified: the best source, the user cannot change it |
| Subdomain | `acme.app.example.com` | `Host` is validated (`TrustedHostMiddleware`), and the user's **membership** in that tenant is checked |
| Path | `/tenants/{tid}/orders` | always check membership: anyone can type another id |
| Gateway header | `X-Tenant-ID` set by the API gateway | the gateway **strips** any client-supplied copy and the service is not reachable around the gateway |

Whatever the source, resolve it **once**, in a dependency, into a small immutable context object, and
make every data-access path require it. Users with several tenants pick one per request (path or
subdomain), and you verify they are a member.

## Isolation models

| Model | How | Pros | Cons |
|---|---|---|---|
| Shared schema ("pool") | `tenant_id` column on every table | cheap, simple migrations, easy cross-tenant analytics | one forgotten `WHERE` leaks data; noisy neighbours share everything |
| Schema per tenant ("bridge") | Postgres schema per tenant, `SET search_path` per transaction | stronger separation, per-tenant restore | migrations run N times; thousands of schemas strain catalogs and tooling |
| Database per tenant ("silo") | engine per tenant, chosen at request time | strongest isolation, per-tenant encryption keys, residency | expensive, connection pools multiply, fleet operations |

Many SaaS products mix them: pooled for small tenants, silo for the regulated or very large ones,
behind the same tenant-resolution dependency.

## Enforcing scope so mistakes fail closed

1. **A tenant-scoped repository**: every method takes or holds the tenant and adds the filter; there
   is no unscoped `get(id)`. Cross-tenant admin queries live in a separate, audited class.
2. **A global ORM filter** as a backstop (SQLAlchemy 2.0):

```python
from sqlalchemy import event
from sqlalchemy.orm import Session, with_loader_criteria

@event.listens_for(Session, "do_orm_execute")
def _tenant_filter(execute_state):
    tenant = execute_state.session.info.get("tenant_id")
    if execute_state.is_select and tenant is not None:
        execute_state.statement = execute_state.statement.options(
            with_loader_criteria(TenantScoped, lambda cls: cls.tenant_id == tenant, include_aliases=True))
```

3. **Postgres row-level security** as the last line, which also covers raw SQL:

```sql
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders FORCE ROW LEVEL SECURITY;          -- applies to the table owner too
CREATE POLICY tenant_isolation ON orders
  USING (tenant_id = current_setting('app.tenant_id')::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id')::uuid);
```

```python
async def get_session(tenant: Annotated[Tenant, Depends(get_tenant)]):
    async with SessionLocal() as s, s.begin():
        # SET LOCAL lasts only for this transaction: essential behind PgBouncer transaction pooling,
        # where a plain SET would leak to the next client that gets this server connection.
        await s.execute(text("SELECT set_config('app.tenant_id', :t, true)"), {"t": str(tenant.id)})
        s.info["tenant_id"] = tenant.id
        yield s
```

The application must connect as a role that does **not** own the tables and is not a superuser (or the
policy is bypassed unless `FORCE` is set; superusers and `BYPASSRLS` roles always bypass). With RLS, a
missing filter returns *no rows*, not someone else's rows.

## Runnable: scoping in the repository vs the forgotten filter

```python run
import sqlite3
from dataclasses import dataclass
from typing import Annotated
from fastapi import Depends, FastAPI, Header, HTTPException

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE orders (id INTEGER PRIMARY KEY, tenant TEXT NOT NULL, total INTEGER);
INSERT INTO orders VALUES (1, 'acme', 100), (2, 'acme', 40), (3, 'globex', 999);
""")
MEMBERS = {"ada": {"acme"}, "hank": {"globex"}, "sam": {"acme", "globex"}}

@dataclass(frozen=True)
class Tenant:
    id: str
    user: str

async def get_tenant(x_user: Annotated[str, Header()], x_tenant: Annotated[str, Header()]) -> Tenant:
    # x_user stands in for the verified JWT subject; the tenant choice is checked against membership
    if x_tenant not in MEMBERS.get(x_user, set()):
        raise HTTPException(403, "not a member of this tenant")
    return Tenant(x_tenant, x_user)

class OrderRepo:
    def __init__(self, tenant: Tenant):
        self.tenant = tenant
    def get(self, oid: int):
        return db.execute("SELECT id, total FROM orders WHERE id = ? AND tenant = ?",
                          (oid, self.tenant.id)).fetchone()
    def list(self):
        return db.execute("SELECT id FROM orders WHERE tenant = ? ORDER BY id", (self.tenant.id,)).fetchall()

async def get_repo(t: Annotated[Tenant, Depends(get_tenant)]) -> OrderRepo:
    return OrderRepo(t)

app = FastAPI()

@app.get("/orders/{oid}")
async def scoped(oid: int, repo: Annotated[OrderRepo, Depends(get_repo)]):
    row = repo.get(oid)
    if row is None:
        raise HTTPException(404, "order not found")          # 404, not 403: don't confirm it exists
    return {"id": row[0], "total": row[1]}

@app.get("/unsafe/orders/{oid}")
async def unsafe(oid: int, t: Annotated[Tenant, Depends(get_tenant)]):
    row = db.execute("SELECT id, total FROM orders WHERE id = ?", (oid,)).fetchone()   # BUG: no tenant
    return {"id": row[0], "total": row[1]}

async def main():
    async with client(app) as c:
        for user, tenant, path in [("ada", "acme", "/orders/1"), ("ada", "acme", "/orders/3"),
                                   ("ada", "globex", "/orders/3"), ("sam", "globex", "/orders/3"),
                                   ("ada", "acme", "/unsafe/orders/3")]:
            r = await c.get(path, headers={"X-User": user, "X-Tenant": tenant})
            print(user, tenant, path, r.status_code, r.json())

asyncio.run(main())
```

Ada can read her tenant's order, gets a 404 for Globex's order, and is refused (403) when she claims to
act in Globex. Sam belongs to both and can switch. The last line is the bug that RLS or a global ORM
filter exists to catch: one hand-written query without the tenant, and Ada sees Globex's 999.

## Noisy neighbours and everything else that needs the tenant

* **Rate limits and quotas per tenant** (and per plan), keyed `rl:{tenant}:{route}` in Redis, so one
  customer's batch job cannot starve the rest.
* **Connection and worker budgets**: in silo mode, cap pool size per tenant engine; in pooled mode,
  consider separate queues or worker pools for very large tenants.
* **Caches, queues, object-storage prefixes and search indexes** all carry the tenant in their keys.
* **Logs and traces** carry the tenant id (a `ContextVar` set by the dependency). **Metrics** do not
  label by tenant id when you have thousands of them (cardinality); label by plan or tier, and keep
  per-tenant usage in logs or a usage table.
* **Background jobs** receive the tenant id explicitly in the payload and re-establish the scope
  (`SET LOCAL`) in the worker; there is no request context there.
* **Tests**: a two-tenant fixture that runs every endpoint as tenant A against tenant B's ids and
  expects 404 or empty lists.

## Exercise: membership-checked tenant resolution

Complete `get_tenant` and `ProjectRepo.list` so that:

* a missing `X-Tenant` header is a 400 `"tenant required"` (make the header optional and check it yourself)
* a user who is not a member of the tenant gets 403 `"not a member of this tenant"`
* `GET /projects` returns only the tenant's project names, sorted

```python exercise id=tenantscope
from typing import Annotated
from fastapi import Depends, FastAPI, Header, HTTPException

PROJECTS = [("acme", "apollo"), ("globex", "hydra"), ("acme", "zeus"), ("globex", "atlas")]
MEMBERS = {"ada": {"acme"}, "sam": {"acme", "globex"}}

async def get_tenant(x_user: Annotated[str, Header()], x_tenant: Annotated[str | None, Header()] = None) -> str:
    # TODO: 400 when missing, 403 when not a member
    return x_tenant

class ProjectRepo:
    def __init__(self, tenant: str):
        self.tenant = tenant
    def list(self) -> list[str]:
        # TODO: only this tenant's projects, sorted
        return [name for _, name in PROJECTS]

async def get_repo(tenant: Annotated[str, Depends(get_tenant)]) -> ProjectRepo:
    return ProjectRepo(tenant)

app = FastAPI()

@app.get("/projects")
async def projects(repo: Annotated[ProjectRepo, Depends(get_repo)]):
    return repo.list()

async def main():
    async with client(app) as c:
        for h in [{"X-User": "ada", "X-Tenant": "acme"}, {"X-User": "ada", "X-Tenant": "globex"},
                  {"X-User": "sam", "X-Tenant": "globex"}, {"X-User": "sam"}]:
            r = await c.get("/projects", headers=h)
            print(r.status_code, r.json())

asyncio.run(main())
```

```text expect id=tenantscope
200 ['apollo', 'zeus']
403 {'detail': 'not a member of this tenant'}
200 ['atlas', 'hydra']
400 {'detail': 'tenant required'}
```

```python solution id=tenantscope
from typing import Annotated
from fastapi import Depends, FastAPI, Header, HTTPException

PROJECTS = [("acme", "apollo"), ("globex", "hydra"), ("acme", "zeus"), ("globex", "atlas")]
MEMBERS = {"ada": {"acme"}, "sam": {"acme", "globex"}}

async def get_tenant(x_user: Annotated[str, Header()], x_tenant: Annotated[str | None, Header()] = None) -> str:
    if not x_tenant:
        raise HTTPException(400, "tenant required")
    if x_tenant not in MEMBERS.get(x_user, set()):
        raise HTTPException(403, "not a member of this tenant")
    return x_tenant

class ProjectRepo:
    def __init__(self, tenant: str):
        self.tenant = tenant
    def list(self) -> list[str]:
        return sorted(name for t, name in PROJECTS if t == self.tenant)

async def get_repo(tenant: Annotated[str, Depends(get_tenant)]) -> ProjectRepo:
    return ProjectRepo(tenant)

app = FastAPI()

@app.get("/projects")
async def projects(repo: Annotated[ProjectRepo, Depends(get_repo)]):
    return repo.list()

async def main():
    async with client(app) as c:
        for h in [{"X-User": "ada", "X-Tenant": "acme"}, {"X-User": "ada", "X-Tenant": "globex"},
                  {"X-User": "sam", "X-Tenant": "globex"}, {"X-User": "sam"}]:
            r = await c.get("/projects", headers=h)
            print(r.status_code, r.json())

asyncio.run(main())
```

## Exercise: per-tenant quotas

Write `Quota(limits)`, where `limits` maps a plan to requests per window. `hit(tenant, plan)` returns
`True` and counts the request while the tenant is under its plan's limit, otherwise `False`. Counts are
per **tenant**, not per plan, so two tenants on the same plan do not share a budget. `reset()` starts a
new window.

```python exercise id=quota
class Quota:
    def __init__(self, limits: dict[str, int]):
        self.limits = limits
        # TODO
    def hit(self, tenant: str, plan: str) -> bool:
        return True
    def reset(self):
        pass

q = Quota({"free": 2, "pro": 4})
calls = [("acme", "pro")] * 5 + [("tiny", "free")] * 3 + [("small", "free")] * 2
print([q.hit(t, p) for t, p in calls])
q.reset()
print(q.hit("tiny", "free"))
```

```text expect id=quota
[True, True, True, True, False, True, True, False, True, True]
True
```

```python solution id=quota
from collections import Counter

class Quota:
    def __init__(self, limits: dict[str, int]):
        self.limits = limits
        self.used = Counter()
    def hit(self, tenant: str, plan: str) -> bool:
        if self.used[tenant] >= self.limits[plan]:
            return False
        self.used[tenant] += 1
        return True
    def reset(self):
        self.used.clear()

q = Quota({"free": 2, "pro": 4})
calls = [("acme", "pro")] * 5 + [("tiny", "free")] * 3 + [("small", "free")] * 2
print([q.hit(t, p) for t, p in calls])
q.reset()
print(q.hit("tiny", "free"))
```

## Interview check

**Q: How do you resolve the tenant in a FastAPI request?**
> In a dependency, from a trusted source: ideally a verified token claim; a subdomain or path only together with a membership check; a gateway header only if the gateway strips client copies and the service cannot be reached around it. The dependency returns an immutable tenant context that repositories, caches, logs and the DB session all receive.

**Q: Shared schema, schema per tenant or database per tenant?**
> Shared schema is cheapest and simplest to migrate, but isolation depends on every query being scoped, so back it with RLS. Schema per tenant adds separation at the cost of N-times migrations and catalog bloat. Database per tenant gives the strongest isolation, residency and per-tenant keys, at high operational cost and with connection pools multiplied. Choose by compliance, tenant size distribution and noisy-neighbour risk; mixing models is common.

**Q: How does Postgres RLS work with FastAPI and SQLAlchemy?**
> Enable and force RLS on tenant tables with a policy comparing `tenant_id` to `current_setting('app.tenant_id')`. In the session dependency, after `BEGIN`, run `set_config('app.tenant_id', :t, true)` (transaction-local, safe with PgBouncer transaction pooling). The app connects as a non-owner role without `BYPASSRLS`. A forgotten filter then returns nothing instead of another tenant's rows.

**Q: Which parts of the system besides SQL need the tenant?**
> Cache keys, rate limits and quotas, queue messages and the workers that consume them, object storage prefixes, search indexes, logs and traces, and exports. Metrics should label by plan or tier rather than tenant id to keep cardinality bounded.

**Q: How do you test tenant isolation?**
> A fixture with two tenants and users, and a parameterised test that calls every resource endpoint as tenant A with tenant B's ids, expecting 404 or empty results, plus checks that list endpoints never return foreign rows. Run it for every new endpoint (a contract in CI), and add a DB-level test that RLS blocks a raw unscoped query.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
