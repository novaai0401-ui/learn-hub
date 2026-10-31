---
title: Cells, regions and static stability
description: Cell-based architecture, shuffle sharding, active-active and control-plane independence.
minutes: 14
objectives:
  - Explain cells and the blast radius
  - Compute shuffle-shard overlap
  - Compare multi-region modes
---

## Cell-based architecture

AWS's guidance: a **cell** is a complete, independent instance of the workload, sharing no state with others, serving a subset of traffic chosen by a partition key such as customer ID. Three parts:

* **Cell router:** the "thinnest possible layer", which only routes.
* **Cell:** everything needed to operate alone.
* **Control plane:** provisions cells and migrates customers.

With 10 cells a failure in one leaves 90% unaffected. Deployments go cell by cell, so bad releases and poison requests are contained. Costs: routing, cross-cell operations and migrating customers.

**Shuffle sharding** gives each customer a random combination of nodes rather than one fixed group. A poison customer damages only their combination, and few others share all of it.

## Regions

| Mode | RTO | RPO | Cost |
|---|---|---|---|
| Backup and restore | Hours | Hours | Low |
| Pilot light / warm standby | Minutes | Seconds | Medium |
| Active-active | Near zero | Near zero if data allows | High |

Active-active's hard part is data: writes in two regions conflict, so home each user to a region, or use a globally consistent store and pay latency. **RTO** is how long recovery takes, **RPO** how much data you can lose.

**Static stability:** keep working when the control plane fails, without needing to change anything. Pre-provision capacity rather than planning to launch it in the failure, because control planes are what fail in big events. Data planes should not call control planes at request time.

```python run
from math import comb
n, k = 100, 5
print(comb(n, k))
print(round(1 / comb(n, k), 12))
```

With 100 nodes and shards of 5 there are over 75 million combinations, so two customers rarely share an entire shard.

```python exercise id=cell
# Stable cell routing: cell = crc32(customer) % n, with an override map for migrated customers.
import zlib
overrides = {"acme": 3}
def cell(c, n=4):
    return 0
print(cell("acme"))
print(cell("c1") == zlib.crc32(b"c1") % 4)
```
```text expect id=cell
3
True
```
```python solution id=cell
import zlib
overrides = {"acme": 3}
def cell(c, n=4):
    return overrides.get(c, zlib.crc32(c.encode()) % n)
print(cell("acme"))
print(cell("c1") == zlib.crc32(b"c1") % 4)
```

```python exercise id=blast
# Print the % of customers affected if one cell fails, for 1, 4, 10 and 50 equal cells.
print("TODO")
```
```text expect id=blast
1 100.0
4 25.0
10 10.0
50 2.0
```
```python solution id=blast
for n in (1, 4, 10, 50):
    print(n, round(100 / n, 1))
```

## The cell router

**TypeScript (Node)**
```ts
const cell = overrides[tenant] ?? crc32(tenant) % cells.length;
return proxy(req, cells[cell].url);
```
**Java (Spring Cloud Gateway)**
```java
@Bean GlobalFilter cellRouter(CellMap map) {
  return (ex, chain) -> { var cell = map.forTenant(tenantOf(ex));
    ex.getAttributes().put(GATEWAY_REQUEST_URL_ATTR, cell.uri(ex.getRequest().getURI()));
    return chain.filter(ex); };
}
```
**Python (FastAPI)**
```python
cell = OVERRIDES.get(tenant, zlib.crc32(tenant.encode()) % len(CELLS))
r = await http.request(req.method, f"{CELLS[cell]}/{path}", content=await req.body())
```
**Go**
```go
idx, ok := overrides[tenant]
if !ok { idx = int(crc32.ChecksumIEEE([]byte(tenant))) % len(cells) }
proxies[idx].ServeHTTP(w, r)
```

The router should read a cached map, so it keeps routing when the control plane is down.

## Interview check

**Q: Cell versus bulkhead?**
> A cell applies the bulkhead idea to the whole stack, including data, by a partition key.

**Q: What should the router do?**
> As little as possible. It is shared by all cells, so its logic is the remaining global blast radius.

**Q: What is static stability?**
> Continuing to work during a failure without having to make changes, because capacity and config are already in place.

**Q: Why is active-active hard?**
> Conflicting writes, replication lag, and needing capacity for failover traffic. Regional homing of users avoids most of it.

**Q: Does multi-AZ give multi-region safety?**
> No. It covers a datacenter loss, not regional control-plane failures or bad deploys.
