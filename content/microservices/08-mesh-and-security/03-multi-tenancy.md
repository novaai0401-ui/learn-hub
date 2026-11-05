---
title: Multi-tenancy and authorisation
description: Silo, pool and bridge isolation, tenant context, noisy neighbours, and authorisation models.
minutes: 13
objectives:
  - Compare tenancy models
  - Enforce tenant isolation in depth
  - Compare RBAC, ABAC and relationship-based authorisation
---

## Explain it like I'm 10

A multi-tenant system serves many customers, called tenants, from shared software. You must keep each tenant's data separate, stop one busy tenant from slowing others, and decide who may do what.

Think of a block of flats. In a "silo" model each family gets its own house. In a "pool" model they share one building but have locked flats. In a "bridge" model they share the front door and stairs, but each family gets its own floor. One very noisy family should not keep everyone else awake.

Tiny example: every request carries tenant_id 7. Every database query adds "where tenant_id = 7", or the database applies row-level security to do it automatically. A per-tenant rate limit stops tenant 9 using all capacity. Authorisation can be by role (admin) or by relationship (owner of this document).

Words to know:
- **Tenant**: one customer organisation using a shared system.
- **Silo / pool / bridge**: a whole stack per tenant, shared rows marked with tenant_id, or a shared app with a separate schema or database per tenant.
- **Tenant context**: the tenant ID carried with each request.
- **Noisy neighbour**: one tenant hurting others' performance.
- **Row-level security**: database rules limiting rows by tenant.
- **RBAC / ReBAC**: role-based and relationship-based authorisation.

## Isolation models

| Model | Data | Isolation | Cost |
|---|---|---|---|
| Silo | Stack per tenant | Strongest | Highest |
| Bridge | Shared app, schema or DB per tenant | Medium | Medium |
| Pool | Shared rows with `tenant_id` | Weakest | Lowest |

Most SaaS products mix them: pool for small customers, silo for regulated ones. Fixes for a **noisy neighbour**: per-tenant rate limits, per-tenant queues or fair scheduling, and moving large tenants to their own shard.

## Enforcing tenant context

Take the tenant from a verified token claim, never from a request parameter. Carry it through the call chain and in message headers. Put a second line of defence in the store, such as Postgres row-level security, so a missing `WHERE` cannot leak data. A tenant ID in every cache key, log and metric (careful: as a metric label it can explode cardinality).

## Authorisation models

* **RBAC:** roles. Simple, and roles multiply.
* **ABAC:** rules over attributes. OPA with Rego is a common engine.
* **ReBAC:** relationships such as "user is an editor of doc", from Google's Zanzibar paper; OpenFGA and SpiceDB implement it.

Enforcement points: gateway for coarse checks, service for object-level. **Broken object level authorisation** is the top item of the OWASP API Security Top 10: checking the user is logged in but not that the object is theirs.

```python run
rows = [("t1", "o1"), ("t2", "o2"), ("t1", "o3")]
def query(tenant):
    return [o for t, o in rows if t == tenant]
print(query("t1"))
print(query("t2"))
```

```python exercise id=fair
# Fair share: capacity 4 per tick, tenants queue requests. Round-robin one request each until full.
# Print the served count per tenant.
q = {"big": 10, "a": 1, "b": 1}
print("TODO")
```
```text expect id=fair
{'big': 2, 'a': 1, 'b': 1}
```
```python solution id=fair
q = {"big": 10, "a": 1, "b": 1}
served = {t: 0 for t in q}
cap = 4
while cap and any(served[t] < q[t] for t in q):
    for t in q:
        if cap and served[t] < q[t]:
            served[t] += 1
            cap -= 1
print(served)
```

Hand check: round one serves one each (3 used), round two only `big` has work, so 2, 1, 1. First-come-first-served would have given `big` all four.

```python exercise id=bola
# Object-level check: allow if the object's tenant matches AND the user owns it or is admin.
docs = {"d1": ("t1", "asha"), "d2": ("t2", "ravi")}
def can(user, tenant, role, doc):
    return True
print(can("asha", "t1", "user", "d1"))
print(can("asha", "t1", "user", "d2"))
print(can("bo", "t1", "admin", "d1"))
```
```text expect id=bola
True
False
True
```
```python solution id=bola
docs = {"d1": ("t1", "asha"), "d2": ("t2", "ravi")}
def can(user, tenant, role, doc):
    t, owner = docs[doc]
    return t == tenant and (owner == user or role == "admin")
print(can("asha", "t1", "user", "d1"))
print(can("asha", "t1", "user", "d2"))
print(can("bo", "t1", "admin", "d1"))
```

## Row-level security and tenant context

```sql
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant ON orders USING (tenant_id = current_setting('app.tenant')::uuid);
-- per transaction: SET LOCAL app.tenant = '...'; owners and BYPASSRLS roles skip policies
```
**TypeScript (Node)**
```ts
await tx.query("SELECT set_config('app.tenant', $1, true)", [claims.tenant]);
```
**Java (Spring Boot)**
```java
var tenant = ((Jwt) auth.getPrincipal()).getClaimAsString("tenant");
jdbc.queryForObject("SELECT set_config('app.tenant', ?, true)", String.class, tenant);
```
**Python (FastAPI)**
```python
await session.execute(text("SELECT set_config('app.tenant', :t, true)"), {"t": claims["tenant"]})
```
**Go**
```go
_, err := tx.Exec(ctx, "SELECT set_config('app.tenant', $1, true)", claims.Tenant)
```

## Interview check

**Q: Where does the tenant ID come from?**
> A verified token claim, never a client-set header or parameter.

**Q: Pool model with a connection pooler: what is the RLS trap?**
> A session-level setting leaks to the next user of that connection. Set it per transaction (`SET LOCAL`, or `set_config` with `true`).

**Q: One tenant uses 80% of capacity. What now?**
> Per-tenant limits now, fair queues, then shard them or give them a silo.

**Q: RBAC or ReBAC?**
> RBAC while permissions follow job roles. ReBAC when sharing is per object, as with documents.

**Q: What is BOLA?**
> Object-level access not checked, so changing an ID in the URL reads another's data. Check ownership in the service on each access.
