---
title: Recreate and the master comparison
description: The whole strategy landscape in one table, and when plain downtime is the right answer.
minutes: 10
objectives:
  - Compare all eight strategies across cost, risk and rollback
  - Compute recreate downtime
  - Justify recreate where it is correct
---

## Explain it like I'm 10

There are several ways to swap an old version of an app for a new one. This lesson gives the whole map in one table, then looks at the simplest: recreate, which means stopping the old version completely and then starting the new one.

Think of changing a shop's display. Recreate is closing the shop for an hour, emptying the window and putting in the new display. Rolling is changing one shelf at a time while open. Blue-green is building the new display in a second window, then pulling the curtain across. Canary is showing the new display to a few customers first.

Tiny example: an internal reporting tool used only 9 to 5 can be recreated at 8 p.m. with 2 minutes of downtime. It is simple, cheap, and avoids running two versions at the same time, which matters if they cannot share the database safely.

Words to know:
- **Recreate**: stop all old instances, then start new ones; brief downtime.
- **Rolling update**: replace instances a few at a time.
- **Blue-green**: run two full environments and switch traffic.
- **Canary**: send a small share of traffic to the new version first.
- **Downtime**: a period when the service is unavailable.

## The map

| Strategy | What moves | Mixed versions? | Extra capacity | Rollback speed | Needs |
|---|---|---|---|---|---|
| **Recreate** | All at once, with downtime | No | None | Slow (redeploy) | A maintenance window |
| **Rolling** | Instances in batches | Yes | Small | Slow to medium | Backward compatibility |
| **Blue-green** | All traffic at a switch | Briefly at most | 100% during cutover | Seconds | Two environments, shared state plan |
| **Canary** | Traffic slice grows | Yes | Small | Fast | Metrics and traffic split |
| **A/B test** | Users by cohort | Yes | Small | Fast | Statistics, sticky assignment |
| **Shadow** | Copies of traffic | Yes, invisibly | Up to 100% | Nothing to undo | Side-effect isolation |
| **Feature flag** | Behaviour, no deploy | Same binary | None | Instant | Flag system and hygiene |
| **Ring** | Groups of users or regions | Yes | Small | Fast within a ring | Staged population |

They are not mutually exclusive. A mature setup is rolling or canary for binaries, flags for behaviour, and rings across regions. The mechanics of each are in the CI/CD track's module 4 and the Kubernetes track's `04-workloads`; here we focus on choosing and on the numbers.

## Recreate

Stop everything, then start everything. Downtime equals stop plus start plus readiness.

```js run
const downtime = (stop, start, ready) => stop + start + ready;
console.log(downtime(30, 20, 15) + "s");
```

It is the correct choice when two versions **must not** coexist: a singleton holding an exclusive lock, an incompatible on-disk format, a ReadWriteOnce volume, a dev environment, or an internal batch system with a nightly window. In Kubernetes it is `strategy: { type: Recreate }`.

## Exercise: allowed strategies

```js exercise id=recreate
// If the two versions cannot coexist, only "recreate" or "blue-green" apply.
// Otherwise add "rolling" and "canary". Return the sorted list.
function allowed(canCoexist) {
  return []; // TODO
}
console.log(allowed(false).join(","));
console.log(allowed(true).join(","));
```

```text expect id=recreate
blue-green,recreate
blue-green,canary,recreate,rolling
```

```js solution id=recreate
function allowed(canCoexist) {
  const s = ["recreate", "blue-green"];
  if (canCoexist) s.push("rolling", "canary");
  return s.sort();
}
console.log(allowed(false).join(","));
console.log(allowed(true).join(","));
```

## Interview check

**Q: When is recreate better than rolling?**
> When versions cannot run side by side and a short outage is acceptable, or the system is low-stakes. It is simple, and it avoids version skew altogether.

**Q: Which strategies force you to handle version skew?**
> Rolling, canary, A/B and rings. Blue-green largely avoids it at the app tier but not in the database, and in-flight clients still straddle the switch.

**Q: Which has the fastest rollback?**
> A flag flip, then a blue-green switch. Rolling is slowest, since a rollback is another rollout.

**Q: Is blue-green strictly safer than canary?**
> No. Blue-green exposes everybody at once at the switch, so a bug missed by smoke tests has full blast radius. Canary limits exposure at the cost of skew.

**Q: How would you combine strategies?**
> Canary the binary with automated analysis, keep new behaviour behind a flag, and advance through regions as rings.
