---
title: Continuous Verification
description: Harness CV with monitored services and health sources, the Verify step, analysis types and sensitivity, metric and log analysis, and its failure modes.
minutes: 15
objectives:
  - Configure a Verify step with a monitored service and health sources
  - Explain canary vs rolling vs load-test analysis and the sensitivity setting
  - Simulate metric deviation scoring and log clustering
---

## Explain it like I'm 10

Continuous verification watches your monitoring tools right after a deploy and automatically judges whether the new version is behaving worse than before. If it is, the pipeline can roll back without a human noticing first.

Think of a doctor checking a patient after a new medicine. They compare today's temperature and heart rate with the patient's normal readings. Small wobbles are fine; a big jump means stop the medicine. A "sensitivity" setting decides how big a jump counts as alarming.

Tiny example: the Verify step runs for 10 minutes after deploying. Health source: Prometheus. Baseline error rate 0.5 percent; new version 0.6 percent: OK. Logs show a brand-new error message appearing 200 times: flagged. With high sensitivity, that fails verification and triggers rollback.

Where the picture stops working: if there is little traffic or the metrics are missing, the tool cannot judge well, and may pass a bad release.

Words to know:
- **Continuous verification (CV)**: automated post-deploy health analysis.
- **Monitored service**: a service plus environment that Harness watches.
- **Health source**: a metrics or logs tool, such as Prometheus or Datadog.
- **Verify step**: the pipeline step that runs the analysis.
- **Analysis type**: canary, rolling (load test) or simple comparisons.
- **Sensitivity**: how strict the judgement is.
- **Log clustering**: grouping similar log lines to spot new errors.

## What CV is

**Continuous Verification** (CV) is the Harness step that decides automatically whether a deployment is healthy by querying your observability tools and comparing the new version against a baseline. It turns the canary analysis from module 04 into a pipeline step.

Pieces:

- **Monitored service**: a service + environment pair registered for observability (also used by SRM for SLOs).
- **Health sources**: connections to APM/metrics/logs providers - Prometheus, Datadog, AppDynamics, New Relic, Dynatrace, Splunk, ELK, Google Cloud Operations, Sumo Logic, and others - with the queries to run. Metrics are mapped to risk categories (Errors, Performance/Response time, Infrastructure) and a "higher/lower is bad" direction.
- **Verify step** in the deployment stage.

```yaml
- step:
    type: Verify
    name: Verify canary
    identifier: verify_canary
    timeout: 2h
    spec:
      type: Canary             # Auto | Rolling | Canary | Bluegreen | LoadTest | SimpleVerification
      monitoredService:
        type: Default          # Default = the <service>_<environment> monitored service; or Template
        spec: {}
      spec:
        sensitivity: Medium    # Low | Medium | High (values as listed in the v0 schema)
        duration: 15m          # multiple of 5 minutes
        deploymentTag: <+serviceConfig.artifacts.primary.tag>
      # optional: configurableProperties (deploymentStartTime, dataCollectionDuration, ...)
    failureStrategies:
      - onFailure:
          errors: [Verification]
          action: { type: StageRollback }
```

## Analysis types

| Type | Compares | When |
|---|---|---|
| Canary | Canary pods vs stable pods, same time window | Canary deployments |
| Rolling / Blue Green (`Rolling`, `Bluegreen`) | New pods vs the **same service before the deployment** (pre-deployment baseline window) | Rolling, blue/green |
| Load Test (`LoadTest`) | Current run vs a previous verified run | Performance test environments |
| Auto | Harness picks Canary or Rolling-style analysis from the deployment it finds | Default |
| Simple Verification (`SimpleVerification`) | Thresholds only, no baseline comparison | Low-traffic services, first deployments |

**Sensitivity**: HIGH flags small deviations (use for critical services), LOW tolerates more noise. **Duration**: how long the analysis collects data; too short gives noisy decisions, too long slows lead time.

Metric analysis uses ML-based anomaly detection over time series per node; log analysis clusters log messages and flags **unknown** (new) and **unexpected frequency** clusters. You can mark a log cluster as "not a risk" (feedback) so future runs ignore it.

Failure modes interviewers probe:
- No data (wrong query, labels changed, pods not yet scraped) -> with the step's **Fail on no analysis** option enabled the step fails; otherwise it can pass with nothing analysed, which is dangerous. (The option is set in the Verify step's settings; check the YAML Pipeline Studio generates for the exact field rather than hand-writing it, because the published v0 JSON schema does not list it on the Verify step.)
- If no monitored service matches `<service>_<environment>` (for example service and environment are runtime inputs and none was created), Harness **skips** the Verify step.
- Low traffic environments produce noisy or empty analysis.
- Pods need a node identifier (pod name, host) in the metric labels for canary-vs-stable comparison.

## Simulation: metric deviation scoring

