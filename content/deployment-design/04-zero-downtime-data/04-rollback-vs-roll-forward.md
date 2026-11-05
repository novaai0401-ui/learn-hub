---
title: Rollback vs roll forward
description: A decision procedure, why rollback is not always safe, and what to prepare before you ever need it.
minutes: 11
objectives:
  - Decide when to roll back, roll forward or flip a flag
  - Explain when rollback is itself dangerous
---

## Explain it like I'm 10

When a deploy goes wrong you can roll back (go back to the old version) or roll forward (quickly ship a fix). This lesson gives a way to decide, and explains why rolling back is not always safe.

Think of baking. If you added too much salt to the dough, you might go back to yesterday's dough in the fridge (roll back). But if you already cut the dough into rolls and baked half, going back is not possible; you fix the recipe and bake a new batch (roll forward).

Tiny example: v2 is slow but did not change any data: roll back in 2 minutes. v2 already wrote rows in a new format that v1 cannot read: rolling back would break v1, so you roll forward with a hotfix, or turn the feature off with a flag.

Words to know:
- **Rollback**: return to the previous version.
- **Roll forward**: fix the problem by deploying a newer version.
- **Data migration**: a change in how data is stored.
- **One-way change**: something that cannot be undone, like deleting data.
- **Hotfix**: an urgent small fix.
- **Rehearsed rollback**: a rollback you have practised before you need it.

**Mitigate first, diagnose later.** In an incident the objective is to stop user pain, and the fastest safe action usually wins.

| Situation | Action |
|---|---|
| Behaviour behind a flag | Flip the flag |
| Recent deploy, compatible data | Roll back |
| Data already written in a new format | Roll forward, or repair |
| One-way migration ran | Roll forward |
| Fix is one line and pipeline takes 5 min, rollback 20 | Roll forward |
| A security fix was in the release | Roll forward, since rollback reopens the hole |

Rollback is dangerous if the older version cannot read new data, if a dependency has changed, or if it has not run recently and its image has expired from a registry or relies on old secrets. **Test it**: rehearse rollback in staging, and keep prior artifacts and configuration.

GitOps note: rollback means `git revert`, otherwise the controller restores the bad state (CI/CD track, `09-gitops-argocd/03-drift-self-heal-and-rollouts`).

```js run
const faster = (rollbackMin, fixMin) => rollbackMin <= fixMin ? "rollback" : "forward";
console.log(faster(3, 25), faster(20, 5));
```

## Exercise: incident action

```js exercise id=action
// Priority: hasFlag -> "flag"; dataIncompatible or securityFix -> "forward";
// else rollbackMin <= fixMin -> "rollback", else "forward".
function act(c) {
  return ""; // TODO
}
const b = { hasFlag: false, dataIncompatible: false, securityFix: false, rollbackMin: 5, fixMin: 30 };
console.log(act({ ...b, hasFlag: true }));
console.log(act({ ...b, dataIncompatible: true }));
console.log(act(b));
console.log(act({ ...b, rollbackMin: 40 }));
```

```text expect id=action
flag
forward
rollback
forward
```

```js solution id=action
function act(c) {
  if (c.hasFlag) return "flag";
  if (c.dataIncompatible || c.securityFix) return "forward";
  return c.rollbackMin <= c.fixMin ? "rollback" : "forward";
}
const b = { hasFlag: false, dataIncompatible: false, securityFix: false, rollbackMin: 5, fixMin: 30 };
console.log(act({ ...b, hasFlag: true }));
console.log(act({ ...b, dataIncompatible: true }));
console.log(act(b));
console.log(act({ ...b, rollbackMin: 40 }));
```

## Interview check

**Q: Is rollback always the safest option?**
> No. It can break on newer data, reopen a vulnerability, or be slower than a fix. It is safest only if tested and compatible.

**Q: Automatic rollback: what could go wrong?**
> False triggers from noisy metrics or an unrelated outage, and flapping. Bound it to one action per release and alert a human.

**Q: Bad data was written for 30 minutes. What now?**
> Stop the writes, identify affected rows from logs or audit tables, fix forward with a script, and notify if needed. A rollback does not repair data.

**Q: How do you make rollback fast?**
> Retain artifacts, keep prior config, use small compatible changes, and exercise the path regularly.

**Q: Does rollback count against DORA metrics?**
> Yes: a release requiring immediate intervention is a change failure, and recovery time runs until it is restored.
