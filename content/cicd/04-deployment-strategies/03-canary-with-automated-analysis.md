---
title: Canary releases with automated analysis
description: Traffic splitting, baseline vs canary comparison, metric thresholds and scores, statistical pitfalls, and tools like Argo Rollouts, Flagger and Harness CV.
minutes: 16
objectives:
  - Design canary steps and the metrics that gate them
  - Compute a canary score from metrics vs thresholds and decide promote, pause or roll back
  - Explain why baseline comparison and sample size matter
---

## Explain it like I'm 10

A canary release sends a small share of real users to the new version first. The pipeline compares how the new version behaves against the old one and decides automatically to continue, pause or roll back.

The name comes from miners who carried a canary as an early warning. Our version: before serving a new recipe to the whole school, give it to one table and compare their reactions to tables eating the usual lunch. If that table looks unwell, stop.

Tiny example: step 1 sends 10 percent of traffic to the canary for 10 minutes. The baseline has 0.2 percent errors and 120 ms latency; the canary has 0.3 percent and 125 ms, within limits, so it moves to 50 percent. If the canary had 2 percent errors, it would roll back. With very few requests, numbers are noisy, so the judge waits for enough data.

Words to know:
- **Canary**: the new version receiving a small traffic share.
- **Baseline**: the old version used for comparison.
- **Traffic splitting**: sending set percentages to each version.
- **Metric threshold / score**: a limit / a combined health score.
- **Statistical noise**: random variation, misleading with small samples.
- **Argo Rollouts / Flagger / Harness CV**: tools that automate canary analysis.

## How a canary works

1. Deploy the new version to a small subset (1 pod out of 10, or 5% of requests through a mesh/ingress).
2. Collect metrics for an **analysis window**.
3. Compare against **thresholds** and/or against a **baseline**.
4. Promote to the next step (25%, 50%, 100%) or roll back automatically.

Traffic splitting options: pod-ratio (Kubernetes Service load-balances across canary and stable pods; coarse - 1 of 10 pods = ~10%), weighted ingress/Route (NGINX canary annotations, OpenShift Route weights), service mesh (Istio `VirtualService` weights, precise and header-based), or Gateway API `HTTPRoute` weights.

```yaml
# Argo Rollouts canary (for comparison with Harness)
apiVersion: argoproj.io/v1alpha1
kind: Rollout
spec:
  strategy:
    canary:
      steps:
        - setWeight: 5
        - analysis: { templates: [{ templateName: error-rate }] }
        - setWeight: 25
        - pause: { duration: 10m }
        - setWeight: 100
---
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata: { name: error-rate }
spec:
  metrics:
    - name: error-rate
      interval: 1m
      count: 5
      failureLimit: 1
      successCondition: result[0] < 0.01
      provider:
        prometheus:
          address: http://prometheus:9090
          query: sum(rate(http_requests_total{app="cart-api",code=~"5.."}[1m])) / sum(rate(http_requests_total{app="cart-api"}[1m]))
```

## What to measure

- **Golden signals**: error rate, latency (p95/p99, not average), saturation, traffic.
- **Business metrics** for front ends: checkout conversion, JS error rate (from RUM such as Sentry or Datadog RUM), Core Web Vitals (LCP, INP, CLS).
- Logs: new error clusters (Harness CV does log clustering against the baseline).

## Baseline vs canary, and the statistics trap

Comparing canary against the **whole** stable fleet is biased: the canary pods are new (cold caches, JIT), get fewer requests, and long-running stable pods differ. Kayenta (Netflix/Google) and Spinnaker recommend deploying a fresh **baseline** of the old version alongside the canary, same size, and comparing those two.

Low traffic is the other trap. At 5% of 200 requests/minute, 10 requests per minute reach the canary: one error is a 10% error rate. Require a **minimum sample size** before judging, or lengthen the window. Real tools use statistical tests (Kayenta uses Mann-Whitney U; Harness CV uses ML-based anomaly detection over metrics and logs).

## Simulation: canary judge

A simplified Kayenta-style judge: each metric is classified `pass` / `fail` by comparing canary to baseline with an allowed relative increase. The score is the weighted percentage of passing metrics. `score >= pass` promotes, `score < marginal` fails, in between pauses for a human. Any metric marked `critical` failing forces a fail.

```js run
function judge(metrics, cfg) {
  let total = 0, passed = 0;
  const details = [];
  let criticalFail = false;
  for (const m of metrics) {
    if (m.canarySamples < cfg.minSamples) { details.push(`${m.name}: insufficient data (${m.canarySamples})`); return { decision: "pause", details }; }
    const allowed = m.baseline * (1 + m.maxIncrease);
    const ok = m.canary <= allowed;
    total += m.weight; if (ok) passed += m.weight;
    if (!ok && m.critical) criticalFail = true;
    details.push(`${m.name}: canary=${m.canary} baseline=${m.baseline} allowed<=${+allowed.toFixed(4)} ${ok ? "pass" : "fail"}`);
  }
  const score = Math.round((passed / total) * 100);
  const decision = criticalFail ? "rollback" : score >= cfg.pass ? "promote" : score < cfg.marginal ? "rollback" : "pause";
  return { score, decision, details };
}
const cfg = { pass: 90, marginal: 70, minSamples: 500 };
console.log(judge([
  { name: "error_rate", baseline: 0.004, canary: 0.0045, maxIncrease: 0.5, weight: 3, critical: true, canarySamples: 1200 },
  { name: "p99_ms", baseline: 420, canary: 455, maxIncrease: 0.1, weight: 2, canarySamples: 1200 },
  { name: "cpu_cores", baseline: 0.8, canary: 1.1, maxIncrease: 0.2, weight: 1, canarySamples: 1200 },
], cfg));
```