Simplified: compute baseline mean and standard deviation; a canary point is anomalous if it deviates by more than `k` sigma in the "bad" direction, with `k` from sensitivity. Risk is the fraction of anomalous points. Harness's actual models are more sophisticated (and include tolerances so tiny absolute changes are not flagged).

```js run
const K = { HIGH: 1, MEDIUM: 2, LOW: 3 };
function analyse(baseline, canary, { sensitivity, higherIsBad = true, failRatio = 0.3 }) {
  const mean = baseline.reduce((a, b) => a + b, 0) / baseline.length;
  const sd = Math.sqrt(baseline.reduce((a, b) => a + (b - mean) ** 2, 0) / baseline.length) || 1e-9;
  const k = K[sensitivity];
  const bad = canary.filter(v => (higherIsBad ? v - mean : mean - v) > k * sd).length;
  const ratio = bad / canary.length;
  return { mean: +mean.toFixed(1), sd: +sd.toFixed(1), anomalous: `${bad}/${canary.length}`, verdict: ratio > failRatio ? "FAIL" : "PASS" };
}
const baselineP95 = [210, 220, 205, 215, 225, 210, 218, 212];
const canaryP95 = [224, 229, 236, 226, 231, 228];
for (const s of ["LOW", "MEDIUM", "HIGH"]) console.log(s, analyse(baselineP95, canaryP95, { sensitivity: s }));
```

The same data passes at LOW (1 of 6 points beyond 3 sigma) and fails at MEDIUM and HIGH: choose sensitivity per service criticality, not globally.

## Exercise: log clustering

Normalise log lines by replacing numbers with `<N>` and UUID-like hex ids (8+ hex chars) with `<ID>` (replace ids first). Then `newClusters(baseline, canary)` returns canary clusters not in baseline as `"<pattern> x<count>"`, sorted by count descending then pattern.

```js exercise id=log-clusters
function normalise(line) {
  // TODO
  return line;
}
function newClusters(baseline, canary) {
  // TODO
  return [];
}
const baseline = ["GET /cart/123 200 in 35ms", "GET /cart/77 200 in 41ms", "cache miss key=ab12cd34ef"];
const canary = [
  "GET /cart/9 200 in 30ms",
  "NullPointerException at CartService.java:88",
  "NullPointerException at CartService.java:88",
  "cache miss key=ffeedd0011",
  "timeout calling pricing after 3000ms",
  "NullPointerException at CartService.java:88",
];
console.log(normalise("GET /cart/123 200 in 35ms"));
console.log(newClusters(baseline, canary));
```

```text expect id=log-clusters
GET /cart/<N> <N> in <N>ms
[
  "NullPointerException at CartService.java:<N> x3",
  "timeout calling pricing after <N>ms x1"
]
```

```js solution id=log-clusters
function normalise(line) {
  return line.replace(/\b[0-9a-f]{8,}\b/gi, "<ID>").replace(/\d+/g, "<N>");
}
function newClusters(baseline, canary) {
  const known = new Set(baseline.map(normalise));
  const counts = {};
  for (const l of canary) { const p = normalise(l); if (!known.has(p)) counts[p] = (counts[p] || 0) + 1; }
  return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([p, c]) => `${p} x${c}`);
}
const baseline = ["GET /cart/123 200 in 35ms", "GET /cart/77 200 in 41ms", "cache miss key=ab12cd34ef"];
const canary = [
  "GET /cart/9 200 in 30ms",
  "NullPointerException at CartService.java:88",
  "NullPointerException at CartService.java:88",
  "cache miss key=ffeedd0011",
  "timeout calling pricing after 3000ms",
  "NullPointerException at CartService.java:88",
];
console.log(normalise("GET /cart/123 200 in 35ms"));
console.log(newClusters(baseline, canary));
```

## Interview check

**Q: What does Harness CV compare for a canary vs a rolling deployment?**
> For canary, the canary nodes against the stable nodes over the same window. For rolling and blue/green, the new version against the service's own metrics from before the deployment.

**Q: The Verify step passed but there was no data. How?**
> Queries returned nothing (wrong labels, scrape delay, wrong service mapping) and Fail on no analysis was off, or no monitored service matched `<service>_<environment>` so the step was skipped. Turn the option on for production, create the monitored service explicitly and validate health-source queries.

**Q: What does sensitivity do?**
> It sets how large a deviation counts as a regression. High catches small regressions with more false positives; low tolerates noise. Match it to the service's criticality and metric noise.

**Q: Why include log analysis, not only metrics?**
> New exception types or error messages often appear before aggregate error rates move, especially at low canary traffic. Log clustering flags unknown clusters immediately.

**Q: How do you make CV failures actionable?**
> Wire the Verification error type to rollback in the failure strategy, link the analysis view in notifications, give each metric a clear risk category and owner, and use feedback to suppress known-benign log clusters.
