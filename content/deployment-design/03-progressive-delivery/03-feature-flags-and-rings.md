---
title: Feature flags and ring deployment
description: Flag types, evaluation order, percentage rollout, flag debt, OpenFeature, and rings as staged populations.
minutes: 13
objectives:
  - Implement a flag evaluation with kill switch, allowlist and percentage
  - List the flag types and lifetimes
  - Compute exposure through rings
---

## Explain it like I'm 10

A feature flag is a switch inside your code that turns a feature on or off for chosen users, without deploying again. Rings are groups of users who get a change in stages, like staff first, then friendly customers, then everyone.

Think of a new playground slide. First the teachers try it (ring 0), then one class (ring 1), then the whole school (ring 2). The slide has a gate (the flag) that can be closed instantly if a bolt is loose.

Tiny example: flag "new-checkout" rules: if user is staff, on; else if user is in the 10 percent bucket, on; else off. Rules are checked in order and the first match wins. Months later, the flag is still in the code even though it is on for everyone: that is flag debt and it should be removed.

Words to know:
- **Feature flag**: a runtime switch controlling a behaviour.
- **Release / ops / experiment / permission flag**: common flag types with different lifetimes.
- **Evaluation order**: the order rules are checked.
- **Percentage rollout**: turning on for a stable share of users.
- **Flag debt**: old flags left in code, adding confusion.
- **OpenFeature**: a vendor-neutral standard API for flags.
- **Ring**: a staged group of users.

## Flags

| Type | Lifetime | Example |
|---|---|---|
| Release | Days to weeks | Hide an unfinished feature |
| Experiment | Weeks | A/B variant |
| Ops / kill switch | Long | Disable recommendations under load |
| Permission | Long | Premium feature |

Rollout must be **monotonic**: raising 5% to 10% keeps the original 5%, which stable hashing gives you. **OpenFeature** is the CNCF vendor-neutral API; LaunchDarkly, Unleash and flagd are providers.

Flags cost something. `n` boolean flags yield `2^n` states, you cannot test them all, and a stale flag can kill: Knight Capital's 2012 loss involved repurposed flag logic reaching a server with old code. So give every flag an owner and expiry, test on and off, default safely if the flag service is down, and evaluate locally from a cached ruleset.

The rollback lesson in the CI/CD track (`04-deployment-strategies/04-feature-flags-dark-launch-rollback`) shows dark launching.

```js run
const flags = 12;
console.log(`${flags} flags = ${2 ** flags} combinations`);
```

## Rings

A **ring** deployment widens through defined populations: engineers, then early adopters, then one region, then the world, with a bake period between them. Microsoft popularised the term with Windows and Azure DevOps. A canary is often the first ring. Region-by-region rollout also protects against shared-fate failures, since the bad change never reaches other regions at once.

## Exercise: evaluate a flag

```js exercise id=flag
// Order: killed -> false; user in allow -> true; bucket < pct -> true; else false.
function on(flag, user, bucket) {
  return false; // TODO
}
const f = { killed: false, allow: ["vip"], pct: 10 };
console.log(on(f, "vip", 99), on(f, "x", 9), on(f, "x", 10), on({ ...f, killed: true }, "vip", 0));
```

```text expect id=flag
true true false false
```

```js solution id=flag
function on(flag, user, bucket) {
  if (flag.killed) return false;
  if (flag.allow.includes(user)) return true;
  return bucket < flag.pct;
}
const f = { killed: false, allow: ["vip"], pct: 10 };
console.log(on(f, "vip", 99), on(f, "x", 9), on(f, "x", 10), on({ ...f, killed: true }, "vip", 0));
```

## Exercise: ring exposure

```js exercise id=ring
// Rings deploy in order. failAt is the ring index where the bug is found (-1 for none).
// Return users exposed, including the failing ring.
function exposed(rings, failAt) {
  return 0; // TODO
}
const rings = [100, 1000, 10000, 100000];
console.log(exposed(rings, 2));
console.log(exposed(rings, 0));
console.log(exposed(rings, -1));
```

```text expect id=ring
11100
100
111100
```

```js solution id=ring
function exposed(rings, failAt) {
  const end = failAt === -1 ? rings.length : failAt + 1;
  return rings.slice(0, end).reduce((a, b) => a + b, 0);
}
const rings = [100, 1000, 10000, 100000];
console.log(exposed(rings, 2));
console.log(exposed(rings, 0));
console.log(exposed(rings, -1));
```

## Interview check

**Q: What happens if the flag service goes down?**
> Evaluation must not depend on it per request. SDKs cache rules locally and use coded safe defaults, so an outage freezes flag changes without stopping the app.

**Q: How do you stop flag debt?**
> Owners, expiry dates, a lint or ticket on creation, dashboards of stale flags, and a removal step as part of done.

**Q: Rollback with a flag or by redeploying?**
> Flag first, if the bad behaviour is behind one. Redeploy for problems the flag does not cover, such as startup failure or memory growth.

**Q: Ring vs canary?**
> A canary is a small statistical traffic slice; rings are named populations with a bake time. Rings often use canaries inside each one.

**Q: Why deploy region by region?**
> To contain global failure. A bad change stops at one region, so the others remain healthy to take its traffic.