## Exercise: run a canary plan

`runCanary(steps, observations, cfg)` walks weight steps. For each step use `judge` (provided) on `observations[i]`: on `promote` print `weight <w>: promote (score <s>)` and continue; on `pause` print `weight <w>: pause` and stop; on `rollback` print `weight <w>: rollback (score <s>)` and stop. After the last successful step print `canary complete`.

```js exercise id=canary-plan
function judge(metrics, cfg) {
  let total = 0, passed = 0, criticalFail = false;
  for (const m of metrics) {
    if (m.canarySamples < cfg.minSamples) return { decision: "pause" };
    const ok = m.canary <= m.baseline * (1 + m.maxIncrease);
    total += m.weight; if (ok) passed += m.weight;
    if (!ok && m.critical) criticalFail = true;
  }
  const score = Math.round((passed / total) * 100);
  return { score, decision: criticalFail ? "rollback" : score >= cfg.pass ? "promote" : score < cfg.marginal ? "rollback" : "pause" };
}
function runCanary(steps, observations, cfg) {
  // TODO
}
const cfg = { pass: 90, marginal: 70, minSamples: 500 };
const good = [{ name: "err", baseline: 0.01, canary: 0.01, maxIncrease: 0.2, weight: 1, critical: true, canarySamples: 800 }];
const badLatency = [
  { name: "err", baseline: 0.01, canary: 0.01, maxIncrease: 0.2, weight: 3, critical: true, canarySamples: 800 },
  { name: "p99", baseline: 300, canary: 400, maxIncrease: 0.1, weight: 1, canarySamples: 800 },
];
const fewSamples = [{ name: "err", baseline: 0.01, canary: 0, maxIncrease: 0.2, weight: 1, canarySamples: 40 }];
runCanary([5, 25, 50, 100], [good, good, good, good], cfg);
console.log("--");
runCanary([5, 25, 50, 100], [good, badLatency, good, good], cfg);
console.log("--");
runCanary([5, 25], [fewSamples, good], cfg);
```

```text expect id=canary-plan
weight 5: promote (score 100)
weight 25: promote (score 100)
weight 50: promote (score 100)
weight 100: promote (score 100)
canary complete
--
weight 5: promote (score 100)
weight 25: pause
--
weight 5: pause
```

```js solution id=canary-plan
function judge(metrics, cfg) {
  let total = 0, passed = 0, criticalFail = false;
  for (const m of metrics) {
    if (m.canarySamples < cfg.minSamples) return { decision: "pause" };
    const ok = m.canary <= m.baseline * (1 + m.maxIncrease);
    total += m.weight; if (ok) passed += m.weight;
    if (!ok && m.critical) criticalFail = true;
  }
  const score = Math.round((passed / total) * 100);
  return { score, decision: criticalFail ? "rollback" : score >= cfg.pass ? "promote" : score < cfg.marginal ? "rollback" : "pause" };
}
function runCanary(steps, observations, cfg) {
  for (let i = 0; i < steps.length; i++) {
    const r = judge(observations[i], cfg);
    if (r.decision === "promote") console.log(`weight ${steps[i]}: promote (score ${r.score})`);
    else if (r.decision === "pause") { console.log(`weight ${steps[i]}: pause`); return; }
    else { console.log(`weight ${steps[i]}: rollback (score ${r.score})`); return; }
  }
  console.log("canary complete");
}
const cfg = { pass: 90, marginal: 70, minSamples: 500 };
const good = [{ name: "err", baseline: 0.01, canary: 0.01, maxIncrease: 0.2, weight: 1, critical: true, canarySamples: 800 }];
const badLatency = [
  { name: "err", baseline: 0.01, canary: 0.01, maxIncrease: 0.2, weight: 3, critical: true, canarySamples: 800 },
  { name: "p99", baseline: 300, canary: 400, maxIncrease: 0.1, weight: 1, canarySamples: 800 },
];
const fewSamples = [{ name: "err", baseline: 0.01, canary: 0, maxIncrease: 0.2, weight: 1, canarySamples: 40 }];
runCanary([5, 25, 50, 100], [good, good, good, good], cfg);
console.log("--");
runCanary([5, 25, 50, 100], [good, badLatency, good, good], cfg);
console.log("--");
runCanary([5, 25], [fewSamples, good], cfg);
```

badLatency scores 75 (3 of 4 weight), which is between marginal and pass, so the canary pauses for a human. That is a design choice: some teams roll back on anything below pass.

## Interview check

**Q: Why compare the canary to a fresh baseline rather than the existing fleet?**
> Long-running pods differ from new ones (warm caches, JIT, memory growth) and get different traffic volumes. A same-size, same-age baseline of the old version isolates the effect of the code change.

**Q: Your canary gets 10 requests a minute. What goes wrong?**
> Metrics are noise: one error is a 10% error rate. Require minimum sample counts, lengthen windows, route more traffic, or use synthetic load before judging.

**Q: Which metrics would you gate a Next.js front-end canary on?**
> Server 5xx rate and p95/p99 latency of SSR and API routes, client JS error rate and Web Vitals from RUM segmented by version, and a business metric such as checkout conversion.

**Q: Pod-ratio canary vs mesh-weighted canary?**
> Pod ratio is coarse (1 of N pods) and cannot route by header; a mesh, Gateway API or weighted Route gives precise percentages and header- or cookie-based routing for internal users first.

**Q: The canary passed but production broke at 100%. Why?**
> Load-dependent issues (connection pools, DB contention, rate limits), traffic segments the canary never saw, too short windows, or metrics that did not cover the failure mode. Add saturation metrics and intermediate steps.
