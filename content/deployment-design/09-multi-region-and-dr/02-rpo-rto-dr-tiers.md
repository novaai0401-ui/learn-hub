---
title: RPO, RTO and DR tiers
description: Defining recovery objectives, the four AWS DR strategies, backups, and drills.
minutes: 13
objectives:
  - Define RPO and RTO
  - Pick the cheapest DR tier that meets objectives
  - Explain why untested backups are not backups
---

## Explain it like I'm 10

Disaster recovery is the plan for getting back on your feet after something big goes wrong, like losing a whole data centre. Two numbers define it: how much data you can afford to lose, and how long you can afford to be down.

Think of writing a long story on a computer. RPO asks: "How many minutes of writing can I lose?" If you save every 5 minutes, at most 5. RTO asks: "How quickly must I be writing again?" If you have a spare laptop ready, minutes; if you must buy one, days.

Tiny example: a shop sets RPO 15 minutes and RTO 1 hour. The four common strategies, from cheap and slow to costly and fast: backup and restore, pilot light (a tiny copy always running), warm standby (a smaller full copy) and multi-site active-active. Drills twice a year prove the plan actually works.

Words to know:
- **Disaster recovery (DR)**: restoring service after a major failure.
- **RPO**: recovery point objective, the maximum acceptable data loss in time.
- **RTO**: recovery time objective, the maximum acceptable downtime.
- **Backup**: a saved copy of data.
- **Pilot light / warm standby / active-active**: minimal copy / scaled-down copy / full copies serving at once.
- **Control plane / data plane**: the parts that manage systems / the parts that serve users.
- **Drill**: a practice run of recovery.

**RPO** (recovery point objective): how much data you may lose, measured in time. **RTO** (recovery time objective): how long you may be down. Business impact sets them, per service. Don't confuse them with achieved **RPA/RTA**, which only drills reveal.

The AWS DR whitepaper's four strategies:

| Strategy | Second site | Before it can serve | RPO/RTO in the whitepaper's figure | Cost |
|---|---|---|---|---|
| Backup and restore | Backups only | Redeploy infrastructure, restore data | Hours | Lowest |
| Pilot light | Data live, core infra present, app servers switched off | Turn on, deploy, scale up | Tens of minutes | Low |
| Warm standby | Scaled-down but fully functional stack | Scale up only; takes traffic at once | Minutes | Medium |
| Multi-site active/active | Full, serving traffic | Nothing: no failover exists | Real-time | Highest |

AWS draws the line this way: **pilot light cannot process requests without additional action, warm standby can, at reduced capacity**. **Hot standby** sits with active/active in the whitepaper: full capacity in the second Region, but no traffic until disaster. It is statically stable, since it needs no scale-up, and costs like active/active without exercising the path daily.

The figures are indicative, not guarantees.

Replication does not protect you from `DELETE FROM` or ransomware, since it replicates the damage. You also need **point-in-time recovery** and immutable, cross-account backups. Practise restores, measure them, and run game days. Plan the **failback** too. Beware that the DR path depends on the failed region's control plane, IAM or DNS: use data-plane actions for failover.

## Control plane and data plane

AWS says to rely only on **data plane** operations during failover, because data planes have higher availability goals than control planes. Editing Route 53 weights, adjusting Global Accelerator dials, Auto Scaling and restoring a backup are control-plane actions. Application Recovery Controller routing controls and Route 53 health-check-based failover are data-plane ones. So warm standby that depends on Auto Scaling trades cost for resilience, and a **statically stable** design already has its capacity.

Should failover be automatic? AWS advises caution: RTO and RPO are above zero, so a false alarm costs real availability and data. A common answer is a manual decision with automated steps: one button, not a runbook of forty commands. Also check service quotas in the recovery Region, since they cap your scale-up. Replication has its limits too: even active/active has a non-zero recovery point for corruption, because the recovery point precedes the moment you discovered the damage.

```js run
const tiers = ["backup", "pilot-light", "warm-standby", "active-active"];
tiers.forEach((t, i) => console.log(i + 1, t));
```

## Exercise: cheapest tier

