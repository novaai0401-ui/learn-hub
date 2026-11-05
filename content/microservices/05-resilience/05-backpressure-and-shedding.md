---
title: Backpressure, load shedding and queues
description: Why bounded queues matter, utilisation and latency, priorities, and adaptive concurrency.
minutes: 13
objectives:
  - Explain why an unbounded queue is a bug
  - Relate utilisation to latency
  - Design priority-based shedding
---

## Explain it like I'm 10

Backpressure is how a busy system tells callers to slow down. Without limits, queues grow without end, and waiting time explodes as a system gets close to full. Bounded queues, priorities and adaptive limits keep things under control.

Think of a supermarket checkout. When only a few shoppers arrive, the queue is short. As the cashier gets close to being busy all the time, the queue suddenly becomes very long, even though only a few more shoppers came. A sign saying "this queue is full, please use another" is backpressure.

Tiny example: if one job takes 1 second, at 50 percent busy a request spends about 2 seconds in the system. At 90 percent it is about 10 seconds. At 99 percent, about 100. A bounded queue of 100 items rejects the 101st immediately rather than letting everyone wait. Adaptive concurrency lowers the allowed parallel calls when latency rises.

Words to know:
- **Backpressure**: a signal for producers to slow down.
- **Bounded queue**: a queue with a maximum length.
- **Utilisation**: how busy a resource is, as a percentage.
- **Queueing delay**: time spent waiting before work starts.
- **Priority**: serving important requests first.
- **Adaptive concurrency**: adjusting allowed parallel work based on measured latency.
- **Load shedding**: rejecting work when overloaded.

## Why it matters

**Backpressure** tells the sender to slow down. **Load shedding** refuses work. Both accept that capacity is finite. An unbounded queue only turns overload into latency, then into memory exhaustion; and work that waits past the client's timeout is pure waste, as the server finishes an answer nobody reads.

Queueing theory explains the cliff. For an M/M/1 queue, the mean time in the system is `service / (1 - utilisation)`. At 50% it is 2× the service time, at 90% it is 10×, at 99% it is 100×. That is why fleets are run well below 100% and why autoscaling on CPU reacts late.

Tools:

* Bounded queues with rejection at the door.
* Drop expired work on dequeue, using the propagated deadline.
* LIFO under overload (serve the newest, which still has a client waiting). Facebook's adaptive LIFO does this.
* **Priority:** shed batch and non-critical before checkout.
* **Adaptive concurrency:** estimate the limit from observed latency, as Netflix's concurrency-limits library and Envoy's adaptive concurrency filter do.
* **Pull-based consumers** have backpressure built in: they fetch when ready.

```python run
for rho in (0.5, 0.8, 0.9, 0.99):
    print(rho, round(1 / (1 - rho), 1))
```

```python exercise id=shed
# Capacity 3. Serve highest priority first (lower number = higher), keeping arrival order within a
# priority. Print served names, then shed names.
reqs = [("batch1", 3), ("pay1", 0), ("view1", 1), ("batch2", 3), ("pay2", 0)]
print("TODO")
```
```text expect id=shed
served ['pay1', 'pay2', 'view1']
shed ['batch1', 'batch2']
```
```python solution id=shed
reqs = [("batch1", 3), ("pay1", 0), ("view1", 1), ("batch2", 3), ("pay2", 0)]
order = sorted(reqs, key=lambda r: r[1])
print("served", [n for n, _ in order[:3]])
print("shed", [n for n, _ in order[3:]])
```

`sorted` is stable, which keeps arrival order within a priority.

```python exercise id=expired
# Queue items are (name, deadline). At time now=10 skip the expired, as serving them is wasted work.
q = [("a", 8), ("b", 12), ("c", 10), ("d", 30)]
now = 10
print("TODO")
```
```text expect id=expired
['b', 'd']
```
```python solution id=expired
q = [("a", 8), ("b", 12), ("c", 10), ("d", 30)]
now = 10
print([n for n, d in q if d > now])
```

## A bounded executor

**TypeScript (Node)**
```ts
if (queue.length >= 100) { res.status(503).set("Retry-After", "1").end(); return; }
queue.push(job);
```
**Java (Spring Boot)**
```java
var pool = new ThreadPoolExecutor(10, 10, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(100),
    new ThreadPoolExecutor.AbortPolicy()); // RejectedExecutionException maps to 503
```
**Python (FastAPI)**
```python
q: asyncio.Queue = asyncio.Queue(maxsize=100)
try:
    q.put_nowait(job)
except asyncio.QueueFull:
    raise HTTPException(503, headers={"Retry-After": "1"})
```
**Go**
```go
select {
case jobs <- job: // buffered channel of size 100
default: http.Error(w, "busy", http.StatusServiceUnavailable)
}
```

## Interview check

**Q: Why is an unbounded queue a bug?**
> It hides overload as latency, then fails by running out of memory, and clients have timed out on the work anyway.

**Q: Rate limit versus load shed?**
> A limit enforces a client's quota whatever the health of the server. Shedding reacts to the server's own overload.

**Q: Why does latency explode near 100% utilisation?**
> Variability queues up: wait grows with `1/(1 - ρ)`. So capacity plans keep headroom.

**Q: Why serve LIFO under overload?**
> FIFO spends capacity on the oldest requests, whose clients may be gone. LIFO keeps some requests fast.

**Q: Autoscaling instead?**
> It helps with sustained load but takes minutes, and it scales a bottleneck database not at all. Shed first, scale behind it.
