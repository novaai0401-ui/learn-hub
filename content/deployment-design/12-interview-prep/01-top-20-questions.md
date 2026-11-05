---
title: Top 20 questions answered
description: The twenty deployment design questions senior candidates hear most, with answers that survive follow-ups.
minutes: 30
objectives:
  - Give a structured answer to each
  - Name the trade-off, not only the mechanism
---

## Explain it like I'm 10

This lesson collects the twenty deployment design questions asked most in senior interviews, with answers that still hold up when the interviewer digs deeper. It reviews the whole track.

Think of preparing for a driving test. You practise the twenty manoeuvres examiners always ask for: parking, roundabouts, emergency stops. You also learn why each rule exists, because the examiner may ask "and what if the road is wet?"

Tiny example: "Deploy versus release?" Short answer: deploy puts code on servers; release exposes behaviour to users, often via flags. Follow-up: "Why separate them?" So you can deploy anytime, release gradually, and turn off a bad feature without redeploying.

Words to know (quick reminders):
- **Blast radius**: how much harm a bad change can do.
- **Rolling / blue-green / canary**: replace gradually / switch environments / test on a slice.
- **Expand-contract**: safe database changes in phases.
- **GitOps**: Git as the source of truth, reconciled automatically.
- **SLO / error budget**: a reliability target / the failures it allows.
- **RPO / RTO**: acceptable data loss / acceptable downtime.
- **DORA**: five delivery performance metrics (throughput and instability).

Structure: state the constraint, the mechanism, the trade-off, then what you measure.

1. **Deploy vs release?** Deploy places code on infrastructure; release exposes behaviour to users. Flags and traffic rules separate them, so a deploy is routine and a release is a reversible business decision. *Follow-up: "Can a dark deploy still cause an outage?"* Yes: startup migrations, connection growth and memory all happen with the flag off.
2. **Compare rolling, blue-green and canary.** Rolling is cheap and has version skew, and rollback is another rollout. Blue-green reverses in seconds but costs double during cutover and exposes everyone at once. Canary limits exposure, but needs traffic and trustworthy metrics. *Follow-up: "Which with a shared database?"* All of them need expand/contract; none of them solves data.
3. **How do you achieve zero-downtime deployment?** Readiness gating, `maxUnavailable: 0` with surge headroom, a `preStop` sleep plus SIGTERM draining inside the grace period, compatible APIs and schemas, cache warm-up. *Follow-up: "Users still see 502s."* Endpoint propagation exceeds the sleep, or load balancer keep-alives outlive the app's.
4. **How do you do a breaking schema change?** Expand/contract: additive change, dual write fully rolled out, batched backfill, verify, switch reads, stop old writes, contract after telemetry shows no readers. *Follow-up: "Where is the point of no return?"* The drop; stopping old writes already needs a catch-up to roll back.
5. **Rollback or roll forward?** Take the fastest safe mitigation: flag, then rollback if data is compatible, else forward. Rollback is invalid after one-way data changes and if it reopens a security hole. *Follow-up: "Rollback did not help."* Something it does not revert is at fault: data, a migration, config or a dependency.
6. **How do you automate canary analysis?** A same-age baseline, a minimum sample, error, latency percentile, saturation and a business metric, then a statistical comparison with automatic abort. *Follow-up: "A 2.5x error rate on 200 requests?"* That is z of about 1.3, which is noise; hold rather than promote. Low traffic needs synthetic load or a different strategy.
7. **What are feature flags' risks?** Combinatorial states, stale code and a runtime dependency. Use owners, expiry, local evaluation from cached rules and safe defaults. *Follow-up: "Flag service down?"* Evaluation continues from the cache, and only changes are frozen.
8. **What is GitOps and why?** OpenGitOps: declarative, versioned and immutable, pulled automatically, continuously reconciled. It gives audit, drift correction and removes cluster credentials from CI. *Follow-up: "Rollback?"* `git revert`, or the controller restores the bad state. Migrations and secrets still need extra design.
9. **Terraform state: what and why?** The map from config to real resource IDs, and it can hold plaintext secrets. Store it remotely, encrypted, versioned and locked, and split by blast radius. *Follow-up: "S3 locking today?"* `use_lockfile = true`, generally available in 1.11, which deprecated DynamoDB locking; it is off by default.
10. **How do you promote across environments?** One digest, per-environment config in directories rather than branches, automated gates, and a PR to production. *Follow-up: "Why not rebuild?"* The test evidence would then describe a different artifact.
11. **How do you manage secrets?** Prefer no secret: workload identity and CI OIDC. Otherwise a vault, short lifetimes and overlap rotation. *Follow-up: "Leaked key?"* Revoke first, audit use second, clean history last.
12. **How do you secure the supply chain?** Pinned dependencies, an SBOM per build, hosted builds with signed provenance at SLSA Build L2 or L3, cosign keyless signing, and admission that verifies identity and issuer. *Follow-up: "Weakest link?"* Often a verifier that trusts too broad an identity, or nothing verifying at all.
13. **Design multi-region.** Set RPO and RTO per dataset, then choose write global, local or partitioned. Keep N-1 capacity, use data-plane failover and rehearse it. *Follow-up: "Two regions at what utilisation?"* Under 50%, lower with retries.
14. **RPO vs RTO?** Tolerable data loss against tolerable downtime, served by replication and backup against failover. *Follow-up: "Pilot light or warm standby?"* Pilot light cannot serve without action; warm standby can, at reduced capacity.
15. **What is an error budget?** `1 - SLO`, spent on risk, with a written policy that binds it to release decisions. *Follow-up: "Budget gone, launch due?"* Follow the policy; any exception is an explicit, recorded leadership decision.
16. **What are burn-rate alerts?** Alerts on budget spending speed: 14.4 over 1 h and 5 min, 6 over 6 h and 30 min, ticket at 1 over 3 d and 6 h. *Follow-up: "Why 14.4?"* 2% of 720 h spent in 1 h.
17. **Liveness vs readiness?** Liveness restarts, readiness removes from traffic, startup protects slow boots. *Follow-up: "Database in readiness?"* Only if another instance could succeed; otherwise every pod leaves and the Service has no endpoints.
18. **What are DORA metrics?** Throughput: lead time, deployment frequency, failed deployment recovery time. Instability: change fail rate, rework rate. *Follow-up: "Use them for performance reviews?"* No. Goodhart's law; compare a team with itself.
19. **How do you deploy a stateful service?** StatefulSets update from the highest ordinal down, and `rollingUpdate.partition` gives a staged canary: only ordinals at or above it change. Update replicas first, hand leadership over, then the old leader, and keep on-disk and wire formats compatible. *Follow-up: "Quorum?"* A PDB protects drains, but rollouts need one member at a time and a health gate on replication lag.
20. **How do you make deployments safe for a large organisation?** A paved road: templates, automatic gates, clear ownership and metrics, so the safe path is the easy one. *Follow-up: "Teams refuse."* Make it faster than their pipeline, and show their peers' results; avoid a mandate as the first move.

