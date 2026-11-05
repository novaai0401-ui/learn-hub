---
title: Shift-left and shift-right
description: Testing earlier in design and later in production, safely.
minutes: 10
objectives:
  - Define both directions
  - Use canaries and synthetic checks
  - Decide release rollback automatically
---

## Explain it like I'm 10

Shift-left means testing earlier, even during design, so problems are found when they are cheap to fix. Shift-right means safely testing and watching in real production, because some problems only show up with real users.

It is like building a sandcastle. Shift-left is checking the plan and the sand before you start. Shift-right is watching the castle as the tide comes in, with a bucket ready, because you cannot fully test the sea at home.

Tiny example: shift-left, the team writes example scenarios before coding. Shift-right, the new feature goes to 1 percent of users, then 10, then 50, then 100, and rolls back automatically if errors rise above 2 percent.

Words to know:
- Shift-left: moving testing earlier in development.
- Shift-right: testing and monitoring in production.
- Production: the real live system users use.
- Progressive rollout: giving a change to more users in steps.
- Feature flag: a switch that turns a feature on or off without a new release.
- Rollback: switching back to the previous version.
- Monitoring: watching a live system for problems.

## Shift-left

Move quality activities earlier: example mapping, static analysis, unit tests, contract tests, threat modelling, pre-commit hooks. It reduces rework.

## Shift-right

Pre-production can never mirror production traffic, data, and scale. So verify there too:

| Practice | Idea |
|---|---|
| Canary | Small % of traffic, compare metrics |
| Blue-green | Instant switch and switch back |
| Feature flags | Separate deploy from release |
| Shadow / dark launch | Mirror traffic, discard response |
| Synthetic monitoring | Scripted journeys, around the clock |
| A/B tests | Business validation |
| Chaos engineering | Inject failures to confirm resilience |
| SLO alerts, RUM | Real user signals |

Precautions: test accounts marked clearly, no real charges, kill switch, limited blast radius, data privacy.

See also [deployment design](/learn/deployment-design/01-principles/01-deploy-vs-release) for rollout depth.

```typescript run
function canary(base: number, cand: number, tolerance = 0.5) {
  return cand - base > tolerance ? "rollback" : "promote";
}
console.log("error% 0.2 vs 0.3:", canary(0.2, 0.3));
console.log("error% 0.2 vs 1.4:", canary(0.2, 1.4));
```

Shift-right does not replace shift-left. A canary limits damage, while early tests avoid it.

## Exercise: progressive rollout

Advance through the steps until error rate exceeds the limit. Print the final state.

```typescript exercise id=roll
const steps = [1, 5, 25, 100];
const errorAt: Record<number, number> = { 1: 0.1, 5: 0.2, 25: 2.0, 100: 0.1 };
function rollout(limit: number): string {
  return "TODO";
}
console.log(rollout(1));
console.log(rollout(5));
```

```text expect id=roll
rolled back at 25%
live at 100%
```

```typescript solution id=roll
const steps = [1, 5, 25, 100];
const errorAt: Record<number, number> = { 1: 0.1, 5: 0.2, 25: 2.0, 100: 0.1 };
function rollout(limit: number): string {
  for (const s of steps) if (errorAt[s] > limit) return `rolled back at ${s}%`;
  return "live at 100%";
}
console.log(rollout(1));
console.log(rollout(5));
```

## Interview check

**Q: What is shift-left?**
> Doing quality work earlier, in requirements, design and development.

**Q: What is shift-right?**
> Validating in production using progressive delivery, monitoring and experiments.

**Q: Canary versus blue-green?**
> Canary shifts traffic gradually with metric comparison. Blue-green switches all at once between two environments.

**Q: How do you test in production safely?**
> Flags, small blast radius, marked test data, automatic rollback.

**Q: Why are feature flags themselves a test risk?**
> Combinations multiply. Test key states, and delete old flags.