```js exercise id=tier
// Each tier has rpoMin, rtoMin (what it achieves) and cost. Return the cheapest that meets
// the required rpo and rto (achieved <= required). Return "none" if nothing does.
const T = [
  { n: "backup", rpoMin: 240, rtoMin: 480, cost: 1 },
  { n: "pilot-light", rpoMin: 15, rtoMin: 60, cost: 3 },
  { n: "warm-standby", rpoMin: 1, rtoMin: 15, cost: 6 },
  { n: "active-active", rpoMin: 0, rtoMin: 1, cost: 10 },
];
function pick(rpo, rto) {
  return ""; // TODO
}
console.log(pick(1440, 1440), pick(30, 60), pick(5, 30), pick(0, 5));
```

```text expect id=tier
backup pilot-light warm-standby active-active
```

```js solution id=tier
const T = [
  { n: "backup", rpoMin: 240, rtoMin: 480, cost: 1 },
  { n: "pilot-light", rpoMin: 15, rtoMin: 60, cost: 3 },
  { n: "warm-standby", rpoMin: 1, rtoMin: 15, cost: 6 },
  { n: "active-active", rpoMin: 0, rtoMin: 1, cost: 10 },
];
function pick(rpo, rto) {
  const ok = T.filter(t => t.rpoMin <= rpo && t.rtoMin <= rto).sort((a, b) => a.cost - b.cost);
  return ok.length ? ok[0].n : "none";
}
console.log(pick(1440, 1440), pick(30, 60), pick(5, 30), pick(0, 5));
```

## Exercise: data loss

```js exercise id=loss
// Async replication lag is lagSec; writes arrive at wps per second. Return writes lost
// and whether the RPO (seconds) is met: "150 met" or "600 breached".
function loss(lagSec, wps, rpoSec) {
  return ""; // TODO
}
console.log(loss(3, 50, 5));
console.log(loss(12, 50, 5));
```

```text expect id=loss
150 met
600 breached
```

```js solution id=loss
function loss(lagSec, wps, rpoSec) {
  return `${lagSec * wps} ${lagSec <= rpoSec ? "met" : "breached"}`;
}
console.log(loss(3, 50, 5));
console.log(loss(12, 50, 5));
```

## Exercise: classify the design

```js exercise id=drclass
// Return the strategy: serving -> "active/active"; running && fullScale -> "hot standby";
// running -> "warm standby"; coreInfra -> "pilot light"; else "backup and restore".
function classify(s) {
  return ""; // TODO
}
console.log(classify({ serving: true }));
console.log(classify({ running: true, fullScale: true }));
console.log(classify({ running: true }));
console.log(classify({ coreInfra: true }));
console.log(classify({}));
```

```text expect id=drclass
active/active
hot standby
warm standby
pilot light
backup and restore
```

```js solution id=drclass
function classify(s) {
  if (s.serving) return "active/active";
  if (s.running) return s.fullScale ? "hot standby" : "warm standby";
  return s.coreInfra ? "pilot light" : "backup and restore";
}
console.log(classify({ serving: true }));
console.log(classify({ running: true, fullScale: true }));
console.log(classify({ running: true }));
console.log(classify({ coreInfra: true }));
console.log(classify({}));
```

## Interview check

**Q: RPO vs RTO?**
> RPO is tolerable data loss in time; RTO is tolerable downtime. They drive different mechanisms: replication and backup versus failover.

**Q: We replicate to another region; do we need backups?**
> Yes. Replication copies corruption and deletes instantly, so keep point-in-time backups isolated from the primary account.

**Q: How do you get RPO zero across regions?**
> Synchronous replication, at a latency cost, or consensus databases such as Spanner or CockroachDB. Asynchronous means non-zero RPO.

**Q: How do you test DR?**
> Scheduled game days that fail over real traffic and restore backups, recording the achieved RTO and RPO. Include the failback and the data-disaster case. AWS suggests routinely restoring backups, since restore is a control-plane action that you should not first exercise during the disaster.

**Q: What is the 3-2-1 rule?**
> Three copies, on two media, one off-site; modern variants add one immutable copy.
