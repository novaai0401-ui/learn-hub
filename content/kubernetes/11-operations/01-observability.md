---
title: Logs, metrics-server and Prometheus
description: Container log flow and rotation, cluster-level logging with agents, metrics-server vs Prometheus, kube-state-metrics, ServiceMonitors, the golden signals and the alerts worth having.
minutes: 14
objectives:
  - Explain where container logs go and why stdout matters
  - Distinguish metrics-server, kube-state-metrics, cAdvisor and node-exporter
  - Write PromQL for restarts, throttling and error rate
  - Choose alerts that page on symptoms, not causes
---

## Explain it like I'm 10

Observability means being able to see what your apps and cluster are doing, mainly through logs (text messages) and metrics (numbers over time), so you can spot and fix problems.

Think of a car. The dashboard shows speed, fuel and temperature: metrics. The trip diary where the driver writes "strange noise at 10:05": logs. You glance at the dashboard all the time and read the diary when something looks wrong.

Tiny example: containers write logs to stdout; the kubelet stores and rotates them, and an agent on each node ships them to a central store. Prometheus scrapes metrics. A counter of requests went 100, 150, then reset to 20 after a restart; rate() understands the reset and still gives the right per-second speed. Golden signals: latency, traffic, errors and saturation.

Words to know:
- **Log**: a timestamped text line.
- **Log rotation**: replacing old log files to save space.
- **Logging agent**: ships logs from each node, like Fluent Bit or Vector.
- **metrics-server**: provides current CPU and memory for autoscaling.
- **Prometheus**: collects and stores metrics over time.
- **kube-state-metrics**: turns object states into metrics.
- **ServiceMonitor**: tells Prometheus what to scrape.
- **Counter / rate()**: an ever-growing number / its per-second speed.

## Logs

```text
app -> stdout/stderr -> container runtime -> /var/log/pods/<ns>_<pod>_<uid>/<container>/0.log (kubelet rotates, 10Mi x 5 default)
                                       \-> kubectl logs reads it through kubelet
DaemonSet agent (Fluent Bit / Vector / OTel Collector) tails /var/log/pods -> Loki / Elasticsearch / Splunk / cloud logging
```

* Log to **stdout as JSON**, one event per line. Do not write log files inside the container: they vanish with the
  container and fill the writable layer.
* `kubectl logs` only sees what is still on the node. Deleted Pods' logs are gone, so you need cluster-level logging.
* `kubectl logs --previous` shows the **last crashed** container instance: essential for CrashLoopBackOff.

```bash
kubectl logs deploy/web --all-containers --since=15m
kubectl logs web-5c6b8f9d4-abcde -c web --previous
kubectl logs -l app=web --prefix --tail=50
```

## Metrics: who provides what

| Source | Provides | Used by |
|---|---|---|
| **metrics-server** | Current CPU and memory per Pod and node (from kubelet/cAdvisor), **in-memory, no history** | `kubectl top`, HPA, VPA |
| **cAdvisor** (in kubelet) | Container usage: `container_cpu_usage_seconds_total`, `container_memory_working_set_bytes`, throttling | Prometheus |
| **kube-state-metrics** | Object **state**: `kube_pod_container_status_restarts_total`, `kube_deployment_status_replicas_available`, `kube_pod_status_phase` | Prometheus |
| **node-exporter** | Node OS: disk, filesystem, network | Prometheus |
| **App /metrics** | Request rate, errors, latency histograms (Micrometer for Spring, prom-client for Node) | Prometheus, HPA via adapter |

The **Prometheus Operator** (kube-prometheus-stack) adds `ServiceMonitor`/`PodMonitor` CRDs so teams declare scrape
targets by label, plus `PrometheusRule` for alerts. OpenShift ships this monitoring stack built in, with user-workload
monitoring.

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata: { name: api, labels: { release: kube-prometheus-stack } }
spec:
  selector: { matchLabels: { app: api } }
  endpoints: [{ port: http, path: /actuator/prometheus, interval: 30s }]
