---
title: Incident scenarios
description: Worked deployment incidents, from symptom to mitigation and prevention.
minutes: 18
objectives:
  - Reason from symptom to likely cause
  - Separate mitigation from prevention
---

## Explain it like I'm 10

This lesson walks through realistic deployment incidents from the first symptom to stopping the harm and then preventing it from happening again.

Think of a detective story. A clue appears ("customers say the page is slow"), the detective gathers evidence, makes the safest move first (lock the doors), and only then solves the mystery and changes the rules so it cannot happen again.

Tiny example: after a deploy, 5 percent of requests fail. Step 1, mitigate: roll back or turn off the flag. Step 2, confirm errors drop. Step 3, investigate: the new version's readiness check passed before its cache had warmed up, so it received traffic too early. Step 4, prevent: make readiness wait for warm-up and add the error rate to canary analysis.

Words to know:
- **Symptom**: what users or alerts first notice.
- **Mitigation**: a quick action that reduces harm.
- **Investigation**: finding the contributing causes.
- **Prevention**: changes that stop it happening again.
- **Warm-up**: loading caches or connections before full traffic.
- **Kill switch**: a flag that disables a feature immediately.

| Symptom | Likely cause | Mitigate | Prevent |
|---|---|---|---|
| 502s on each deploy | Endpoint race, no drain | Slow the rollout | preStop, graceful shutdown |
| All pods restart when DB blips | Dependency in liveness | Remove the probe check | Shallow liveness |
| Latency jumps after a migration | Missing index, or lock queue | Kill blocking query, restore index | Lock timeouts, CI lint |
| Rollback fails, app crashes | New data, old code | Roll forward | Expand/contract |
| Canary passed, 100% fails | Too little sample, load-related | Roll back | Soak, capacity tests, rings |
| OOM after a few hours | Leak | Rollback or restart | Longer bake |
| DB connections exhausted during rollout | Surge plus pools | Lower surge | Pooler, connection budget |
| Region failover overloads survivor | Under-capacity, retry storm | Shed load | N-1 capacity, jittered retries |
| Certificate expired | Manual renewal | Rotate | cert-manager, expiry alerts |
| Global outage from config | No staged config rollout | Revert | Validate and ring config |
| Pods stuck Terminating | Hung preStop | Wait or force-delete with care | Bounded hook, sized grace |
| Node upgrade stalls | PDB allows zero evictions | Scale up, relax PDB | `minAvailable` below replicas |
| Failover blocked in the crisis | Depends on a control plane | Use data-plane routing controls | Static stability, drills |
| Terraform apply blocked | Stale `.tflock` after a crash | Confirm none running, `force-unlock` | CI timeouts, single apply path |

## Walkthrough

**At 14:02 error rate reaches 30% minutes after a deploy.** Declare a SEV. Check the change list: one deploy, one config. Roll back. Errors persist, so the cause is something the rollback did not undo. `pg_stat_activity` shows a lock queue behind an ALTER from the migration. Cancel the ALTER; recovery follows. Prevention: `lock_timeout`, migration lint, and separating migrations from deploys so the cause is obvious.

```js run
const order = ["impact", "declare", "what changed", "mitigate", "verify", "learn"];
console.log(order.join(" > "));
```

## Exercise: triage

```js exercise id=triage
// Return mitigation: recent deploy within 30 min -> "rollback";
// recent config change within 30 min -> "revert-config"; dependency down -> "failover";
// else "investigate". Deploys take priority.
function triage(s) {
  return ""; // TODO
}
console.log(triage({ deployAgo: 10, configAgo: 5, depDown: false }));
console.log(triage({ deployAgo: 300, configAgo: 5, depDown: true }));
console.log(triage({ deployAgo: 300, configAgo: 300, depDown: true }));
console.log(triage({ deployAgo: 300, configAgo: 300, depDown: false }));
```

```text expect id=triage
rollback
revert-config
failover
investigate
```

```js solution id=triage
function triage(s) {
  if (s.deployAgo <= 30) return "rollback";
  if (s.configAgo <= 30) return "revert-config";
  return s.depDown ? "failover" : "investigate";
}
console.log(triage({ deployAgo: 10, configAgo: 5, depDown: false }));
console.log(triage({ deployAgo: 300, configAgo: 5, depDown: true }));
console.log(triage({ deployAgo: 300, configAgo: 300, depDown: true }));
console.log(triage({ deployAgo: 300, configAgo: 300, depDown: false }));
```

## Interview check

**Q: Rollback didn't fix it. Now what?**
> Reconsider: data, migration, config, dependency or a coincidental cause. Check what the rollback did not revert.

**Q: Errors in only one region after a deploy?**
> Stop the ring, shift traffic away, then compare config and dependencies.

**Q: Why does a canary pass and full rollout fail?**
> Load-dependent problems, connection limits and shared resources appear only at scale.

**Q: The on-call can't reach the deployment system. Now?**
> Use break-glass with audit, or shift traffic at the edge.

**Q: How do you finish an incident story in an interview?**
> Impact, what you did, the systemic fix, and the measurable result.
