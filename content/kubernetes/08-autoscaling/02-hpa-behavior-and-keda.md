---
title: HPA behavior, custom metrics and KEDA
description: Stabilization windows and scaling policies, flapping, scaling on Prometheus metrics with an adapter, and KEDA's event-driven scaling including scale to zero.
minutes: 13
objectives:
  - Configure scaleUp and scaleDown behavior with stabilization windows and policies
  - Explain how the stabilization window picks a recommendation
  - Know how custom and external metrics reach the HPA
  - Explain KEDA ScaledObjects and scale-to-zero
---

## Explain it like I'm 10

The HPA can be tuned so it does not scale up and down too nervously. It can also scale on metrics other than CPU, such as queue length. KEDA extends this to event sources and can even scale an app down to zero.

Think of a lifeguard team at a pool. When a crowd arrives, more lifeguards come quickly. But when the crowd thins, the manager waits 5 minutes before sending anyone home, in case it was just a short gap. That waiting time is a stabilization window. Without it, lifeguards would be called and sent home again and again (flapping).

Tiny example: scaleDown stabilizationWindowSeconds 300 and a policy "remove at most 10 percent per minute". scaleUp allows doubling every 15 seconds. A Prometheus adapter exposes "requests per second" for the HPA. KEDA watches a Kafka topic's lag and scales a consumer from 0 to 8 Pods when messages appear, and back to 0 when idle.

Words to know:
- **behavior**: the HPA section configuring scaling speed.
- **Stabilization window**: how long to look back before scaling, to avoid flapping.
- **Scaling policy**: limits like "at most N Pods or P percent per period".
- **Flapping**: scaling up and down repeatedly.
- **Custom / external metrics**: metrics from inside / outside the cluster.
- **Metrics adapter**: exposes Prometheus metrics to the HPA.
- **KEDA**: Kubernetes Event-Driven Autoscaling.
- **Scale to zero**: running no Pods when there is no work.

## Behavior

```yaml
spec:
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 0          # default 0: react immediately
      selectPolicy: Max                       # Max (default) | Min | Disabled
      policies:
        - { type: Percent, value: 100, periodSeconds: 15 }   # defaults
        - { type: Pods,    value: 4,   periodSeconds: 15 }
    scaleDown:
      stabilizationWindowSeconds: 300        # default 300 s
      policies:
        - { type: Percent, value: 100, periodSeconds: 15 }   # default
```

* **Stabilization window:** the controller remembers its recommendations over the window. For scale-down it uses the
  **highest** recommendation in the window, so it only goes down once load has stayed low for the whole window. For
  scale-up with a window, it uses the **lowest**.
* **Policies** limit the rate of change per period. `selectPolicy: Max` picks the policy allowing the biggest change.

```js run
function stabilizedDown(history, windowSec, now) {
  const recent = history.filter(h => now - h.t <= windowSec);
  return Math.max(...recent.map(h => h.rec));
}
const history = [
  { t: 0, rec: 10 }, { t: 60, rec: 4 }, { t: 120, rec: 3 }, { t: 180, rec: 6 }, { t: 240, rec: 3 }, { t: 400, rec: 3 },
];
for (const now of [240, 400, 500])
  console.log(`t=${now}: window max = ${stabilizedDown(history.filter(h => h.t <= now), 300, now)}`);
```

## Custom and external metrics

```text
 app /metrics --> Prometheus --> prometheus-adapter --> custom.metrics.k8s.io  --> HPA (type: Pods / Object)
 SQS / Kafka lag / Cron   --> KEDA metrics server  --> external.metrics.k8s.io --> HPA (type: External)
```

Only **one** adapter can serve `external.metrics.k8s.io` in a cluster (it is a single APIService), which is a common
clash between KEDA and other adapters.

## KEDA

