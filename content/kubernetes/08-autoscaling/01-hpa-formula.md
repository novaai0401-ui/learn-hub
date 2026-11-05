---
title: HPA and the desired-replicas formula
description: The exact HPA algorithm, utilisation relative to requests, the 0.1 tolerance, multiple metrics, missing and unready Pods, and metrics-server.
minutes: 15
objectives:
  - Compute desiredReplicas from the formula, including tolerance and min/max clamps
  - Explain why HPA on CPU needs CPU requests
  - Explain multi-metric behaviour (max wins) and the handling of missing metrics
  - Write an autoscaling/v2 HPA
---

## Explain it like I'm 10

The Horizontal Pod Autoscaler adds or removes copies of your app based on how busy they are. It uses a simple formula: current copies times current usage divided by target usage, rounded up.

Think of a café that wants each cashier to serve about 6 customers a minute. If 4 cashiers are each serving 9, the manager calculates 4 times 9 divided by 6 = 6 cashiers needed, and calls in 2 more. If the numbers are only slightly off, the manager does nothing, to avoid constant changes.

Tiny example: 4 Pods, CPU target 50 percent of requests, current average 75 percent. Desired = ceil(4 times 75 divided by 50) = 6. If current were 52 percent, the ratio 1.04 is within the 0.1 tolerance, so no change. Usage is measured against requests, so a Pod with no CPU request cannot be scaled on CPU percentage.

Words to know:
- **HPA**: HorizontalPodAutoscaler, changes the replica count.
- **Target utilisation**: the average usage the HPA aims for.
- **Utilisation**: usage divided by request.
- **Tolerance**: a 10 percent band where no scaling happens.
- **ceil**: round up to the next whole number.
- **metrics-server**: the component providing CPU and memory usage.
- **Multiple metrics**: the HPA takes the highest result among them.

## The HPA object

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: { name: web }
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: web }
  minReplicas: 3
  maxReplicas: 30
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: { type: Utilization, averageUtilization: 70 }   # % of REQUESTS
    - type: Pods
      pods:
        metric: { name: http_requests_per_second }
        target: { type: AverageValue, averageValue: "50" }
