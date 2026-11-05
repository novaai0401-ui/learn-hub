---
title: Feature flags, dark launches and rollback strategies
description: Decoupling deploy from release, deterministic percentage rollouts, flag debt, dark launches, rollback vs roll forward and expand/contract migrations.
minutes: 16
objectives:
  - Separate deployment from release with feature flags
  - Implement deterministic percentage bucketing
  - Choose between rollback and roll forward, and plan expand/contract schema changes
---

## Explain it like I'm 10

A feature flag is a switch in your code that turns a feature on or off without redeploying. This separates deploying (code is on servers) from releasing (users see it). The lesson also covers hidden launches, undoing changes, and safe database changes.

Think of a new ride at a theme park. It is built and powered on (deployed), but a rope blocks the entrance (flag off). First staff ride it (dark launch), then 10 percent of visitors, then everyone. If something rattles, close the rope instantly.

Tiny example: users are put in buckets by hashing their id, so user 42 always gets bucket 37. With rollout at 40 percent, buckets 0 to 39 see the feature; user 42 does. Raising to 60 percent never removes anyone already in. For databases, expand/contract adds the new column first, migrates, and removes the old only later, so rollback stays safe.

Words to know:
- **Feature flag**: a runtime switch for a behaviour.
- **Deterministic bucketing**: the same user always lands in the same bucket.
- **Dark launch**: running new code without users seeing it.
- **Flag debt**: old flags left in code.
- **Rollback / roll forward**: return to old version / ship a fix.
- **Expand/contract**: changing a schema in safe, reversible phases.

## Deploy is not release

A **deployment** puts code in production. A **release** exposes behaviour to users. Feature flags let you deploy dark and release progressively by user segment, region or percentage, and turn a feature off without a deploy (a **kill switch**).

| Flag type | Lifetime | Example |
|---|---|---|
| Release toggle | Days to weeks, then delete | `new-checkout` |
| Experiment | Weeks | A/B test of a button |
| Ops toggle / kill switch | Long-lived | disable recommendations under load |
| Permission | Long-lived | premium features |

Tools: Harness Feature Flags (module of the Harness platform), LaunchDarkly, Unleash, Flagsmith, and the vendor-neutral **OpenFeature** SDK API (CNCF) that lets you swap providers.

Senior concerns:
- **Flag debt**: every flag doubles the states to test. Give release flags an owner and expiry; fail lint when stale flags remain.
- **Evaluation location**: server-side evaluation keeps rules private and avoids flicker; for Next.js evaluate in middleware or Server Components and pass the result down, rather than flashing the old UI while a client SDK loads.
- **Consistency**: a user must get the same variant on every request - use deterministic hashing on a stable key.

## Deterministic bucketing

Hash `flagKey + userId` to a number in [0, 100) and compare with the rollout percentage. Including the flag key keeps rollouts independent (the same 10% of users is not always the guinea pig). Raising 10% to 20% keeps the original 10% in.

```js run
// FNV-1a 32-bit: simple, deterministic. Real SDKs use e.g. MurmurHash3 or SHA-1 based buckets.
function fnv1a(s) { let h = 0x811c9dc5; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
const bucket = (flag, user) => fnv1a(`${flag}:${user}`) % 10000 / 100; // 0.00 - 99.99
const users = Array.from({ length: 1000 }, (_, i) => `user-${i}`);
for (const pct of [10, 20, 50]) {
  const on = users.filter(u => bucket("new-checkout", u) < pct).length;
  console.log(`${pct}% rollout -> ${on} of 1000 users`);
}
const at10 = new Set(users.filter(u => bucket("new-checkout", u) < 10));
const at20 = new Set(users.filter(u => bucket("new-checkout", u) < 20));
console.log("everyone in 10% still in 20%:", [...at10].every(u => at20.has(u)));
```

## Dark launches

Run new code paths in production **without users seeing results**: e.g. shadow traffic (mirror requests to a new search service and compare responses, discarding them), or call the new backend from the front end but ignore the answer. Istio supports request mirroring. Watch for side effects: mirrored writes must not charge cards or send emails.

## Rollback vs roll forward

| | Rollback | Roll forward |
|---|---|---|
| Action | Redeploy previous artifact (or switch traffic back) | Ship a fix as a new version |
| Speed | Fast if automated; seconds with blue/green or flags | Depends on pipeline lead time |
| When it fails | Irreversible data/schema changes, external contracts already changed | Long pipelines, unclear root cause |

