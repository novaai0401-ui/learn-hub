---
title: Canary analysis and statistics
description: Going beyond thresholds, with minimum samples and a two-proportion test to decide promote, wait or roll back.
minutes: 15
objectives:
  - Decide promote, wait or rollback from counts
  - Explain why low traffic makes canaries unreliable
  - Compute a z-score for two error rates
---

## Explain it like I'm 10

A canary release sends a small share of real traffic to the new version and compares it to the old one. Canary analysis is the careful maths that decides whether the difference you see is a real problem or just random noise.

The name comes from coal miners, who took a canary into the mine as an early warning. In our version, imagine tasting a new soup recipe with 5 friends while 95 others get the old soup. If 1 of the 5 frowns, is the soup bad or did that friend just dislike onions? You need enough tasters before deciding.

Tiny example: old version: 10 errors in 10,000 requests (0.1 percent). Canary: 2 errors in 500 requests (0.4 percent). It looks four times worse, but with only 500 requests, a statistical test may say "not sure yet, wait for more data" rather than "roll back".

Words to know:
- **Canary**: a small slice of traffic on the new version.
- **Baseline**: the old version, used for comparison.
- **Threshold**: a fixed limit, like "error rate below 1 percent".
- **Noise**: random variation that is not a real change.
- **Minimum sample**: enough requests before deciding.
- **Two-proportion test**: a check whether two rates truly differ.
- **Promote / roll back**: move fully to new / return to old.

The canary workflow and Argo Rollouts YAML are in the CI/CD track (`04-deployment-strategies/03-canary-with-automated-analysis`). Here we ask the question an interviewer pushes on: **how do you know the difference is real?**

## Noise

If the baseline error rate is 0.4% and the canary got 200 requests, you expect 0.8 errors. Seeing 2 means nothing, yet it looks like a 2.5x regression. A decision needs a **minimum sample**, and the comparison needs a **test**. For two proportions:

```text
p = (e1 + e2) / (n1 + n2)
z = (r2 - r1) / sqrt(p (1 - p) (1/n1 + 1/n2))
```

`z > 2.33` is roughly one-sided 99% confidence. Real tools differ: Kayenta applies Mann-Whitney U per metric and scores the result; Argo Rollouts and Flagger evaluate your metric queries against conditions.

```js run
function z(e1, n1, e2, n2) {
  const r1 = e1 / n1, r2 = e2 / n2, p = (e1 + e2) / (n1 + n2);
  return (r2 - r1) / Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
}
console.log("small sample ", z(20, 5000, 2, 200).toFixed(2));
console.log("large sample ", z(400, 100000, 50, 5000).toFixed(2));
```

Same 2.5x ratio (0.4% against 1.0%), very different certainty: about z = 1.28 against z = 6.34. This z-test is a normal approximation, so it is shaky when expected error counts are below about five, as in the small sample here.

Other traps: repeatedly peeking inflates false positives; compare against a **same-age baseline**, because new pods have cold caches; a sticky-session canary can be dominated by one customer; and an averaged latency hides a slow tail, so gate on p95 or p99.

Low traffic fix: lengthen the window, send synthetic traffic, or canary at a high percentage. For a very low-traffic service a canary may simply not provide evidence, and you should say so.

## Exercise: step decision

```js exercise id=canary
// n < 500 -> "wait"; canary rate > 1.5 * baseline rate -> "rollback"; else "promote".
function decide(s) {
  return ""; // TODO
}
const base = { bn: 10000, be: 40 };
console.log(decide({ ...base, n: 200, e: 1 }));
console.log(decide({ ...base, n: 1000, e: 5 }));
console.log(decide({ ...base, n: 1000, e: 12 }));
```

```text expect id=canary
wait
promote
rollback
```

```js solution id=canary
function decide(s) {
  if (s.n < 500) return "wait";
  return s.e / s.n > 1.5 * (s.be / s.bn) ? "rollback" : "promote";
}
const base = { bn: 10000, be: 40 };
console.log(decide({ ...base, n: 200, e: 1 }));
console.log(decide({ ...base, n: 1000, e: 5 }));
console.log(decide({ ...base, n: 1000, e: 12 }));
```

## Exercise: walk the steps

```js exercise id=walk
// Walk steps in order. Stop at the first rollback (print "rollback at W%").
// A "wait" counts as a hold: print "hold at W%". If all pass print "100%".
function walk(steps) {
  return ""; // TODO
}
const ok = { w: 5, verdict: "promote" };
console.log(walk([ok, { w: 25, verdict: "rollback" }]));
console.log(walk([ok, { w: 25, verdict: "wait" }]));
console.log(walk([ok, { w: 50, verdict: "promote" }]));
```

```text expect id=walk
rollback at 25%
hold at 25%
100%
```

```js solution id=walk
function walk(steps) {
  for (const s of steps) {
    if (s.verdict === "rollback") return `rollback at ${s.w}%`;
    if (s.verdict === "wait") return `hold at ${s.w}%`;
  }
  return "100%";
}
const ok = { w: 5, verdict: "promote" };
console.log(walk([ok, { w: 25, verdict: "rollback" }]));
console.log(walk([ok, { w: 25, verdict: "wait" }]));
console.log(walk([ok, { w: 50, verdict: "promote" }]));
```

## Interview check

**Q: Your service gets 10 requests a minute. Would you canary?**
> Metrics would not reach significance in a useful window. Use synthetic probes, a longer bake time or feature flags on named customers, or accept a blue-green with strong smoke tests.

**Q: Why compare to a fresh baseline?**
> Long-running pods differ from new ones in cache and JIT state and in traffic. A fresh same-size baseline removes those biases.

**Q: Which metrics would you gate on?**
> Error rate, p99 latency, saturation, and a business metric such as checkout conversion, with few enough gates to prevent noise-driven rollbacks.

**Q: What problem does a canary not catch?**
> Slow failures such as memory leaks, issues in rare cohorts, data corruption with no errors, and anything outside the measured metrics.

**Q: Pod-ratio canary vs weighted routing?**
> Pod ratio is coarse and depends on load balancing. Mesh or Gateway weights give precise percentages independent of replica count.
