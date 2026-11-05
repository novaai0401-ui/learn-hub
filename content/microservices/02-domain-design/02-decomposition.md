---
title: Decomposition strategies
description: By business capability, by subdomain, and measuring a split with change coupling.
minutes: 12
objectives:
  - Compare capability and subdomain decomposition
  - Use change coupling to find seams
  - Avoid entity services
---

## Explain it like I'm 10

Decomposition means deciding how to split a system into services. Good splits follow what the business does, and you can check a split by seeing which pieces of code tend to change together.

Think of dividing a school into departments. You could split by subject: maths, science, art. That works because each department changes its own lessons. Splitting by "everything on floor 2" would be strange: a change to one lesson would need teachers from every floor.

Tiny example: an online shop splits into Catalogue, Ordering, Payments and Shipping, each a business capability. Looking at the last 100 changes, if 40 of them touched both Ordering and Payments together, those two are strongly change-coupled, and the boundary may be in the wrong place.

Words to know:
- **Decomposition**: breaking a system into parts.
- **Business capability**: something the business does, like taking payments.
- **Subdomain**: a part of the business domain, such as core, supporting or generic.
- **Change coupling**: files or services that are often changed together.
- **Boundary**: the line between two services.

## Strategies

* **By business capability:** what the business does (ordering, pricing). Capabilities are stable while org charts change.
* **By subdomain:** DDD contexts, the same idea with more modelling.
* **By volatility:** separate things that change at different rates.
* **Anti-pattern, entity services:** `CustomerService`, `ProductService` as CRUD wrappers. Every use case then calls many of them, creating chatty coupling.

Rule of thumb: things that change together stay together. Git history reveals it: files that keep landing in the same commit are coupled, whatever the diagram claims. Also weigh transaction needs: splitting two things that require atomicity buys you a saga.

```python run
from collections import Counter
from itertools import combinations
commits = [{"order", "price"}, {"order", "price"}, {"order", "user"}, {"mail"}]
pairs = Counter()
for c in commits:
    pairs.update(combinations(sorted(c), 2))
print(pairs.most_common())
```

```python exercise id=coupling
# Print the pairs whose co-change ratio (pair count / commits touching either) is >= 0.5,
# as "a-b 0.67" lines sorted by name.
commits = [{"order", "price"}, {"order", "price"}, {"order", "user"}, {"mail"}]
print("TODO")
```
```text expect id=coupling
order-price 0.67
```
```python solution id=coupling
from collections import Counter
from itertools import combinations
commits = [{"order", "price"}, {"order", "price"}, {"order", "user"}, {"mail"}]
pairs = Counter()
for c in commits:
    pairs.update(combinations(sorted(c), 2))
for (a, b), n in sorted(pairs.items()):
    either = sum(1 for c in commits if a in c or b in c)
    if n / either >= 0.5:
        print(f"{a}-{b} {n / either:.2f}")
```

Check by hand: order and price together in 2 commits, either in 3, 0.67; order and user 1 of 3, 0.33.

A use-case-shaped API, rather than a CRUD one, shows the difference.

**TypeScript (Node)**
```ts
app.post("/orders/:id/cancel", async (req, res) => res.json(await orders.cancel(req.params.id)));
```
**Java (Spring Boot)**
```java
@PostMapping("/orders/{id}/cancel") OrderView cancel(@PathVariable String id) { return orders.cancel(id); }
```
**Python (FastAPI)**
```python
@app.post("/orders/{id}/cancel")
async def cancel(id: str) -> OrderView: return await orders.cancel(id)
```
**Go**
```go
mux.HandleFunc("POST /orders/{id}/cancel", func(w http.ResponseWriter, r *http.Request) {
    json.NewEncoder(w).Encode(orders.Cancel(r.Context(), r.PathValue("id")))
})
```

## Interview check

**Q: How do you find boundaries in an existing monolith?**
> Event storming with domain experts, plus data: change coupling from git, table access by module, and call graphs.

**Q: Why are entity services bad?**
> They split data from behaviour, so one use case spans many services, and every change crosses them.

**Q: Too fine-grained: what are the symptoms?**
> Chatty calls, features needing many coordinated deploys, sagas for what used to be one transaction.

**Q: What should a split optimise for?**
> Independent change: high cohesion within, few and stable interactions between.

**Q: How do you merge services?**
> Merge the code and data with an expand and contract migration, keeping the public API until consumers move. Merging is a healthy move, not a failure.
