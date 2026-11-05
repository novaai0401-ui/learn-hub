---
title: Design scenarios
description: Design a global release platform and a DR plan, each answered step by step.
minutes: 20
objectives:
  - Structure a design answer
  - Quantify the decisions
---

## Explain it like I'm 10

This lesson works through big design questions step by step: a deployment platform for many services, a disaster recovery plan for a money ledger that may lose no data, and handling a sudden tenfold traffic spike in a shop.

Think of planning a city's bus network. You first ask how many people, where they travel and at what times. Then you design routes, spare buses and what happens when a road closes. Each choice has a cost, and you explain why it is worth it.

Tiny example: for the ledger, RPO 0 means no confirmed payment can ever be lost, so writes must be confirmed in two places before saying "done" (synchronous replication). RTO 15 minutes means a standby must be ready to take over quickly, with practised failover. For the retail spike, autoscaling is too slow in 30 seconds, so you pre-scale before the sale starts and shed less important features.

Words to know:
- **Platform**: shared tooling many teams use to deploy.
- **Ledger**: a record of financial transactions.
- **Synchronous replication**: a write is confirmed only after copies are saved.
- **Failover**: switching to a standby system.
- **Pre-scaling**: adding capacity before expected load.
- **Load shedding**: dropping less important work to protect the core.

## Scenario 1: deployment platform for 200 services

**Clarify**: Kubernetes? regions? compliance? current frequency and failure rate?

**Design**:

- **Paved road**: a template (Backstage or similar) gives pipeline, Dockerfile, SLOs and dashboards.
- **Build**: one signed artifact with an SBOM and provenance; OIDC to cloud.
- **Delivery**: Argo CD per cluster; Argo Rollouts canary; flags via OpenFeature.
- **Gates**: automated analysis, error budget check, policy as code.
- **Rollout**: region rings with a bake.
- **Measurement**: DORA per service, adoption rate.
- **Adoption**: migrate willing teams first and show their numbers; do not mandate at once.

Risks: template lock-in, central-team bottleneck, one global Argo instance as a shared-fate failure.

## Scenario 2: DR for a fintech ledger, RPO 0, RTO 15 min

Synchronous replication across nearby zones or regions, or a consensus database; a warm standby in a further region, with async plus reconciliation; immutable backups; fencing to prevent split-brain writes; quarterly failover drills; a communication plan. Accept higher write latency. Non-ledger services get cheaper tiers.

Numbers to state: ledger synchronous commit across regions 30 ms apart adds at least one round trip per write. A failover budget of 15 minutes covers roughly 2 minutes to detect and decide, 5 to fence and promote, 5 to verify, 3 spare.

## Scenario 3: retail peak, 10x traffic in 30 seconds

Pods take 3 minutes to start, so the autoscaler cannot help. Pre-scale on a schedule, freeze risky changes for a bounded window, flag off expensive features, shed at the edge, and size the database connections for peak plus surge. Run a load test on a production-like stack, and keep rollback rehearsed since the freeze raises the risk of the first deploy afterwards.

```js run
const services = 200, adoptPerQuarter = 40;
console.log(Math.ceil(services / adoptPerQuarter), "quarters");
```

## Exercise: rollout time

```js exercise id=dur
// Regions roll out in rings. Each takes deployMin, then bakeMin, except no bake after the last.
function total(regions, deployMin, bakeMin) {
  return 0; // TODO
}
console.log(total(4, 20, 60));
console.log(total(1, 20, 60));
```

```text expect id=dur
260
20
```

```js solution id=dur
function total(regions, deployMin, bakeMin) {
  return regions * deployMin + (regions - 1) * bakeMin;
}
console.log(total(4, 20, 60));
console.log(total(1, 20, 60));
```

## Interview check

**Q: First question in a design interview?**
> Requirements and constraints: scale, targets, compliance, team.

**Q: How do you stop the platform being a single point of failure?**
> A running app must not depend on the deploy system. Use per-region control and a tested manual break-glass.

**Q: How do you handle an urgent fix with long bake times?**
> A pre-agreed expedited path with shorter bakes, same gates, and more watchers.

**Q: How do you gain adoption?**
> Make the road faster than custom pipelines and publish results.

**Q: How do you avoid split-brain in failover?**
> Fencing tokens or a quorum-based lease, so the old primary cannot accept writes.