KEDA (CNCF graduated) adds `ScaledObject` and `ScaledJob` CRDs with 60+ scalers (Kafka lag, RabbitMQ, SQS,
Prometheus, Cron, HTTP via an add-on). It **creates and manages an HPA for you**, and handles **0 to 1** itself. Plain HPA scale to zero
(`minReplicas: 0`, gate `HPAScaleToZero`) was alpha for years and became **beta and on by default in 1.37**; it needs
Object or External metrics, because with zero Pods there is no Pod metric to read. KEDA is still the usual answer for
event sources, activation thresholds and older clusters. The replica maths and Karpenter consolidation are practised
in [KEDA and Karpenter in practice](/learn/kubernetes/08-autoscaling/04-keda-and-karpenter-in-practice).

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata: { name: orders-consumer }
spec:
  scaleTargetRef: { name: orders-consumer }
  minReplicaCount: 0
  maxReplicaCount: 24          # no more than partitions: extra consumers sit idle
  cooldownPeriod: 300
  triggers:
    - type: kafka
      metadata:
        bootstrapServers: kafka:9092
        consumerGroup: orders
        topic: orders
        lagThreshold: "100"
```

## Exercise: apply scale-up policies

Implement the scale-up limit: given `current` and the HPA's `desired`, compute the max allowed this period across
policies (`Percent`: `ceil(current * value / 100)` extra Pods; `Pods`: `value` extra Pods), using `selectPolicy: Max`.
Return `min(desired, current + allowed)`. Show the default policies taking 2 Pods to 40 over successive 15 s periods.

```js exercise id=hpa-scaleup-policy
function limitUp(current, desired, policies) {
  // TODO
  return desired;
}
const policies = [{ type: "Percent", value: 100 }, { type: "Pods", value: 4 }];
let r = 2; const steps = [r];
while (r < 40) { r = limitUp(r, 40, policies); steps.push(r); }
console.log(steps.join(" -> "));
console.log(limitUp(10, 13, policies));
```

```text expect id=hpa-scaleup-policy
2 -> 6 -> 12 -> 24 -> 40
13
```

```js solution id=hpa-scaleup-policy
function limitUp(current, desired, policies) {
  const allowed = Math.max(...policies.map(p => p.type === "Percent" ? Math.ceil(current * p.value / 100) : p.value));
  return Math.min(desired, current + allowed);
}
const policies = [{ type: "Percent", value: 100 }, { type: "Pods", value: 4 }];
let r = 2; const steps = [r];
while (r < 40) { r = limitUp(r, 40, policies); steps.push(r); }
console.log(steps.join(" -> "));
console.log(limitUp(10, 13, policies));
```

**Simplification:** the real controller measures changes over a sliding `periodSeconds` window of past scaling
events, not discrete steps.

## Interview check

**Q: Why does my HPA scale down so slowly?**
> The default `scaleDown.stabilizationWindowSeconds` is 300. It takes the highest recommendation of the last 5 minutes, so load must stay low for 5 minutes before it scales down. That prevents flapping. Tune it per service.

**Q: How do you scale on Kafka consumer lag?**
> With KEDA's Kafka scaler (a ScaledObject with `lagThreshold`), or by exposing the lag via Prometheus and prometheus-adapter as an External metric. Cap max replicas at the partition count.

**Q: Can HPA scale to zero?**
> Since 1.37, yes: `HPAScaleToZero` is beta and on by default, so `minReplicas: 0` works with Object or External metrics (a Pod metric cannot wake a workload that has no Pods). Before 1.37 it needed the alpha gate. KEDA handles 0 to 1 and 1 to 0 itself, with an activation threshold, and hands 1 to N to the HPA it manages, which is why it is still common.

**Q: How do you protect against a sudden scale-up overwhelming the database?**
> Set `scaleUp` policies (for example +2 Pods per 60s), a sensible `maxReplicas`, and connection pool limits per Pod. Remember that total DB connections = replicas x pool size. Add a pooler such as PgBouncer.

**Q: What does `selectPolicy: Disabled` do?**
> It turns off scaling in that direction. A common use is `scaleDown.selectPolicy: Disabled` during an event, or for workloads where scale-down is handled manually.