```

The HPA controller (in kube-controller-manager) runs every **15 s** (`--horizontal-pod-autoscaler-sync-period`). CPU and
memory come from the **metrics.k8s.io** API, served by **metrics-server**. Custom metrics (`custom.metrics.k8s.io`,
`external.metrics.k8s.io`) need an adapter such as prometheus-adapter or KEDA.

## The formula

```text
desiredReplicas = ceil( currentReplicas * currentMetricValue / desiredMetricValue )
```

* **Utilisation is relative to the request.** 70% of a 500m request is 350m. **No CPU request means no CPU HPA**
  (status `FailedGetResourceMetric`, "missing request for cpu").
* **Tolerance:** if `|ratio - 1| <= 0.1` (default, the controller flag `--horizontal-pod-autoscaler-tolerance`), it does
  nothing. Per-HPA tolerance (`behavior.scaleUp.tolerance` / `behavior.scaleDown.tolerance`, gate
  `HPAConfigurableTolerance`) was alpha in 1.33, beta in 1.35 and **GA in 1.37**, so on current clusters you can set
  separate tolerances per direction.
* **Multiple metrics:** compute desired replicas for each, and **take the maximum**.
* Clamp to `[minReplicas, maxReplicas]`, then apply `behavior` (rate limits and stabilization, next lesson).
* **Missing metrics and unready Pods** are handled conservatively. When scaling up, Pods missing metrics are assumed
  at 0% and not-yet-ready Pods are excluded. When scaling down, missing Pods are assumed at 100%. This dampens
  flapping during rollouts.

```js run
function desired({ current, metric, target, min, max, tolerance = 0.1 }) {
  const ratio = metric / target;
  if (Math.abs(ratio - 1) <= tolerance) return { ratio: ratio.toFixed(2), desired: current, note: "within tolerance" };
  const raw = Math.ceil(current * ratio);
  return { ratio: ratio.toFixed(2), raw, desired: Math.min(max, Math.max(min, raw)) };
}
console.log(desired({ current: 4, metric: 140, target: 70, min: 3, max: 30 }));  // 2x load
console.log(desired({ current: 4, metric: 75, target: 70, min: 3, max: 30 }));   // 7% over: ignored
console.log(desired({ current: 10, metric: 20, target: 70, min: 3, max: 30 }));  // scale down to floor
console.log(desired({ current: 20, metric: 210, target: 70, min: 3, max: 30 })); // capped by max
```

## The utilisation calculation in detail

For `Resource` metrics HPA computes **average utilisation = sum(usage) / sum(requests)** over the Pods that have
metrics. Sidecars count: container-level metrics (`type: ContainerResource`, GA in 1.30) let you target only the app
container, so a busy Envoy sidecar does not drive scaling.

## Exercise: multiple metrics and unready Pods

Implement `hpa(pods, spec)`. Pods are `{ cpuMilli, requestMilli, ready, rps }`.
1. CPU: utilisation over **ready** Pods only = `sum(cpu) / sum(request) * 100`. Desired = `ceil(readyCount * util / target)`.
2. RPS (Pods metric, AverageValue): average over ready Pods. Desired = `ceil(readyCount * avg / target)`.
3. Apply tolerance 0.1 to each metric separately (inside tolerance, that metric proposes the **current total**
   replica count).
4. Take the max and clamp to `[min, max]`.
Print `cpu=<n> rps=<n> final=<n>`.

```js exercise id=hpa-multi
function hpa(pods, spec) {
  // TODO
  return "";
}
const spec = { cpuTarget: 70, rpsTarget: 50, min: 2, max: 20 };
const pods = [
  { cpuMilli: 450, requestMilli: 500, ready: true, rps: 40 },
  { cpuMilli: 400, requestMilli: 500, ready: true, rps: 55 },
  { cpuMilli: 380, requestMilli: 500, ready: true, rps: 60 },
  { cpuMilli: 0, requestMilli: 500, ready: false, rps: 0 },
];
console.log(hpa(pods, spec));
console.log(hpa(pods.map(p => ({ ...p, cpuMilli: p.cpuMilli / 4, rps: p.rps / 4 })), spec));
```

```text expect id=hpa-multi
cpu=4 rps=4 final=4
cpu=1 rps=1 final=2
```

```js solution id=hpa-multi
function hpa(pods, spec) {
  const ready = pods.filter(p => p.ready);
  const n = ready.length, total = pods.length;
  const propose = (ratio) => Math.abs(ratio - 1) <= 0.1 ? total : Math.ceil(n * ratio);
  const util = ready.reduce((s, p) => s + p.cpuMilli, 0) / ready.reduce((s, p) => s + p.requestMilli, 0) * 100;
  const avgRps = ready.reduce((s, p) => s + p.rps, 0) / n;
  const cpu = propose(util / spec.cpuTarget);
  const rps = propose(avgRps / spec.rpsTarget);
  const final = Math.min(spec.max, Math.max(spec.min, cpu, rps));
  return `cpu=${cpu} rps=${rps} final=${final}`;
}
const spec = { cpuTarget: 70, rpsTarget: 50, min: 2, max: 20 };
const pods = [
  { cpuMilli: 450, requestMilli: 500, ready: true, rps: 40 },
  { cpuMilli: 400, requestMilli: 500, ready: true, rps: 55 },
  { cpuMilli: 380, requestMilli: 500, ready: true, rps: 60 },
  { cpuMilli: 0, requestMilli: 500, ready: false, rps: 0 },
];
console.log(hpa(pods, spec));
console.log(hpa(pods.map(p => ({ ...p, cpuMilli: p.cpuMilli / 4, rps: p.rps / 4 })), spec));
```

**Simplification:** the real controller re-runs the calculation with unready Pods assumed at 0% and only scales up if
that still says to. Here they are just excluded.

## Interview check

**Q: Give the HPA formula.**
> `desired = ceil(current * currentMetric / targetMetric)`. Skip if the ratio is within the 0.1 tolerance, take the max across metrics, clamp to min and max, then apply the behavior policies.

**Q: 4 replicas at 140% CPU utilisation with a 70% target. What happens?**
> The ratio is 2, so the HPA wants `ceil(4 * 2) = 8`. Scale-up is immediate by default (no stabilization window). The default policy allows doubling, or +4 Pods, per 15 seconds, so it can go straight to 8.

**Q: My HPA shows `<unknown>/70%`. Why?**
> metrics-server is missing or unhealthy, or the Pods have no CPU requests (utilisation is relative to requests). It can also simply be too early after Pod start. Check `kubectl describe hpa` for events.

**Q: Can you use HPA and VPA together?**
> Not on the same resource metric. VPA changing CPU requests changes the utilisation that HPA targets, and they fight. It is fine to use HPA on custom metrics such as RPS or queue length alongside VPA on CPU and memory, or VPA in recommendation-only mode.

**Q: Why is memory usually a bad HPA metric?**
> Many runtimes (JVM, V8) do not release memory after load drops, so usage stays high and the HPA never scales down. Memory also does not grow with throughput the way CPU or RPS does. Prefer CPU, RPS, latency or queue depth.
