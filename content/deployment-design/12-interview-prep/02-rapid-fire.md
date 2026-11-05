---
title: Rapid-fire drill
description: Forty short questions across the track.
minutes: 15
objectives:
  - Answer concisely under time pressure
---

## Explain it like I'm 10

This lesson is a quick-fire drill: forty short questions from across the deployment design track, each with a one or two sentence answer.

Think of times-tables practice. You already know how multiplication works; the drill makes the answers come out instantly, so in a real test you can spend your thinking time on the hard problems.

Tiny example: "What does maxUnavailable control?" How many copies may be not ready during a rolling update. "What is a burn rate of 1?" Using the error budget exactly over the whole window. "Why build once?" So the thing you tested is exactly the thing you run. If any answer takes more than a few seconds, go back to that lesson.

Words to know (quick reminders):
- **maxSurge / maxUnavailable**: extra copies allowed / missing copies allowed.
- **Canary analysis**: deciding statistically whether the new version is worse.
- **Feature flag**: a runtime switch for behaviour.
- **Readiness / liveness**: ready for traffic / still alive.
- **Burn rate**: speed of using the error budget.
- **Drift**: reality differing from declared state.

| # | Question | Answer |
|---|---|---|
| 1 | Immutable infra? | Replace, never patch |
| 2 | Why digests? | Tags can move |
| 3 | Twelve-factor config? | In the environment |
| 4 | When recreate? | Versions cannot coexist |
| 5 | maxSurge and maxUnavailable both 0? | Rejected |
| 6 | Blue-green weakness? | Shared state, full exposure, cost |
| 7 | Canary weakness? | Low traffic, skew |
| 8 | Shadow risk? | Side effects |
| 9 | A/B rule of thumb? | 16p(1-p)/d² per arm |
| 10 | Monotonic rollout? | Raising % keeps prior users |
| 11 | Ring? | Staged populations with bake |
| 12 | Rename a column? | Expand/contract |
| 13 | Postgres safe index? | CREATE INDEX CONCURRENTLY |
| 14 | Why lock_timeout? | Avoid queues behind waiting DDL |
| 15 | GitOps rollback? | git revert |
| 16 | Four GitOps principles? | Declarative, versioned, pulled, reconciled |
| 17 | `-/+` in plan? | Replace |
| 18 | State contains? | Resource mapping, maybe secrets |
| 19 | CI cloud auth? | OIDC short-lived |
| 20 | SLSA L2? | Hosted, signed provenance |
| 21 | Keyless signing? | OIDC, Fulcio, Rekor |
| 22 | Liveness failure? | Restart |
| 23 | Grace includes preStop? | Yes |
| 24 | HPA formula? | ceil(cur × metric/target) |
| 25 | 99.9% in 30 days? | 43.2 minutes |
| 26 | Two regions need? | Under 50% load each |
| 27 | Burn 14.4? | 2% of budget per hour |
| 28 | Toil cap? | 50% |
| 29 | IC does? | Coordinates |
| 30 | Fifth DORA metric? | Deployment rework rate |
| 31 | Does a rolling update obey a PDB? | No, only evictions do |
| 32 | preStop sleep stable in? | Kubernetes 1.34 |
| 33 | `use_lockfile` GA? | Terraform 1.11 |
| 34 | Terraform licence from 1.6? | BUSL 1.1 |
| 35 | Pilot light vs warm standby? | Warm can serve at once |
| 36 | Failover uses which plane? | Data plane |
| 37 | Common-cause effect? | Can cost a whole nine |
| 38 | Short alert window? | 1/12 of the long one |
| 39 | Google Cloud pillars? | Six |
| 40 | SLSA v1.2 tracks? | Build and Source |

```js run
const q = 40, secs = 10;
console.log(`${(q * secs / 60).toFixed(1)} minutes at ${secs}s each`);
```

## Exercise: predict

```js exercise id=pred
// Fill in the numbers: burn 14.4 for one hour of 720 as % (no decimals),
// and days a 30-day budget lasts at burn 6.
const pct = 0; // TODO
const days = 0; // TODO
console.log(pct, days);
```

```text expect id=pred
2 5
```

```js solution id=pred
const pct = Math.round(14.4 / 720 * 100);
const days = 30 / 6;
console.log(pct, days);
```

## Interview check

**Q: Why rapid fire?**
> Interviewers test recall before going deep; hesitating on basics costs credibility.

**Q: What if you blank?**
> Reason out loud from first principles, then give a bounded answer.

**Q: Precision or speed?**
> Precision with brevity; add the trade-off in a clause.

**Q: How do you practise?**
> Hide the answer column and speak.

**Q: How many should you know cold?**
> All forty here, since each maps to a lesson.
