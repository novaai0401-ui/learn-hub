---
title: Active-active design
description: Capacity for regional loss, data ownership, conflict handling, and routing.
minutes: 13
objectives:
  - Size regions to survive a loss
  - Choose a multi-region data pattern
  - Estimate failover time
---

## Explain it like I'm 10

Active-active means running your service in two or more regions at the same time, all serving real users. If one region fails, the others keep going. The hard parts are having enough spare capacity and deciding what happens when two regions change the same data.

Think of two ice-cream vans in different parks, both open. If one breaks down, its customers walk to the other, so that van must have enough ice cream for double the crowd. If both vans share one stock list and both sell the last chocolate cone at the same moment, someone must decide who really got it.

Tiny example: three regions each normally run at 60 percent capacity. If one fails, its load spreads to the other two, which would go to 90 percent, still under 100. Each customer's account is "owned" by one region, so writes to that account go there, avoiding conflicts.

Words to know:
- **Region**: a geographic location with its own data centres.
- **Active-active**: all regions serve traffic at once.
- **N+1 capacity**: enough spare to lose one region.
- **Data ownership**: one region is in charge of writes for a given record.
- **Conflict resolution**: deciding which change wins when two collide.
- **Global routing**: sending users to a healthy, nearby region.

Active-active means two or more regions serve live traffic. It is mostly a **data** problem.

**Capacity**: with `R` regions and total load `L`, losing one means each survivor needs `L / (R - 1)`. Two regions must each run at under 50%; three at under 67%. Cold failover into under-provisioned regions is how one regional failure becomes global.

**Data patterns**:

| Pattern | Idea | Trade-off |
|---|---|---|
| Single writer | One region writes, reads local | Writes are slow from afar |
| Partition (home region) | Each user is owned by a region | Simple consistency, needs routing; also aids data residency |
| Multi-writer, last write wins | Any region writes | Silent lost updates |
| CRDTs | Mergeable types | Limited data shapes |
| Consensus | Spanner, CockroachDB | Cross-region write latency |

AWS names the same choices: **write global** (one write Region, for example Aurora Global Database with promotion), **write local** (DynamoDB global tables, last writer wins) and **write partitioned** (a key assigns a home Region). Reads are usually **read local**. DynamoDB also offers a multi-Region strong consistency mode, so check the current options.

Remember the CAP and PACELC trade-off: during a partition choose availability or consistency, and otherwise latency or consistency. The System Design track covers these.

**Routing**: GeoDNS (slow to change), anycast (BGP), or a global load balancer (Cloudflare, AWS Global Accelerator). Add **cell-based architecture** to restrict failure domains inside a region.

**Failover hazards**: thundering herd into the survivor, split-brain on writes, and retries multiplying load. Control them with load shedding and fencing tokens.

```js run
const per = (L, R) => L / (R - 1);
console.log(per(900, 2), per(900, 3));
```

## Exercise: region sizing

```js exercise id=size2
// Return capacity needed per region to survive one loss, and normal utilisation %
// (load per region / capacity, rounded to 1 dp).
function size(load, regions) {
  return ""; // TODO: "450 66.7%"
}
console.log(size(900, 3));
console.log(size(1000, 2));
```

```text expect id=size2
450 66.7%
1000 50.0%
```

```js solution id=size2
function size(load, regions) {
  const cap = load / (regions - 1);
  return `${cap} ${(load / regions / cap * 100).toFixed(1)}%`;
}
console.log(size(900, 3));
console.log(size(1000, 2));
```

## Exercise: failover time

```js exercise id=fail
// Traffic is restored after: detection (checks * interval), plus routing change.
// DNS routing adds ttl; "lb" adds 5 seconds. Return seconds.
function failover(checks, interval, mode, ttl) {
  return 0; // TODO
}
console.log(failover(3, 10, "dns", 60), failover(3, 10, "lb", 60));
```

```text expect id=fail
90 35
```

```js solution id=fail
function failover(checks, interval, mode, ttl) {
  return checks * interval + (mode === "dns" ? ttl : 5);
}
console.log(failover(3, 10, "dns", 60), failover(3, 10, "lb", 60));
```

## Exercise: fencing tokens

```js exercise id=fence
// writes: [token, value]. Storage remembers the highest token seen and rejects anything lower.
function fence(writes) {
  return []; // TODO: value, or "rejected"
}
console.log(fence([[1, "a"], [2, "b"], [1, "stale"], [3, "c"]]).join(" "));
```

```text expect id=fence
a b rejected c
```

```js solution id=fence
function fence(writes) {
  let hi = 0;
  return writes.map(([t, v]) => { if (t < hi) return "rejected"; hi = t; return v; });
}
console.log(fence([[1, "a"], [2, "b"], [1, "stale"], [3, "c"]]).join(" "));
```

## Exercise: survivor load shedding

```js exercise id=shed
// Offered load is load * retryFactor. Return the rounded % the survivor must shed.
function shed(capacity, load, retryFactor) {
  return ""; // TODO
}
console.log(shed(1000, 800, 1), shed(1000, 1000, 1.5), shed(1000, 2000, 1));
```

```text expect id=shed
0% 33% 50%
```

```js solution id=shed
function shed(capacity, load, retryFactor) {
  const offered = load * retryFactor;
  return `${Math.round(Math.max(0, 1 - capacity / offered) * 100)}%`;
}
console.log(shed(1000, 800, 1), shed(1000, 1000, 1.5), shed(1000, 2000, 1));
```

## Interview check

**Q: What's the hardest part of active-active?**
> Data: writes and conflicts. Stateless tiers are easy; choose an ownership or consensus model per dataset.

**Q: Why must regions run at under 50% with two regions?**
> Each must absorb the other's traffic after a failure, and retries push offered load above the steady figure. Autoscaling is a control-plane dependency that may be impaired during the event, and it lags, so statically stable capacity is the honest design. Three regions lift the limit to 67%.

**Q: Last-write-wins: what's wrong?**
> Concurrent updates are silently lost, and clock skew decides the winner.

**Q: What is a cell?**
> An isolated copy of a stack serving a subset of customers, so a bad deploy or poison request hits only that cell.

**Q: Active-active or active-passive?**
> Active-passive is simpler, but its failover is rarely exercised, so it may not work on the day. Active-active proves itself constantly but needs a data design, and there is no failover to run. AWS notes that once you pay for a full second site, most customers use it active/active. Choose per dataset by RTO, RPO and team maturity.