```

## PromQL worth knowing

```text
# restarts in the last hour
increase(kube_pod_container_status_restarts_total{namespace="shop"}[1h]) > 0
# CPU throttling ratio
sum(rate(container_cpu_cfs_throttled_periods_total[5m])) by (pod) / sum(rate(container_cpu_cfs_periods_total[5m])) by (pod)
# memory close to limit
container_memory_working_set_bytes / on(pod, container) kube_pod_container_resource_limits{resource="memory"} > 0.9
# error ratio (golden signal)
sum(rate(http_server_requests_seconds_count{status=~"5.."}[5m])) / sum(rate(http_server_requests_seconds_count[5m]))
# p99 latency
histogram_quantile(0.99, sum(rate(http_server_requests_seconds_bucket[5m])) by (le))
```

`working_set_bytes` is what the OOM killer and eviction look at, not `usage_bytes`, which includes reclaimable cache.

**Page on symptoms** (error rate, latency SLO burn, availability). Send causes (restarts, throttling, node disk)
to dashboards and tickets.

## Simulation: rate() and increase() on a counter with a reset

Counters reset when a container restarts. `rate()` detects a drop and treats it as a reset.
**Simplification:** no extrapolation to the window edges, which Prometheus does.

```js run
function increase(samples) {
  let inc = 0;
  for (let i = 1; i < samples.length; i++) {
    const d = samples[i].v - samples[i - 1].v;
    inc += d >= 0 ? d : samples[i].v;      // reset: counter restarted from 0
  }
  return inc;
}
const s = [{ t: 0, v: 100 }, { t: 60, v: 160 }, { t: 120, v: 220 }, { t: 180, v: 30 }, { t: 240, v: 90 }];
const inc = increase(s);
console.log("increase:", inc, " rate/s:", (inc / (s.at(-1).t - s[0].t)).toFixed(3));
```

## Exercise: SLO burn rate

Given request counts per minute (`{ total, errors }`) and an SLO of 99.9% availability, compute the error ratio over
the window and the **burn rate** = errorRatio / (1 - SLO). Page if the burn rate over the last 5 minutes > 14.4
**and** over the full window > 14.4 (multi-window alerting). Print the burn rates to 1 decimal and `PAGE`/`ok`.

```js exercise id=burn-rate
function burn(minutes, slo) {
  // TODO: return burn rate for the given slice
  return 0;
}
const data = [
  ...Array(55).fill({ total: 1000, errors: 2 }),
  ...Array(5).fill({ total: 1000, errors: 40 }),
];
const long = burn(data, 0.999), short = burn(data.slice(-5), 0.999);
console.log(long.toFixed(1), short.toFixed(1), long > 14.4 && short > 14.4 ? "PAGE" : "ok");
const worse = [...Array(30).fill({ total: 1000, errors: 20 }), ...Array(30).fill({ total: 1000, errors: 30 })];
const l2 = burn(worse, 0.999), s2 = burn(worse.slice(-5), 0.999);
console.log(l2.toFixed(1), s2.toFixed(1), l2 > 14.4 && s2 > 14.4 ? "PAGE" : "ok");
```

```text expect id=burn-rate
5.2 40.0 ok
25.0 30.0 PAGE
```

```js solution id=burn-rate
function burn(minutes, slo) {
  const t = minutes.reduce((s, m) => s + m.total, 0), e = minutes.reduce((s, m) => s + m.errors, 0);
  return (e / t) / (1 - slo);
}
const data = [
  ...Array(55).fill({ total: 1000, errors: 2 }),
  ...Array(5).fill({ total: 1000, errors: 40 }),
];
const long = burn(data, 0.999), short = burn(data.slice(-5), 0.999);
console.log(long.toFixed(1), short.toFixed(1), long > 14.4 && short > 14.4 ? "PAGE" : "ok");
const worse = [...Array(30).fill({ total: 1000, errors: 20 }), ...Array(30).fill({ total: 1000, errors: 30 })];
const l2 = burn(worse, 0.999), s2 = burn(worse.slice(-5), 0.999);
console.log(l2.toFixed(1), s2.toFixed(1), l2 > 14.4 && s2 > 14.4 ? "PAGE" : "ok");
```

A short spike alone does not page, and a sustained burn does. That is the point of multi-window alerts.

## Interview check

**Q: metrics-server vs Prometheus?**
> metrics-server holds only the latest CPU and memory samples in memory, to serve the metrics API for `kubectl top`, HPA and VPA. Prometheus scrapes and stores time series with history and labels, for dashboards and alerts. You usually run both.

**Q: Where do `kubectl logs` come from, and why can logs disappear?**
> From files kubelet and the runtime keep on the node under `/var/log/pods`. They are rotated, and they are deleted with the Pod or when the node goes away. Ship them with a DaemonSet agent.

**Q: What is kube-state-metrics for?**
> It exposes the state of Kubernetes objects as metrics: replicas desired and available, restarts, Pod phase, resource requests and limits. That lets you alert on "Deployment has 0 available replicas" rather than only on raw usage.

**Q: Which memory metric matters for OOM?**
> `container_memory_working_set_bytes`, which is usage minus inactive file cache. That is what kubelet eviction and the limit enforcement roughly track. `usage_bytes` includes reclaimable cache and overstates the risk.

**Q: What would you alert on for a Next.js plus Spring Boot service?**
> Page on symptoms: availability and error-rate SLO burn, and p95/p99 latency at the edge (Gateway or Ingress) and at the API. Ticket or dashboard on causes: restarts, OOMKills, throttling, HPA at max, PVC near full, certificate expiry.
