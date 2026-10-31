---
title: A/B significance
description: Two-proportion z test, confidence intervals and sample size from scratch.
minutes: 15
objectives:
  - Compute z and a p-value
  - Size an experiment
  - State what a p-value does not mean
---

## The test

For conversions x1 of n1 and x2 of n2:

```text
p = (x1 + x2) / (n1 + n2)
se = sqrt(p(1-p)(1/n1 + 1/n2))
z = (p2 - p1) / se
```

Compare two-sided p with alpha, usually 0.05. A p-value is the chance of data at least this extreme **if there is no effect**. It is **not** the probability that B is better.

```js run
function cdf(z) { // Abramowitz and Stegun approximation
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}
console.log(cdf(1.96).toFixed(3));
```

Sample size per variant for baseline `p`, absolute lift `d`, at 5% two-sided and 80% power uses `2 * (1.96 + 0.84)^2 * p(1-p) / d^2`. Small lifts cost a lot: halving `d` means four times the traffic.

## Exercises

```js exercise id=ab
function cdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}
function abTest(x1, n1, x2, n2) {
  // TODO return {z, p}
  return { z: 0, p: 1 };
}
const r = abTest(200, 2000, 250, 2000);
console.log(r.z.toFixed(2), r.p.toFixed(4), r.p < 0.05 ? "significant" : "not significant");
```

```text expect id=ab
2.50 0.0124 significant
```

```js solution id=ab
function cdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}
function abTest(x1, n1, x2, n2) {
  const p = (x1 + x2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  const z = (x2 / n2 - x1 / n1) / se;
  return { z, p: 2 * (1 - cdf(Math.abs(z))) };
}
const r = abTest(200, 2000, 250, 2000);
console.log(r.z.toFixed(2), r.p.toFixed(4), r.p < 0.05 ? "significant" : "not significant");
```

```js exercise id=size
function perArm(p, d) {
  return 0;
}
console.log(perArm(0.1, 0.02));
console.log(perArm(0.1, 0.01));
```

```text expect id=size
3528
14112
```

```js solution id=size
function perArm(p, d) {
  return Math.ceil((2 * (1.96 + 0.84) ** 2 * p * (1 - p)) / d ** 2);
}
console.log(perArm(0.1, 0.02));
console.log(perArm(0.1, 0.01));
```

This uses the baseline variance for both arms, a common simplification.

## Interview check

**Q: Define p-value.**

> Probability of a result this extreme assuming no real effect.

**Q: p = 0.04. Is B 96% likely better?**

> No. That is the common misreading. Bayesian methods answer that question.

**Q: Statistical versus practical significance?**

> With huge n, trivial lifts are significant. Compare against cost.

**Q: What are alpha and power?**

> Alpha is false positive rate; power is the chance to detect a real effect of the chosen size.

**Q: Not enough traffic?**

> Test bigger changes, use qualitative evidence, or accept more risk with a clear rollback.

