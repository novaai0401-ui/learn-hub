---
title: Logging - Vector, LokiStack and ClusterLogForwarder
description: The Red Hat OpenShift Logging 6 architecture, log types, forwarding to external systems, and app logging practices that make it work.
minutes: 13
objectives:
  - Describe Logging 6 components (collector, LokiStack, UI plugin)
  - Write a ClusterLogForwarder with inputs, filters and outputs
  - Know what changed from Logging 5 (Elasticsearch/Fluentd removal)
  - Apply app logging practices (stdout, JSON, no secrets)
---

## Explain it like I'm 10

Logs are the text messages apps and systems write as they work. OpenShift Logging collects them from every node, labels them, and forwards them to where you can search them, inside or outside the cluster.

Think of a school's lost-property system. Every classroom drops items in a box (each pod writes logs). A caretaker collects every box (the collector), labels each item by room and type, and delivers it: some to the school office, some to the town's lost-property centre (forwarders to different outputs).

Tiny example: a ClusterLogForwarder sends application logs from namespace "shop" to an external Loki, and audit logs to the security team's system. Because the shop app writes one JSON line per event with a level and request id, searching for all errors for request 42 takes seconds.

Words to know:
- **Log**: a timestamped text record of something that happened.
- **Application / infrastructure / audit logs**: the three log types.
- **Collector**: the agent on each node that gathers logs (Vector).
- **ClusterLogForwarder**: the object defining inputs, outputs and pipelines.
- **Output**: a destination such as Loki, Elasticsearch or Splunk.
- **Structured logging**: writing logs as JSON with named fields.
- **stdout**: the standard output stream apps should log to.

## Architecture

```text
node: container stdout/stderr -> CRI-O log files /var/log/pods/...
      journald, audit logs
         |
   collector DaemonSet (Vector)  -- configured by ClusterLogForwarder (Cluster Logging Operator)
         |
   outputs: LokiStack (Loki Operator, object storage) | Splunk | Elasticsearch | Kafka | CloudWatch | Google Cloud Logging | syslog | HTTP | OTLP
         |
   Console Observe > Logs (Cluster Observability Operator's logging UI plugin) queries LokiStack with tenancy
```

* **Red Hat OpenShift Logging 6.0** (late 2024) replaced the old `ClusterLogging` + `ClusterLogForwarder`
  `logging.openshift.io/v1` APIs with a single **`observability.openshift.io/v1` ClusterLogForwarder**, and removed
  the bundled Elasticsearch/Kibana and Fluentd collector. The collector is **Vector**; the default store is **Loki**
  via the Loki Operator's **LokiStack**.
* Log types: **application** (non-infra namespaces), **infrastructure** (`openshift-*`, `kube-*`, node journal),
  **audit** (API server audit, node auditd). Audit logs are not stored by default for compliance reasons; you forward
  them explicitly.
* The collector needs a service account with `collect-application-logs` / `collect-infrastructure-logs` /
  `collect-audit-logs` cluster roles.

```yaml
apiVersion: observability.openshift.io/v1
kind: ClusterLogForwarder
metadata: { name: collector, namespace: openshift-logging }
spec:
  serviceAccount: { name: collector }
  outputs:
    - name: default-lokistack
      type: lokiStack
      lokiStack:
        target: { name: logging-loki, namespace: openshift-logging }
        authentication: { token: { from: serviceAccount } }
    - name: splunk-audit
      type: splunk
      splunk:
        url: https://splunk.example.com:8088
        authentication: { token: { secretName: splunk-hec, key: hecToken } }
  filters:
    - name: drop-debug
      type: drop
      drop:
        - test:
            - field: .level
              matches: "debug"
  pipelines:
    - name: apps
      inputRefs: [application]
      filterRefs: [drop-debug]
      outputRefs: [default-lokistack]
    - name: audit
      inputRefs: [audit]
      outputRefs: [splunk-audit]
```

## App logging practices

* Log to **stdout/stderr**, not files in the container (file logs are not collected and fill ephemeral storage).
* Log **one JSON object per line** so fields (level, traceId) are parsed: `{"level":"info","msg":"order placed","traceId":"..."}`.
* Never log tokens, passwords or PII; add a filter if needed (Vector also supports `prune` filters).
* Include trace IDs to correlate with distributed tracing (Tempo, OpenTelemetry).
* `oc logs` reads from the node; logs of a deleted pod are only in the log store.

## Simulation: the forwarder routing

```js run
function classify(rec) {
  if (rec.source === "audit") return "audit";
  if (/^(openshift-|kube-)/.test(rec.namespace) || rec.source === "journal" || rec.namespace === "default") return "infrastructure";
  return "application";
}
function forward(records, clf) {
  const out = {};
  for (const r of records) {
    const type = classify(r);
    for (const p of clf.pipelines.filter(p => p.inputRefs.includes(type))) {
      if ((p.filterRefs ?? []).includes("drop-debug") && r.level === "debug") continue;
      for (const o of p.outputRefs) (out[o] ??= []).push(`${r.namespace ?? r.source}:${r.msg}`);
    }
  }
  return out;
}
const clf = { pipelines: [
  { inputRefs: ["application"], filterRefs: ["drop-debug"], outputRefs: ["lokistack"] },
  { inputRefs: ["audit"], outputRefs: ["splunk"] },
] };
const recs = [
  { namespace: "team-a", level: "info", msg: "order placed" },
  { namespace: "team-a", level: "debug", msg: "cache miss" },
  { namespace: "openshift-ingress", level: "info", msg: "reload" },
  { source: "audit", msg: "delete secret" },
];
console.log(forward(recs, clf));
```

Infrastructure logs go nowhere here because no pipeline lists them, which is a real and common misconfiguration.

## Exercise: classify namespaces

Print the log type for each namespace, comma-separated: `team-a`, `openshift-monitoring`, `kube-system`, `default`.

```js exercise id=log-type
function classify(ns) {
  // TODO: openshift-*, kube-*, default -> infrastructure; else application
  return "application";
}
console.log(["team-a", "openshift-monitoring", "kube-system", "default"].map(classify).join(","));
```

```text expect id=log-type
application,infrastructure,infrastructure,infrastructure
```

```js solution id=log-type
function classify(ns) {
  return /^(openshift-|kube-)/.test(ns) || ns === "default" ? "infrastructure" : "application";
}
console.log(["team-a", "openshift-monitoring", "kube-system", "default"].map(classify).join(","));
```

## Interview check

**Q: How does logging work on OpenShift 4 today?**

> Logging 6: the Cluster Logging Operator deploys a Vector collector DaemonSet configured by an
> `observability.openshift.io/v1` ClusterLogForwarder, which routes application, infrastructure and audit logs to
> LokiStack or external outputs; the console logging plugin queries Loki.

**Q: What changed in Logging 6?**

> The Elasticsearch/Kibana store and Fluentd collector were removed; the ClusterLogging CR is gone; a single
> ClusterLogForwarder API in `observability.openshift.io/v1` with an explicit service account replaces the old APIs.

**Q: Why are audit logs not in the default store?**

> They are sensitive and large; Red Hat requires you to forward them deliberately to a store with appropriate access
> control and retention.

**Q: Your app logs to /var/log/app.log inside the container. Problem?**

> They are not collected, they consume ephemeral storage and can get the pod evicted, and they vanish with the pod.
> Log to stdout in JSON.

**Q: How do you reduce logging cost?**

> Drop debug logs with filters, avoid high-volume noisy namespaces, set retention per tenant in LokiStack, and sample
> or aggregate chatty logs at the source.
