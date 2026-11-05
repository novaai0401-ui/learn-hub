---
title: Monitoring and common incidents
description: The metrics that matter (under-replicated and offline partitions, ISR churn, request latency, lag), rebalance storms, and runbooks for frequent incidents.
minutes: 18
objectives:
  - Name the key broker, producer and consumer metrics and what they indicate
  - Diagnose a rebalance storm from its symptoms
  - Apply runbooks for URP, offline partitions, disk full and leader imbalance
---

## Explain it like I'm 10

Monitoring means watching a few key numbers that tell you Kafka is healthy, and having step-by-step plans (runbooks) for the problems that happen most often.

Think of a car dashboard. You do not watch every part of the engine; you watch speed, fuel, temperature and warning lights. In Kafka the warning lights are under-replicated partitions (some copies are behind), offline partitions (no leader at all), lots of ISR changes, slow requests, and growing consumer lag.

Tiny example: an alert fires: 12 under-replicated partitions, all on broker 4. The runbook says: check broker 4's disk and network, look at its logs, and confirm no rolling restart is running. Disk is full; you free space and the partitions catch up.

Words to know:
- **Metric**: a number measured over time.
- **Under-replicated partition**: fewer in-sync copies than intended.
- **Offline partition**: a partition with no leader, unavailable.
- **ISR churn**: replicas repeatedly leaving and rejoining the ISR.
- **Request latency**: how long brokers take to answer.
- **Rebalance storm**: a consumer group rebalancing again and again.
- **Runbook**: a written checklist for handling an incident.

## Metrics that matter

| Metric (JMX) | Healthy | Meaning when not |
|---|---|---|
| `kafka.server:type=ReplicaManager,name=UnderReplicatedPartitions` | 0 | Followers out of ISR: broker down, slow disk/network |
| `kafka.controller:type=KafkaController,name=OfflinePartitionsCount` | 0 | No leader: data unavailable |
| `UnderMinIsrPartitionCount` | 0 | `acks=all` producers are being rejected |
| `IsrShrinksPerSec` / `IsrExpandsPerSec` | ~0 | Flapping replicas |
| `ActiveControllerCount` (sum across controllers) | exactly 1 | 0: no controller; >1: split brain symptom |
| `RequestHandlerAvgIdlePercent` | > 0.3 | Broker I/O threads saturated |
| `NetworkProcessorAvgIdlePercent` | > 0.3 | Network threads saturated |
| `TotalTimeMs` for Produce / FetchConsumer (p99) | stable | Where time goes: queue, local, remote (waiting for replicas), response |
| Consumer `records-lag-max`, group lag via exporter | bounded | Consumers behind |
| Consumer `rebalance-rate-per-hour`, `last-rebalance-seconds-ago` | low | Rebalance storms |
| Disk usage per log dir | < 70-80% | Retention/compaction not keeping up |

Typical stack: JMX Exporter + Kafka Exporter (lag) → Prometheus → Grafana, with alerts on URP > 0 for more than a few minutes, offline > 0 immediately, under-min-ISR > 0, and time lag above SLO. Strimzi ships these exporters and example dashboards.

## Rebalance storms

Symptoms: lag sawtooth, the group stuck in `PreparingRebalance`/`CompletingRebalance`, logs full of `Attempt to heartbeat failed since group is rebalancing`, `CommitFailedException`.

Causes and fixes:

| Cause | Fix |
|---|---|
| Processing a poll's records takes > `max.poll.interval.ms` | Lower `max.poll.records`, speed up handlers, or raise the interval |
| Rolling deploys with dynamic members | Static membership (`group.instance.id`), cooperative assignor or KIP-848 protocol |
| Pods OOM-killed or CPU-throttled, missing heartbeats | Resource limits, GC tuning; raise `session.timeout.ms` moderately |
| A slow member stalls every eager rebalance | Cooperative/KIP-848; fix the slow `onPartitionsRevoked` |
| Autoscaler scaling consumers up and down repeatedly | Scale on time lag with cooldowns (KEDA Kafka scaler), cap at partition count |

```js run
// Detect a rebalance storm from a log of group state transitions (minute, state).
const events = [
  [0, "Stable"], [3, "PreparingRebalance"], [4, "Stable"], [5, "PreparingRebalance"], [6, "Stable"],
  [7, "PreparingRebalance"], [8, "CompletingRebalance"], [9, "Stable"], [10, "PreparingRebalance"], [12, "Stable"],
];
const windowMin = 10, threshold = 3;
const starts = events.filter(([, s]) => s === "PreparingRebalance").map(([t]) => t);
let unstable = 0;
for (let i = 0; i < events.length - 1; i++) if (events[i][1] !== "Stable") unstable += events[i + 1][0] - events[i][0];
const recent = starts.filter(t => t > events.at(-1)[0] - windowMin).length;
console.log(`rebalances in last ${windowMin} min: ${recent}; minutes not Stable: ${unstable}`);
console.log(recent >= threshold ? "ALERT: rebalance storm" : "ok");
```

