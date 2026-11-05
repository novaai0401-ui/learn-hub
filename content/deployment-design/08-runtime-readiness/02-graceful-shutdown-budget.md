---
title: Graceful shutdown timing
description: The termination race, connection draining, and budgeting the grace period.
minutes: 12
objectives:
  - Order the steps of a graceful shutdown
  - Budget terminationGracePeriodSeconds
  - Explain why preStop is needed
---

## Explain it like I'm 10

When an app is stopped during a deploy, it should finish the requests it is already handling before it exits. That is graceful shutdown. There is a race: the app is told to stop at about the same time the traffic router is told to stop sending it requests, and these do not happen in a fixed order.

Think of a shop closing for the night. First you lock the front door so no new customers enter, then you serve everyone still inside, then you turn off the lights. If you turn off the lights first, customers are stranded mid-purchase.

Tiny example: the platform gives 30 seconds before force-killing. You spend 5 seconds waiting for routers to stop sending traffic, up to 20 seconds finishing in-flight requests, and keep 5 seconds spare. That adds up to the 30-second budget.

Words to know:
- **Graceful shutdown**: stopping cleanly without dropping work.
- **SIGTERM**: the polite "please stop" signal.
- **SIGKILL**: the forced stop after the grace period.
- **Grace period**: time allowed between SIGTERM and SIGKILL.
- **Connection draining**: letting existing connections finish.
- **In-flight request**: a request currently being handled.
- **preStop hook**: a step run before the stop signal, often a short wait.

On termination two things start at once: the EndpointSlice controller removes the pod from ready endpoints, and the kubelet begins stopping it, by running `preStop` if there is one and then sending SIGTERM. SIGTERM waits for `preStop`, but endpoint removal does not wait for either. kube-proxy, ingress controllers and cloud load balancers all learn late, so requests keep arriving. Without care users get 502s during every deploy. Docker's signal handling is in `06-running-containers/03-signals-pid1-graceful-shutdown`, and the Kubernetes track has the full sequence in `11-operations/03-zero-downtime-deploys`.

The application-level sequence:

1. Delay briefly (a `preStop` sleep) so endpoint removal propagates.
2. Fail readiness and stop accepting new work.
3. Finish in-flight requests, up to the deadline.
4. Commit consumer offsets and stop background work.
5. Close pools, flush telemetry, exit 0.

The budget: `grace >= preStop + longest request + cleanup`. The countdown starts **before** `preStop`, so the hook shares the budget. The Kubernetes docs' example: grace 60, a 55 s hook and 10 s to stop is 65 s, so the container is killed. A hook still running when grace expires gets a single 2 s extension. A hook that fails also gets the container killed, and a hung hook keeps the pod Terminating until grace runs out.

```yaml
terminationGracePeriodSeconds: 45
containers:
  - name: api
    lifecycle:
      preStop:
        sleep: { seconds: 10 }   # alpha 1.29, beta 1.30, stable 1.34; older clusters use exec
```

The `sleep` handler is run by the kubelet rather than inside the container, so it works on distroless images with no `sleep` binary. That is the reason it exists. A zero-second value is allowed as a no-op (KEP-4818), which suits a default a chart can switch off.

During the drain, EndpointSlices can mark a pod `terminating: true` with `serving: true`; proxies may use such endpoints when no ready ones remain, which softens a full-scale replacement.

WebSockets and long polls may need much more, or client reconnect with jitter so a rollout does not cause a thundering herd.

```js run
const steps = ["preStop", "SIGTERM", "stop accepting", "drain", "close pools", "exit"];
console.log(steps.join(" -> "));
```

## Exercise: grace budget

```js exercise id=grace
// Return minimum grace seconds, and "ok" or "SIGKILL risk" for the given setting.
function budget(preStop, longestReq, cleanup, grace) {
  return ""; // TODO: e.g. "45 ok"
}
console.log(budget(10, 30, 5, 45));
console.log(budget(10, 30, 5, 30));
```

```text expect id=grace
45 ok
45 SIGKILL risk
```

```js solution id=grace
function budget(preStop, longestReq, cleanup, grace) {
  const need = preStop + longestReq + cleanup;
  return `${need} ${grace >= need ? "ok" : "SIGKILL risk"}`;
}
console.log(budget(10, 30, 5, 45));
console.log(budget(10, 30, 5, 30));
```

## Exercise: termination timeline

```js exercise id=term
// preStop runs first, then SIGTERM. The app needs `drain` seconds after SIGTERM.
// Return "sigterm@T exit@T" if it exits inside grace, "sigterm@T sigkill@G" if not.
// If preStop alone reaches grace there is no SIGTERM: "sigkill@G+2" (the one-off extension).
function term(preStop, drain, grace) {
  return ""; // TODO
}
console.log(term(10, 30, 45));
console.log(term(10, 40, 45));
console.log(term(60, 5, 45));
```

```text expect id=term
sigterm@10 exit@40
sigterm@10 sigkill@45
sigkill@47
```

```js solution id=term
function term(preStop, drain, grace) {
  if (preStop >= grace) return `sigkill@${grace + 2}`;
  const exit = preStop + drain;
  return exit <= grace ? `sigterm@${preStop} exit@${exit}` : `sigterm@${preStop} sigkill@${grace}`;
}
console.log(term(10, 30, 45));
console.log(term(10, 40, 45));
console.log(term(60, 5, 45));
```

## Interview check

**Q: Why do users see 502s during deploys?**
> Endpoint removal and shutdown start together, so the pod stops listening while proxies still route to it. A `preStop` sleep longer than propagation keeps it serving meanwhile; then SIGTERM stops new work and drains. If 502s persist, check the keep-alive timeouts between the load balancer and the app.

**Q: Does preStop extend the grace period?**
> No. The countdown starts before the hook, so hook plus shutdown must fit, with only a single 2 s extension if the hook overruns. Raising the sleep without raising grace silently steals drain time.

**Q: How do you shut down a queue consumer?**
> Stop polling, finish or requeue current messages, commit offsets, exit. Processing must be idempotent since delivery may repeat.

**Q: What of PID 1?**
> A shell entrypoint may not forward SIGTERM. Use exec-form commands or an init, so the app receives it.

**Q: How do you handle WebSockets on deploy?**
> Drain gradually, send a reconnect hint, and have clients retry with jittered backoff.
