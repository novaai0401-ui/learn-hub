---
title: Database per service
description: Why sharing a schema breaks autonomy, and how to query across services with API composition.
minutes: 12
objectives:
  - Justify private data ownership
  - Compare options from private tables to separate servers
  - Implement API composition
---

## Explain it like I'm 10

In microservices, each service owns its own data, and other services may not read or write that database directly. They must ask through the service's API. Sharing one database quietly ties services together.

Think of each classroom having its own locked cupboard. If any teacher can rearrange any cupboard, nobody can change their shelves without breaking someone else's lesson. So you ask the classroom's teacher: "Could you pass me the glue?"

Tiny example: the Orders service needs a customer's name. Instead of reading the Customers table, it calls GET /customers/7. To show an order page with customer and shipping details, a composer calls Orders, Customers and Shipping, perhaps in parallel, and joins the answers. This is called API composition.

Words to know:
- **Database per service**: each service has private data storage.
- **Shared schema**: several services using the same tables.
- **Autonomy**: the freedom to change your own data structure.
- **API composition**: combining answers from several services.
- **Join**: matching related records together.
- **Encapsulation**: hiding internals behind a clear interface.

## The rule

A service's data is reached only through its API. Otherwise a column rename in one team breaks another team at runtime, and no contract exists to warn anyone.

Levels: private tables by convention, separate schema per service with separate users, separate database server. Separate credentials are what make the rule real. Polyglot persistence follows: choose a store per need.

**What you lose:** joins and ACID across services. **Replacements:** API composition, CQRS read models, sagas.

```python run
orders = [{"id": 1, "user": "u1"}, {"id": 2, "user": "u2"}]
users = {"u1": "Asha"}
def compose():
    out = []
    for o in orders:
        out.append({**o, "name": users.get(o["user"], "unknown")})
    return out
print(compose())
```

Fetch users in one batch, not per order (the N+1 across a network), and decide what a partial failure shows. The `unknown` above is a deliberate degraded response.

**TypeScript (Node)**
```ts
const orders = await ordersApi.list(userId);
const users = await usersApi.batch([...new Set(orders.map(o => o.userId))]);
```
**Java (Spring Boot)**
```java
var orders = ordersClient.list(userId);
var users = usersClient.batch(orders.stream().map(Order::userId).distinct().toList());
```
**Python (FastAPI)**
```python
orders = await orders_api.list(user_id)
users = await users_api.batch({o.user_id for o in orders})
```
**Go**
```go
orders, _ := ordersAPI.List(ctx, userID)
users, _ := usersAPI.Batch(ctx, uniqueUserIDs(orders))
```

```python exercise id=batch
# Count remote calls. Print calls for N+1 and for the batch approach on 3 orders with users u1,u1,u2.
ids = ["u1", "u1", "u2"]
print("TODO")
```
```text expect id=batch
n+1 calls: 4
batch calls: 2
```
```python solution id=batch
ids = ["u1", "u1", "u2"]
print("n+1 calls:", 1 + len(ids))
print("batch calls:", 2)
```

## Interview check

**Q: Reporting needs joins over all services. What now?**
> Stream events or CDC to a warehouse. Never read service databases directly.

**Q: Is sharing a database server allowed?**
> Sharing hardware is a cost choice, sharing schema is coupling. Separate users and schemas, while noting the noisy-neighbour risk.

**Q: Two services need the same data?**
> One owns it and publishes changes, the other keeps a local read copy and accepts staleness.

**Q: Downsides of polyglot persistence?**
> More operational skills, backups and on-call. Default to one or two stores.

**Q: API composition vs CQRS view?**
> Composition is simple and fresh but slow and availability-bound. A view is fast and resilient but stale and needs a pipeline.