Default: **roll back first, debug later** when users are affected, unless data changes make the old version incompatible. Flags give a third option: turn the feature off.

## Expand/contract (parallel change) migrations

To rename `cart.total` to `cart.total_amount` without downtime and with safe rollback:

```text
1. expand   : add total_amount (nullable); deploy app v2 that writes both, reads old
2. migrate  : backfill total_amount in batches
3. switch   : deploy v3 that reads total_amount, still writes both
4. contract : after v3 is stable (no rollback to v2 needed), stop writing total, then drop it
```

Each step is backward compatible with the previous app version, so any single deploy can be rolled back. Liquibase/Flyway run the DDL; long backfills run as jobs, not in app startup.

## Exercise: flag evaluation with rules

Implement `evaluate(flag, ctx)` with this order: if `flag.enabled` is false return `flag.offVariation`; then the first matching rule in `flag.rules` (each `{ attr, in: [...], variation }`) wins; otherwise percentage rollout: return `flag.rollout.variation` if `bucket(flag.key, ctx.userId) < flag.rollout.percent` else `flag.defaultVariation`.

```js exercise id=flag-eval
function fnv1a(s) { let h = 0x811c9dc5; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
const bucket = (flag, user) => fnv1a(`${flag}:${user}`) % 10000 / 100;
function evaluate(flag, ctx) {
  // TODO
  return flag.defaultVariation;
}
const flag = {
  key: "new-checkout", enabled: true, offVariation: "old", defaultVariation: "old",
  rules: [{ attr: "email", in: ["qa@shop.test"], variation: "new" }, { attr: "country", in: ["NZ"], variation: "new" }],
  rollout: { percent: 30, variation: "new" },
};
console.log(evaluate(flag, { userId: "u1", email: "qa@shop.test", country: "DE" }));
console.log(evaluate(flag, { userId: "u2", country: "NZ" }));
console.log(evaluate({ ...flag, enabled: false }, { userId: "u2", country: "NZ" }));
const sample = Array.from({ length: 200 }, (_, i) => evaluate(flag, { userId: `user-${i}`, country: "DE" }));
console.log(sample.filter(v => v === "new").length);
```

```text expect id=flag-eval
new
new
old
57
```

```js solution id=flag-eval
function fnv1a(s) { let h = 0x811c9dc5; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
const bucket = (flag, user) => fnv1a(`${flag}:${user}`) % 10000 / 100;
function evaluate(flag, ctx) {
  if (!flag.enabled) return flag.offVariation;
  for (const r of flag.rules) if (r.in.includes(ctx[r.attr])) return r.variation;
  return bucket(flag.key, ctx.userId) < flag.rollout.percent ? flag.rollout.variation : flag.defaultVariation;
}
const flag = {
  key: "new-checkout", enabled: true, offVariation: "old", defaultVariation: "old",
  rules: [{ attr: "email", in: ["qa@shop.test"], variation: "new" }, { attr: "country", in: ["NZ"], variation: "new" }],
  rollout: { percent: 30, variation: "new" },
};
console.log(evaluate(flag, { userId: "u1", email: "qa@shop.test", country: "DE" }));
console.log(evaluate(flag, { userId: "u2", country: "NZ" }));
console.log(evaluate({ ...flag, enabled: false }, { userId: "u2", country: "NZ" }));
const sample = Array.from({ length: 200 }, (_, i) => evaluate(flag, { userId: `user-${i}`, country: "DE" }));
console.log(sample.filter(v => v === "new").length);
```

## Interview check

**Q: Deploy vs release?**
> Deploy installs code in an environment; release exposes the behaviour to users. Flags decouple them so you can deploy continuously and release by segment, percentage or schedule.

**Q: Why hash flag key plus user id?**
> Determinism (same user, same variant every request and across servers) and independence between flags. Increasing the percentage only adds users.

**Q: What is flag debt and how do you control it?**
> Stale flags multiply code paths and test combinations. Classify flags, set owners and expiry dates, alert on flags at 100% for N days, and remove them in a follow-up PR.

**Q: When is roll forward better than rollback?**
> When the release made irreversible changes (data migrations, external API contract changes) so the old version cannot run correctly, or when the fix is trivial and the pipeline is fast. Otherwise roll back first.

**Q: How do you rename a column with zero downtime?**
> Expand/contract: add the new column, dual-write, backfill, switch reads, then stop writing and drop the old column in a later release, so every step is compatible with the previous app version.
