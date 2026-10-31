---
title: DDD and bounded contexts
description: Ubiquitous language, entities, aggregates, context maps, and why one Customer class is a trap.
minutes: 15
objectives:
  - Distinguish strategic from tactical DDD
  - Explain aggregates as consistency boundaries
  - Translate models at a context boundary
---

## Strategic DDD

A **bounded context** is a boundary inside which a word has one meaning, the **ubiquitous language**. "Customer" in Sales is a lead with a pipeline stage; in Shipping it is an address; in Billing it is a tax ID. One shared `Customer` class couples all three. Instead each context owns its model and they share an ID.

**Subdomains:** core (your differentiator, build it), supporting (needed, simple), generic (buy it: auth, email).

**Context map relationships:** customer/supplier, conformist, **anti-corruption layer** (ACL, a translator protecting your model from another), open host service with published language, shared kernel, separate ways.

## Tactical DDD

| Term | Meaning |
|---|---|
| Entity | Identity persists over change |
| Value object | Immutable, equal by value (Money) |
| Aggregate | Cluster changed atomically through one root; the transaction boundary |
| Domain event | Immutable fact, past tense: `OrderPlaced` |
| Repository | Collection-like access to aggregates |

Vaughn Vernon's rules: keep aggregates small, reference others by ID, and update one aggregate per transaction, with others eventually consistent.

```python run
class Order:
    def __init__(self, limit):
        self.lines, self.limit = [], limit
    def add(self, sku, cents):
        if sum(c for _, c in self.lines) + cents > self.limit:
            raise ValueError("over limit")
        self.lines.append((sku, cents))

o = Order(1000)
o.add("pen", 600)
try:
    o.add("ink", 500)
except ValueError as e:
    print(e)
print(o.lines)
```

The root protects the invariant: nobody touches `lines` around it in well-formed code.

## Anti-corruption layer in four languages

**TypeScript (Node)**
```ts
const toDomain = (l: LegacyCust): Customer => ({ id: l.CUST_NO, active: l.STAT_CD === "A" });
```
**Java (Spring Boot)**
```java
record Customer(String id, boolean active) {
  static Customer from(LegacyCust l) { return new Customer(l.custNo(), "A".equals(l.statCd())); }
}
```
**Python (FastAPI)**
```python
class Customer(BaseModel):
    id: str; active: bool
def to_domain(l: dict) -> Customer:
    return Customer(id=l["CUST_NO"], active=l["STAT_CD"] == "A")
```
**Go**
```go
func toDomain(l LegacyCust) Customer { return Customer{ID: l.CustNo, Active: l.StatCd == "A"} }
```

```python exercise id=acl
# Translate the legacy record into {"id":..., "active":..., "cents":...}.
# STAT_CD "A" means active. BAL is a string in rupees with 2 decimals.
legacy = {"CUST_NO": "C7", "STAT_CD": "A", "BAL": "12.50"}
def to_domain(l):
    return {}
print(to_domain(legacy))
```
```text expect id=acl
{'id': 'C7', 'active': True, 'cents': 1250}
```
```python solution id=acl
legacy = {"CUST_NO": "C7", "STAT_CD": "A", "BAL": "12.50"}
def to_domain(l):
    return {"id": l["CUST_NO"], "active": l["STAT_CD"] == "A",
            "cents": round(float(l["BAL"]) * 100)}
print(to_domain(legacy))
```

## Interview check

**Q: Bounded context vs microservice?**
> A context is a language and model boundary, a service is a deployment boundary. One context may be one or several services, but one service should not span contexts.

**Q: How big should an aggregate be?**
> As small as its true invariants allow. Large aggregates cause lock contention and big loads.

**Q: Why one aggregate per transaction?**
> It keeps contention low and matches what a service can do once the other aggregate moves elsewhere.

**Q: When do you use an ACL?**
> When integrating a legacy or foreign model you do not control, so its concepts do not leak into yours.

**Q: Domain event vs integration event?**
> Domain events are internal to a context and can change freely. Integration events are a published contract, versioned and stable.
