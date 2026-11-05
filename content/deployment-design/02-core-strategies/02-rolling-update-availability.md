---
title: Rolling update availability
description: Simulating maxSurge and maxUnavailable to see peak pods, minimum capacity, and how long a rollout takes.
minutes: 14
objectives:
  - Derive the availability floor and capacity ceiling of a rollout
  - Simulate a rolling update tick by tick
  - Size surge against capacity headroom
---

## Explain it like I'm 10

A rolling update replaces old copies of an app with new ones a few at a time, so the service stays up. Two dials control it: how many extra copies you may add, and how many may be missing at once.

Think of swapping the players on a football team one by one during a match. maxSurge is how many extra players may briefly stand on the pitch. maxUnavailable is how many positions may be empty at once. More extras means faster swaps but more crowding; more empty spots means faster swaps but weaker defence for a moment.

Tiny example: 10 copies, maxSurge 2, maxUnavailable 1. At peak you may have 12 running, and never fewer than 9 ready. Each step adds new copies, waits until they are ready, then removes old ones, so if each new copy takes 30 seconds to be ready the whole rollout takes several minutes.

Words to know:
- **Replica / pod**: one running copy of the app.
- **maxSurge**: extra copies allowed above the desired count.
- **maxUnavailable**: copies allowed to be not ready during the update.
- **Ready**: passing its readiness check and able to take traffic.
- **Peak pods / minimum capacity**: most copies at once / fewest ready at once.

## The two bounds

For desired replicas `N`, Kubernetes keeps total pods at or below `N + maxSurge` and available pods at or above `N - maxUnavailable`. Both cannot be 0, because then nothing could move. The real controller is taught in the Kubernetes track (`04-workloads/01-deployments-rolling-update`); here is the design consequence.

- `maxUnavailable` spends **capacity**: if you run at 80% utilisation with 10 pods and lose 3, the remaining 7 run at 114%, and the rollout itself causes an outage.
- `maxSurge` spends **money and quota**: it needs spare nodes and more database connections. Ten surge pods with a pool of 20 each is 200 extra connections.

So `maxSurge: 25%, maxUnavailable: 0` is the usual choice for a capacity-sensitive service, at the price of needing headroom.

```yaml
strategy:
  type: RollingUpdate
  rollingUpdate: { maxSurge: 25%, maxUnavailable: 0 }
minReadySeconds: 30   # a new pod must stay ready this long to count as available
```

## Tick-by-tick model

Each tick the simulation kills what the floor permits, starts what the ceiling permits, and those new pods become ready by the next tick. It simplifies reality: real pods have varied startup times and can fail.

```js run
function roll(N, surge, unavail) {
  const max = N + surge, min = N - unavail;
  let old = N, fresh = 0, t = 0;
  while (old > 0 || fresh < N) {
    t++;
    old -= Math.min(old, Math.max(0, old + fresh - min));
    const start = Math.min(max - old - fresh, N - fresh);
    fresh += start;
    console.log(`t${t} old=${old} new=${fresh}`);
  }
}
roll(4, 1, 0);
```

## Exercise: rollout report

```js exercise id=roll
// Using the model above, return "ticks peak floor" where peak is the largest total
// after new pods are ready, and floor is the lowest total right after killing.
// Return "invalid" if surge and unavail are both 0.
function report(N, surge, unavail) {
  return ""; // TODO
}
console.log(report(4, 1, 0));
console.log(report(4, 0, 1));
console.log(report(4, 0, 0));
```

```text expect id=roll
5 5 4
4 4 3
invalid
```

```js solution id=roll
function report(N, surge, unavail) {
  if (surge === 0 && unavail === 0) return "invalid";
  const max = N + surge, min = N - unavail;
  let old = N, fresh = 0, t = 0, peak = N, floor = N;
  while (old > 0 || fresh < N) {
    t++;
    old -= Math.min(old, Math.max(0, old + fresh - min));
    floor = Math.min(floor, old + fresh);
    fresh += Math.min(max - old - fresh, N - fresh);
    peak = Math.max(peak, old + fresh);
  }
  return `${t} ${peak} ${floor}`;
}
console.log(report(4, 1, 0));
console.log(report(4, 0, 1));
console.log(report(4, 0, 0));
```

## Interview check

**Q: Why might a rolling update fail with 3 replicas and `maxUnavailable: 1`?**
> You run at 67% capacity during the rollout. If the service normally sits above that, the remaining pods overload, fail readiness, and the problem cascades.

**Q: Why use `minReadySeconds`?**
> To catch pods that pass readiness and then crash. It delays counting a pod as available, so a bad version stalls the rollout.

**Q: What does a rolling update require of the application?**
> Backward compatibility between adjacent versions for APIs, messages and schema, since both serve at once, and graceful shutdown.

**Q: A rollout hangs at 50%. Why?**
> New pods are not ready, so the available floor blocks further progress. This is the safety working. Look at `rollout status`, events and probes, then `rollout undo`, and set `progressDeadlineSeconds` to make it visible.

**Q: How does rolling rollback differ from blue-green rollback?**
> Rolling rollback is another rollout, taking the same minutes; blue-green moves a pointer back in seconds.
