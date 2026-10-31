---
title: Distributed transactions and eventual consistency
description: Two-phase commit, why it is avoided, CAP, PACELC and consistency models.
minutes: 13
objectives:
  - Walk through 2PC and its blocking failure
  - State CAP and PACELC accurately
  - Name session guarantees
---

## 2PC

A coordinator asks all participants to **prepare** (vote, hold locks, durably log). If all say yes it tells them to **commit**, otherwise abort. Weakness: if the coordinator dies after prepare, participants hold locks and cannot decide. It also needs XA support across all stores; Kafka and many NoSQL stores do not join an XA transaction. Throughput suffers from held locks. Hence sagas. Three-phase commit reduces blocking only under assumptions (no partitions) that real networks break, so nobody ships it; consensus-backed commit (Spanner) is the real answer.

## CAP and PACELC

CAP: during a **partition**, choose consistency or availability. Not "pick 2 of 3". PACELC adds: **else**, in normal operation, trade latency against consistency.

**Eventual consistency:** with no new writes, replicas converge. Staleness needs a bound and a repair path. Session guarantees make it usable: read-your-writes, monotonic reads. A trick: return the new version to the client and read from primary until caught up.

```python run
def two_pc(votes):
    if all(votes.values()):
        return "COMMIT"
    return "ABORT"
print(two_pc({"a": True, "b": True}))
print(two_pc({"a": True, "b": False}))
```

```python exercise id=converge
# Last-writer-wins: two replicas each hold key -> (version, value). Merge to keep the higher version.
a = {"x": (1, "old"), "y": (3, "ya")}
b = {"x": (2, "new"), "z": (1, "zb")}
print("TODO")
```
```text expect id=converge
{'x': (2, 'new'), 'y': (3, 'ya'), 'z': (1, 'zb')}
```
```python solution id=converge
a = {"x": (1, "old"), "y": (3, "ya")}
b = {"x": (2, "new"), "z": (1, "zb")}
m = dict(a)
for k, v in b.items():
    if k not in m or v[0] > m[k][0]:
        m[k] = v
print(dict(sorted(m.items())))
```

Read-your-writes by version token, a client-side idea:

**TypeScript (Node)**
```ts
const seen = await replica.version(id);
return seen >= minVersion ? replica.get(id) : primary.get(id);
```
**Java (Spring Boot)**
```java
var v = replica.version(id);
return v >= minVersion ? replica.get(id) : primary.get(id);
```
**Python (FastAPI)**
```python
db = replica if await replica.version(id) >= min_version else primary
return await db.get(id)
```
**Go**
```go
if v, _ := replica.Version(ctx, id); v >= minVersion { return replica.Get(ctx, id) }
return primary.Get(ctx, id)
```

## Interview check

**Q: Why avoid 2PC?**
> Blocking on coordinator failure, held locks, limited store support, and coupling availability of all participants.

**Q: Is 2PC ever right?**
> Inside one vendor's system, such as Spanner, which combines it with consensus, or short XA between two databases.

**Q: Define CAP's consistency.**
> Linearisability, not ACID's C.

**Q: A user does not see their just-posted comment?**
> Replica lag. Read-your-writes through primary reads for a short time, or version tokens, or optimistic UI.

**Q: Why is LWW dangerous?**
> Clock skew and silent lost updates. Use versions, CRDTs or domain merge rules for valuable data.