## Runbooks

**Under-replicated partitions**: is it one broker (all URPs share a follower) or many? Check that broker's disk latency, network, GC, and replica fetcher threads (`num.replica.fetchers`). A broker just restarted will show URPs while catching up; watch them drain.

**Offline partitions**: all ISR replicas down. Bring brokers back. Only as a last resort, and knowingly, run an unclean election for that partition.

**Disk full**: a broker stops when a log dir fills. Lower retention on the biggest topics (`kafka-configs.sh --alter --entity-type topics --add-config retention.ms=...`), delete abandoned topics, add disk, or reassign partitions. Check for compaction stalled by a failed cleaner thread (`log-cleaner` logs, `max-dirty-percent`).

**Leader imbalance / hot broker**: run preferred leader election, then rebalance partitions with Cruise Control (Strimzi `KafkaRebalance`) or `kafka-reassign-partitions.sh` with a throttle:

```bash
bin/kafka-reassign-partitions.sh --bootstrap-server kafka:9092 \
  --reassignment-json-file plan.json --execute --throttle 50000000
bin/kafka-reassign-partitions.sh --bootstrap-server kafka:9092 \
  --reassignment-json-file plan.json --verify     # also removes the throttle when done
```

## Exercise: triage

Write `triage(m)` returning the alerts for a metrics snapshot, in this priority order: `"PAGE offline partitions"` if `offline > 0`; `"PAGE producers rejected"` if `underMinIsr > 0`; `"WARN under-replicated on broker N"` if every URP lists the same `followerOut` broker, otherwise `"WARN under-replicated (multiple brokers)"` when there are URPs; `"WARN controller count N"` if `activeControllers !== 1`. Return an array (empty if healthy).

```js exercise id=triage
function triage(m) {
  const out = [];
  // TODO
  return out;
}
console.log(triage({ offline: 0, underMinIsr: 0, urp: [{ p: "orders-1", followerOut: 3 }, { p: "orders-4", followerOut: 3 }], activeControllers: 1 }));
console.log(triage({ offline: 2, underMinIsr: 5, urp: [{ p: "a-0", followerOut: 1 }, { p: "b-0", followerOut: 2 }], activeControllers: 0 }));
console.log(triage({ offline: 0, underMinIsr: 0, urp: [], activeControllers: 1 }));
```

```text expect id=triage
[
  "WARN under-replicated on broker 3"
]
[
  "PAGE offline partitions",
  "PAGE producers rejected",
  "WARN under-replicated (multiple brokers)",
  "WARN controller count 0"
]
[]
```

```js solution id=triage
function triage(m) {
  const out = [];
  if (m.offline > 0) out.push("PAGE offline partitions");
  if (m.underMinIsr > 0) out.push("PAGE producers rejected");
  if (m.urp.length) {
    const brokers = new Set(m.urp.map(u => u.followerOut));
    out.push(brokers.size === 1 ? `WARN under-replicated on broker ${[...brokers][0]}` : "WARN under-replicated (multiple brokers)");
  }
  if (m.activeControllers !== 1) out.push(`WARN controller count ${m.activeControllers}`);
  return out;
}
console.log(triage({ offline: 0, underMinIsr: 0, urp: [{ p: "orders-1", followerOut: 3 }, { p: "orders-4", followerOut: 3 }], activeControllers: 1 }));
console.log(triage({ offline: 2, underMinIsr: 5, urp: [{ p: "a-0", followerOut: 1 }, { p: "b-0", followerOut: 2 }], activeControllers: 0 }));
console.log(triage({ offline: 0, underMinIsr: 0, urp: [], activeControllers: 1 }));
```

## Interview check

**Q: Which three broker metrics would you alert on first?**
> Offline partitions (> 0, page), under-min-ISR partitions (producers failing), and under-replicated partitions sustained for minutes. Then active controller count, request handler idle %, disk usage, and consumer time lag.

**Q: What does under-replicated mean, and is it always an incident?**
> Some partition's ISR is smaller than its replica set. Briefly after a broker restart it is expected; sustained, or concentrated on one broker, points to a slow or failing broker.

**Q: What is a rebalance storm and how do you stop it?**
> Repeated rebalances that keep a group from consuming. Find the trigger (max.poll timeouts, deploy churn, OOM kills, autoscaler flapping) and fix it; use static membership and cooperative or KIP-848 rebalancing to reduce the cost of each.

**Q: How do you move partitions without hurting production traffic?**
> Generate a plan (Cruise Control or `kafka-reassign-partitions.sh --generate`), execute with a replication throttle, verify to remove the throttle, then run a preferred leader election.

**Q: Produce p99 latency jumped. Where do you look?**
> The request breakdown: high RemoteTimeMs means waiting for followers (slow replica, `acks=all`); high LocalTimeMs means disk; high RequestQueueTimeMs means saturated handler threads. Correlate with ISR shrink and disk metrics.
