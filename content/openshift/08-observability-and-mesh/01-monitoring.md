---
title: The monitoring stack and user workload monitoring
description: Platform Prometheus, Alertmanager and Thanos Querier, enabling user workload monitoring, ServiceMonitors, PrometheusRules and alert routing.
minutes: 14
objectives:
  - Describe the components in openshift-monitoring
  - Enable user workload monitoring and scrape an app with a ServiceMonitor
  - Write a PrometheusRule and know where alerts are routed
  - Explain why you must not add your own ServiceMonitors to the platform stack
---

## Explain it like I'm 10

Monitoring means collecting numbers about the cluster and apps over time, and raising alerts when something looks wrong. OpenShift ships one monitoring stack for the platform itself and lets you switch on a second one for your own apps.

Think of a hospital. Nurses check every patient's temperature and pulse regularly and write them on a chart (Prometheus collecting metrics). Rules say "if temperature is over 39 for 10 minutes, call the doctor" (an alert rule with "for"). The front desk decides which doctor to call, and avoids calling five doctors for the same issue (Alertmanager).

Tiny example: you enable user workload monitoring, add a ServiceMonitor so Prometheus scrapes your app's /metrics, and write a PrometheusRule: error rate above 5 percent for 10 minutes fires "HighErrors". A 3-minute blip does not fire because of the "for".

Words to know:
- **Metric**: a number measured over time.
- **Prometheus**: the system that collects and stores metrics.
- **Scrape**: Prometheus fetching metrics from a target.
- **ServiceMonitor**: tells Prometheus what to scrape.
- **PrometheusRule**: alert and recording rules.
- **Alertmanager**: groups and routes alerts.
- **Thanos Querier**: one query point across the platform and user stacks.

## Two stacks

The **Cluster Monitoring Operator** installs, preconfigured and supported:

```text
openshift-monitoring (platform)                     openshift-user-workload-monitoring (opt-in)
  prometheus-k8s (2 replicas, HA)                     prometheus-user-workload
  alertmanager-main                                   thanos-ruler-user-workload
  thanos-querier  <---- queries both ---------------> (and optionally its own alertmanager)
  kube-state-metrics, node-exporter, metrics-server
  prometheus-operator, telemeter-client
```

* Console **Observe** pages query **Thanos Querier**, which merges platform and user metrics, enforcing tenancy
  (developers only see their namespaces).
* Platform config: ConfigMap `cluster-monitoring-config` in `openshift-monitoring`. User workload config:
  `user-workload-monitoring-config` in `openshift-user-workload-monitoring`.
* Platform Prometheus retention defaults to 15 days on ephemeral storage unless you configure a PVC.
  Long-term storage: remote write to Thanos/Cortex/Grafana Mimir, or the Observability component of ACM.
* Grafana is no longer shipped for custom dashboards (the bundled one was removed in 4.11); use console dashboards or
  the community Grafana operator.

## Enable user workload monitoring

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: cluster-monitoring-config
  namespace: openshift-monitoring
data:
  config.yaml: |
    enableUserWorkload: true
    prometheusK8s:
      retention: 15d
      volumeClaimTemplate:
        spec: { resources: { requests: { storage: 100Gi } } }
```

Then in the app namespace:

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata: { name: web, namespace: team-a }
spec:
  selector: { matchLabels: { app: web } }
  endpoints:
    - port: metrics          # named Service port
      path: /metrics
      interval: 30s
---
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata: { name: web-alerts, namespace: team-a }
spec:
  groups:
    - name: web
      rules:
        - alert: WebHighErrorRate
          expr: sum(rate(http_requests_total{job="web",code=~"5.."}[5m])) / sum(rate(http_requests_total{job="web"}[5m])) > 0.05
          for: 10m
          labels: { severity: warning }
          annotations: { summary: "web 5xx above 5%" }
```

Users need roles such as `monitoring-edit` / `monitoring-rules-edit` in their namespace. Alerts from user rules
go to the platform Alertmanager unless you enable a separate user Alertmanager; routing to Slack/PagerDuty is set in
the `alertmanager-main` secret (or `AlertmanagerConfig` CRs per namespace, if enabled).

**Do not** create ServiceMonitors for your apps in `openshift-*` namespaces or modify the platform Prometheus: it is
unsupported and can be reverted by the operator.

## Simulation: an alert rule with "for"

```js run
// Evaluate `errorRate > 0.05 for 3 samples` over a series (one sample per evaluation interval).
function evalAlert(series, threshold, forSamples) {
  let pendingSince = null;
  return series.map((v, i) => {
    if (v <= threshold) { pendingSince = null; return `${i}: ${v} inactive`; }
    if (pendingSince === null) pendingSince = i;
    return `${i}: ${v} ${i - pendingSince + 1 >= forSamples ? "FIRING" : "pending"}`;
  });
}
evalAlert([0.01, 0.07, 0.08, 0.02, 0.06, 0.09, 0.11, 0.12], 0.05, 3).forEach(l => console.log(l));
```

The `for` clause stops a single spike from paging anyone: the condition must hold for consecutive evaluations.

## Exercise: rate of a counter

Prometheus `rate()` is roughly the increase per second over the window, handling counter resets. Given samples of
`http_requests_total` every 15 s, where the process restarted once (counter reset), print the per-second rate over the
whole window rounded to 2 decimals.

```js exercise id=prom-rate
const samples = [1000, 1030, 1060, 20, 50]; // 15s apart; reset after 1060
function rate(s, stepSec) {
  // TODO: sum increases, treating a drop as a reset (increase = new value), divide by elapsed seconds
  return 0;
}
console.log(rate(samples, 15).toFixed(2));
```

```text expect id=prom-rate
1.83
```

```js solution id=prom-rate
const samples = [1000, 1030, 1060, 20, 50];
function rate(s, stepSec) {
  let inc = 0;
  for (let i = 1; i < s.length; i++) inc += s[i] >= s[i - 1] ? s[i] - s[i - 1] : s[i];
  return inc / ((s.length - 1) * stepSec);
}
console.log(rate(samples, 15).toFixed(2));
```

Increases: 30 + 30 + 20 (after the reset the counter restarted from 0) + 30 = 110 requests over 60 s.

## Interview check

**Q: What does OpenShift monitoring include out of the box?**

> Platform Prometheus (HA pair), Alertmanager, Thanos Querier, kube-state-metrics, node-exporter, metrics-server and
> the Prometheus operator, managed by the Cluster Monitoring Operator, with default alerts and console dashboards.

**Q: How do developers monitor their own app?**

> An admin enables `enableUserWorkload: true`; developers create ServiceMonitor/PodMonitor and PrometheusRule objects in
> their namespace; queries go through Thanos Querier in the console Observe pages.

**Q: Why not add your ServiceMonitor to the platform Prometheus?**

> It is unsupported, can be overwritten by the operator, and mixes app load and cardinality into the stack that
> watches the cluster itself.

**Q: How do you keep metrics longer than 15 days?**

> Persistent storage with longer retention for short-term needs; remote write to a long-term store (Thanos, Mimir,
> ACM observability) for months.

**Q: What does `for: 10m` do in an alert rule?**

> The expression must be true on every evaluation for 10 minutes before the alert fires; until then it is pending,
> which filters out spikes.
