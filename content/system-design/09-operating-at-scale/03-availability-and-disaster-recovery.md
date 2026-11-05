---
title: Availability patterns and disaster recovery
description: Redundancy, active-passive vs active-active, multi-AZ and multi-region, RPO and RTO, DR strategies and safe deployment.
minutes: 15
objectives:
  - Choose active-passive or active-active and explain failover mechanics
  - Map DR strategies (backup/restore, pilot light, warm standby, multi-site) to RPO/RTO and cost
  - Reduce blast radius with cells, AZ spreading and progressive delivery
---

## Explain it like I'm 10

Availability is keeping a service running even when parts fail. Disaster recovery is the plan for getting back on your feet after something big goes wrong, like losing a whole data centre. The more you spend, the less data you lose and the faster you recover.

Think of a school with a spare classroom. Active-passive is keeping a spare room locked and ready; if a pipe bursts, you move everyone there, which takes a few minutes. Active-active is running lessons in two buildings all the time; if one closes, the other absorbs the kids, but each building must have room for extra. And a fire drill only counts if you actually practise it, just as backups only count if you test restoring them.

Tiny example: backups every hour mean up to 60 minutes of lost data (RPO) and maybe hours to restore (RTO). A warm standby running all the time cuts both to minutes, but costs more.

Words to know:
- **Redundancy**: having spare copies of parts so one failure is survivable.
- **Active-passive / active-active**: one site serves while another waits / all sites serve.
- **Availability zone**: a separate data centre within a region.
- **RPO**: recovery point objective, how much data you may lose.
- **RTO**: recovery time objective, how long until you are back.
- **Pilot light / warm standby**: cheap minimal backup setup / a smaller full copy kept running.
- **Cell**: an independent full copy of the stack serving a subset of users.
- **Canary**: releasing a change to a few users first.

## Redundancy and failover

| | Active-passive | Active-active |
|---|---|---|
| Traffic | primary serves, standby waits | all sites serve |
| Failover | promote standby (minutes), detect + switch DNS/LB | shift traffic away (seconds) |
| Data | usually async replication → RPO > 0 | multi-leader or partitioned ownership; conflicts |
| Cost | standby idle | capacity must absorb a site loss (N+1) |

Spread across failure domains: pods across nodes and **availability zones** (topology spread constraints), databases with a standby in another AZ, and regions for regional disasters.

```yaml
topologySpreadConstraints:
  - maxSkew: 1
    topologyKey: topology.kubernetes.io/zone
    whenUnsatisfiable: DoNotSchedule
    labelSelector: { matchLabels: { app: api } }
```

## RPO and RTO

- **RPO (recovery point objective):** how much data you can lose, in time. Async replication lag or backup interval.
- **RTO (recovery time objective):** how long until service is restored.

| DR strategy (AWS terminology) | RPO | RTO | Cost |
|---|---|---|---|
| Backup and restore | hours | hours to a day | $ |
| Pilot light (data replicated, minimal infra off) | minutes | tens of minutes | $$ |
| Warm standby (scaled-down full stack running) | seconds-minutes | minutes | $$$ |
| Multi-site active-active | near zero | near zero | $$$$ |

Backups only count if **restores are tested**. Keep immutable/offsite copies (ransomware), and practise failovers (game days, chaos engineering).

```js run
// Estimate RPO/RTO for a failover plan. Inputs in seconds.
function plan({ replicationLag, detect, decide, promote, dnsTtl, warmup }) {
  return { rpoSeconds: replicationLag, rtoSeconds: detect + decide + promote + dnsTtl + warmup };
}
console.log("manual failover:", plan({ replicationLag: 5, detect: 120, decide: 600, promote: 60, dnsTtl: 300, warmup: 120 }));
console.log("automated, LB-based:", plan({ replicationLag: 5, detect: 30, decide: 0, promote: 30, dnsTtl: 0, warmup: 60 }));
```

## Multi-region design choices

- **Data:** per-region ownership (users homed in a region), global databases (Spanner, CockroachDB, DynamoDB global tables with LWW), or a single write region with read replicas.
- **Routing:** GeoDNS or anycast + health checks; keep sessions portable (tokens, not sticky state).
- **Capacity:** each region must handle failover load, or you shed load during failover.
- **Cells:** split users into independent cells (full stack copies) to limit blast radius of bad deploys and noisy tenants.

## Safe change

Most outages are caused by changes. Progressive delivery (canary → percentage rollout), feature flags, automated rollback on SLO regression, config changes treated like code, and backward-compatible schema migrations (expand → migrate → contract).

## Exercise: pick a DR tier

For each service, choose the cheapest strategy from the table whose RPO and RTO (worst case, in minutes) meet the requirement. Use: backup/restore RPO 1440, RTO 1440; pilot light RPO 5, RTO 60; warm standby RPO 1, RTO 15; multi-site RPO 0, RTO 1.

```js exercise id=sd-dr-tier
const tiers = [
  { name: "backup-restore", rpo: 1440, rto: 1440 },
  { name: "pilot-light", rpo: 5, rto: 60 },
  { name: "warm-standby", rpo: 1, rto: 15 },
  { name: "multi-site", rpo: 0, rto: 1 },
];
const services = [
  { name: "internal wiki", rpo: 1440, rto: 2880 },
  { name: "orders", rpo: 5, rto: 30 },
  { name: "payments", rpo: 0, rto: 5 },
  { name: "reporting", rpo: 60, rto: 240 },
];
for (const s of services) {
  // TODO
  console.log(s.name, "->", "?");
}
```

```text expect id=sd-dr-tier
internal wiki -> backup-restore
orders -> warm-standby
payments -> multi-site
reporting -> pilot-light
```

```js solution id=sd-dr-tier
const tiers = [
  { name: "backup-restore", rpo: 1440, rto: 1440 },
  { name: "pilot-light", rpo: 5, rto: 60 },
  { name: "warm-standby", rpo: 1, rto: 15 },
  { name: "multi-site", rpo: 0, rto: 1 },
];
const services = [
  { name: "internal wiki", rpo: 1440, rto: 2880 },
  { name: "orders", rpo: 5, rto: 30 },
  { name: "payments", rpo: 0, rto: 5 },
  { name: "reporting", rpo: 60, rto: 240 },
];
for (const s of services) {
  const t = tiers.find(t => t.rpo <= s.rpo && t.rto <= s.rto);
  console.log(s.name, "->", t.name);
}
```

## Interview check

**Q: Define RPO and RTO with an example.**
> RPO: maximum acceptable data loss measured in time (async replica 5 s behind → RPO ≈ 5 s). RTO: maximum time to restore service (detect + decide + promote + reroute + warm up = e.g. 10 min).

**Q: Active-active across regions: what is hard?**
> Data: concurrent writes in two regions need conflict resolution or per-region ownership; capacity for a full region failover; consistent routing; and testing failover regularly.

**Q: Why do failovers often fail when needed?**
> They are rarely exercised: stale runbooks, standby lacking capacity or config, DNS TTLs ignored, dependencies still pointing to the dead region. Regular game days fix this.

**Q: What is cell-based architecture?**
> Partitioning the system into independent full-stack cells, each serving a subset of customers, with a thin routing layer. A failure or bad deploy affects one cell, not everyone.

**Q: How do you make a schema migration safe for zero-downtime deploys?**
> Expand/contract: add new columns/tables compatible with old code, deploy code that writes both and reads new, backfill, switch reads, then remove the old structure in a later release.
