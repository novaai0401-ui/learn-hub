---
title: Locks, fencing and leader election
description: Why a distributed lock alone is unsafe, fencing tokens, leases, and reconciliation jobs.
minutes: 13
objectives:
  - Explain why a lease expires under a paused holder
  - Use a fencing token
  - Build a reconciliation job
---

## Explain it like I'm 10

A distributed lock tries to make sure only one worker does a job at a time. But a worker can pause, lose its lock without knowing, and then keep writing. Fencing tokens and conditional writes stop such a stale worker from doing damage.

Think of a "talking stick" in class: only the holder may speak. If the holder falls asleep, the teacher gives a new stick to someone else. When the sleeper wakes, they still think they hold the stick. To stop confusion, each stick has a number, and the board only accepts writing from the highest number seen.

Tiny example: worker A gets lock with token 33, then freezes. The lock lease expires and worker B gets token 34 and writes. A wakes and tries to write with 33. Storage rejects it, because 33 is lower than 34. A regular reconciliation job also checks for and repairs any mismatches.

Words to know:
- **Distributed lock**: a lock shared between many machines.
- **Lease**: a lock that automatically expires after a time.
- **Fencing token**: an increasing number given with each lock.
- **Stale worker**: a worker acting on an expired lock.
- **Leader election**: choosing one node to be in charge.
- **Conditional write**: a write that succeeds only if a condition holds.
- **Reconciliation job**: a process that finds and fixes inconsistencies.

## The problem

A distributed lock is really a **lease**, as a holder can crash. But a holder can also pause (GC, VM freeze), wake after expiry, and write while another holder runs. Timeouts cannot prevent this. Martin Kleppmann's answer: a **fencing token**, a number that rises with each grant. The storage rejects any write with a token lower than the highest it has seen.

Use a lock for efficiency when an occasional double run is harmless. For correctness, rely on the data store: unique constraints, conditional updates, fencing.

**Leader election** uses a consensus store such as etcd or ZooKeeper; Kubernetes offers `Lease` objects. The same zombie problem applies to a deposed leader, and epochs are the fence, as Kafka's leader epoch shows.

## Reconciliation

Eventual consistency needs a repair path. A periodic job compares sources of truth, such as payments and orders, and repairs or flags drift. It catches lost events, bugs and manual edits. Senior systems treat it as a feature, not a hack.

```python run
class Store:
    def __init__(self):
        self.top, self.value = 0, None
    def write(self, token, v):
        if token < self.top:
            return "rejected"
        self.top, self.value = token, v
        return "ok"
s = Store()
print(s.write(34, "a"))
print(s.write(35, "b"))
print(s.write(34, "zombie"))
print(s.value)
```

Holder 34 paused, its lease expired, 35 took over, and the zombie's late write is refused.

```python exercise id=recon
# Compare orders and payments. Print PAID orders with no payment, then payments with no order.
orders = {"o1": "PAID", "o2": "PAID", "o3": "PENDING"}
payments = {"o1": 100, "o4": 50}
print("TODO")
```
```text expect id=recon
paid without payment ['o2']
payment without order ['o4']
```
```python solution id=recon
orders = {"o1": "PAID", "o2": "PAID", "o3": "PENDING"}
payments = {"o1": 100, "o4": 50}
print("paid without payment", [o for o, s in orders.items() if s == "PAID" and o not in payments])
print("payment without order", [p for p in payments if p not in orders])
```

## A conditional write as the guard

**TypeScript (Node, pg)**
```ts
const r = await db.query("UPDATE jobs SET owner=$1, token=$2 WHERE id=$3 AND token<$2", [me, token, id]);
if (r.rowCount === 0) throw new Error("fenced");
```
**Java (Spring Boot, ShedLock for scheduled jobs)**
```java
@Scheduled(cron = "0 */5 * * * *")
@SchedulerLock(name = "reconcile", lockAtMostFor = "4m") // a lease: efficiency only, not correctness
public void reconcile() { ... }
```
**Python (FastAPI, Redis)**
```python
ok = await redis.set("lock:reconcile", me, nx=True, px=30000)  # lease; pair with a fence for safety
```
**Go (etcd concurrency)**
```go
s, _ := concurrency.NewSession(cli, concurrency.WithTTL(10))
e := concurrency.NewElection(s, "/leader/reconcile")
err := e.Campaign(ctx, hostname)
```

## Interview check

**Q: Why is a Redis lock not enough for correctness?**
> A paused holder can outlive its lease, and failover may lose the key. The store must reject stale writers.

**Q: What is a fencing token?**
> A number that increases per grant, checked by the resource, which rejects anything older than it has seen.

**Q: Do you need a lock for a scheduled job on 3 replicas?**
> For efficiency, a lease. And make the job idempotent, so a double run is harmless.

**Q: Why do reconciliation when you have an outbox?**
> Bugs, manual fixes and third parties still cause drift. It is the last line of defence, especially for money.

**Q: What does split brain mean?**
> Two nodes both think they lead. Quorums prevent the election, and fencing limits the damage.
