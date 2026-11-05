---
title: Failure stories
description: Cascades, retry storms and what public post-mortems teach.
minutes: 12
objectives:
  - Explain a cascading failure mechanism
  - Link each failure to its pattern
  - Simulate metastable overload
---

## Explain it like I'm 10

Real outages teach lessons that are hard to learn any other way. This lesson looks at common failure patterns, like cascading failures and retry storms, and how to read any public post-mortem to learn from it.

Think of dominoes. One falls and knocks over the next, until the whole line is down. In systems, one slow service makes its callers wait, they run out of workers, their callers wait too, and soon everything is stuck.

Tiny example: a database slows from 10 ms to 2 seconds. Each API server has 100 threads, which quickly all wait on the database. Clients time out and retry twice, so each request becomes three, tripling the traffic. The database slows further. Fixes include timeouts shorter than the caller's, retry budgets, circuit breakers and load shedding.

When reading a post-mortem, ask: what triggered it, why did it spread, why was it not caught sooner, and what changed afterwards?

Words to know:
- **Cascading failure**: one failure causing others in a chain.
- **Retry storm**: retries multiplying load during trouble.
- **Trigger**: the event that starts an incident.
- **Contributing factor**: a condition that made it worse.
- **Post-mortem**: a written review of an incident.
- **Blast radius**: how much of the system was affected.

## Lessons

* **AWS DynamoDB, 2015 (us-east-1):** metadata requests slowed, storage servers retried, retries kept it overloaded. Lesson: backoff and capacity for retries.
* **Knight Capital, 2012:** a server missed a deploy, old code activated, about $440M lost in 45 minutes. Lesson: deployment automation and kill switches.
* **Facebook, October 2021:** a maintenance command took down the backbone, an audit tool's bug let it through, DNS servers then withdrew their BGP routes, and internal tools ran on the same network. Lesson: out-of-band access.
* **AWS Kinesis, November 2020:** adding capacity pushed front-end servers past an OS thread limit, because every server keeps a thread per peer. Lesson: full-mesh per-host state has a hidden limit, and scale-up can be the trigger.
* **Cloudflare, July 2019:** a regex rule pegged CPU globally. Lesson: staged config rollouts; config is code.

**Metastable failure** (Bronson et al., HotOS 2021; Huang et al., OSDI 2022): a system stays in "permanent overload with an ultra-low goodput" after the trigger is gone. The OSDI study found engineer errors in about 45% of triggers and load spikes in about 35%, and retry policy as a sustaining effect in over 50% of incidents. Others are expensive error handling, lock contention and GC. Recovery demands removing the feedback: shed load or stop retries, not just fix the trigger.

```python run
cap, q = 100, 0
for t in range(6):
    new = 200 if t == 1 else 90
    load = new + q
    served = min(load, cap)
    q = int((load - served) * 1.1)
    print(t, load, q)
```

Arrivals of 90 fit capacity, yet after one spike at t=1 the load stays at 200 and the retry queue stays at 110 at every later step: double capacity, with no trigger left. It never drains by itself. That is the stable bad state.

```python exercise id=shed
# Same loop but with shedding: q is capped at 20. Print final q after t=5.
cap, q = 100, 0
print("TODO")
```
```text expect id=shed
0
```
```python solution id=shed
cap, q = 100, 0
for t in range(6):
    new = 200 if t == 1 else 90
    load = new + q
    served = min(load, cap)
    q = min(20, int((load - served) * 1.1))
print(q)
```

Hand check: t=1 load 200, q capped 20; t=2 load 110, q 11; t=3 load 101, q 1; t=4 load 91, q 0; t=5 stays 0.

Load shedding at the door:

**TypeScript (Node)**
```ts
app.use((_q, r, n) => (inflight > MAX ? r.status(503).set("Retry-After", "1").end() : n()));
```
**Java (Spring Boot)**
```yaml
server.tomcat.threads.max: 200
server.tomcat.accept-count: 50
```
**Python (FastAPI)**
```python
if sem.locked(): raise HTTPException(503, headers={"Retry-After": "1"})
```
**Go**
```go
select { case sem <- struct{}{}: defer func() { <-sem }(); next.ServeHTTP(w, r)
default: http.Error(w, "busy", 503) }
```

## Reading any incident

Ask four questions: what was the trigger, what amplified it, what hid it, and what stopped recovery. For the stories above: Kinesis's amplifier was thread count; Facebook's recovery blocker was tooling on the failed network; DynamoDB's was retries.

| Mechanism | Pattern that interrupts it |
|---|---|
| Blocked callers | Timeout, bulkhead |
| Retry feedback | Budget, breaker, shedding |
| Cold cache on restart | Warm-up, coalescing |
| Bad config everywhere at once | Staged rollout, cells |
| Tooling depends on the failed system | Out-of-band control path |

## Interview check

**Q: What is a cascading failure?**
> One failure shifts load or blocks callers, tipping others over.

**Q: Why keep failing after the fix?**
> Metastable retries and cold caches. Shed load and ramp up.

**Q: Thundering herd after a cache flush?**
> Request coalescing, jittered TTLs, warm-up.

**Q: Blameless post-mortem's aim?**
> Fix systems rather than people, so facts surface.

**Q: Your scariest config change practice?**
> Staged rollout with automatic rollback, same as code.