```js run
console.log("Practice: answer aloud in 90 seconds each.");
```

## Exercise: strategy trade-offs

```js exercise id=q
// Return strategies from the table with the given property, sorted.
const t = { rolling: { skew: true, doubleCost: false }, "blue-green": { skew: false, doubleCost: true }, canary: { skew: true, doubleCost: false } };
function withProp(prop) {
  return []; // TODO
}
console.log(withProp("skew").join(","));
console.log(withProp("doubleCost").join(","));
```

```text expect id=q
canary,rolling
blue-green
```

```js solution id=q
const t = { rolling: { skew: true, doubleCost: false }, "blue-green": { skew: false, doubleCost: true }, canary: { skew: true, doubleCost: false } };
function withProp(prop) {
  return Object.keys(t).filter(k => t[k][prop]).sort();
}
console.log(withProp("skew").join(","));
console.log(withProp("doubleCost").join(","));
```

## Exercise: StatefulSet partition

```js exercise id=sts
// Replicas are ordinals 0..n-1. Ordinals >= partition get the new version.
// Return the update order (highest first) of those ordinals.
function order(n, partition) {
  return []; // TODO
}
console.log(order(5, 3).join(","));
console.log(order(3, 0).join(","));
```

```text expect id=sts
4,3
2,1,0
```

```js solution id=sts
function order(n, partition) {
  const out = [];
  for (let i = n - 1; i >= partition; i--) out.push(i);
  return out;
}
console.log(order(5, 3).join(","));
console.log(order(3, 0).join(","));
```

## Interview check

**Q: Which answer do interviewers most often probe?**
> Database compatibility during rollback, because it exposes whether the candidate has actually operated this.

**Q: What's a strong way to close any answer?**
> State how you would measure success and the failure mode you accept.

**Q: How do you handle a question on a tool you have not used?**
> Answer from principles, state the gap, and explain how you would evaluate it.

**Q: How do you show seniority?**
> Discuss trade-offs, organisation adoption, and incidents you learned from.

**Q: What should you avoid?**
> Naming tools without constraints, and claiming a design has no downside.
