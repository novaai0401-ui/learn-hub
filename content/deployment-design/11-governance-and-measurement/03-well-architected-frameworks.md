---
title: Well-Architected frameworks
description: AWS, Azure and Google Cloud frameworks, and using them as review tools.
minutes: 9
objectives:
  - Name the pillars
  - Use a review to find the weakest area
---

**AWS Well-Architected** has six pillars: Operational Excellence, Security, Reliability, Performance Efficiency, Cost Optimization, Sustainability (added in 2021). **Azure Well-Architected** has five: Reliability, Security, Cost Optimization, Operational Excellence, Performance Efficiency. **Google Cloud's** Well-Architected Framework has six: Operational Excellence, Security (with privacy and compliance), Reliability, Cost Optimization, Performance Optimization, Sustainability. Azure's sustainability guidance sits outside the five pillars. Treat pillar lists as subject to change and check the current docs.

Tooling differs: AWS has the Well-Architected Tool, and Azure the Well-Architected Review plus Advisor scores by pillar.

The value is the **review**: structured questions that reveal risks and force explicit trade-offs, since improving one pillar often spends another. The AWS Well-Architected Tool records answers and flags high-risk issues.

For deployment: Operational Excellence favours small reversible changes; Reliability expects tested recovery; Security expects least privilege and traceability; Cost asks for measured spending.

```js run
const pillars = { AWS: 6, Azure: 5, "Google Cloud": 6 };
for (const [k, v] of Object.entries(pillars)) console.log(k, v);
```

## Exercise: weakest pillar

```js exercise id=war
// scores: pillar -> answers (0/1). Return the pillar with the lowest average,
// ties broken alphabetically, with its % rounded.
function weakest(scores) {
  return ""; // TODO: "security 50%"
}
console.log(weakest({ reliability: [1, 0, 0], security: [1, 0], cost: [1, 1] }));
console.log(weakest({ b: [0], a: [0] }));
```

```text expect id=war
reliability 33%
a 0%
```

```js solution id=war
function weakest(scores) {
  const rows = Object.entries(scores).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length]);
  rows.sort((x, y) => x[1] - y[1] || x[0].localeCompare(y[0]));
  return `${rows[0][0]} ${Math.round(rows[0][1] * 100)}%`;
}
console.log(weakest({ reliability: [1, 0, 0], security: [1, 0], cost: [1, 1] }));
console.log(weakest({ b: [0], a: [0] }));
```

## Interview check

**Q: Name the AWS pillars.**
> Operational Excellence, Security, Reliability, Performance Efficiency, Cost Optimization, Sustainability.

**Q: Give a trade-off between pillars.**
> Multi-region raises reliability and cost, and synchronous writes across regions lower performance. Azure publishes trade-offs per pillar for this reason. State which pillar you are spending, and who accepted it.

**Q: How is a Well-Architected review used?**
> Periodically on a workload, generating a prioritised risk list, not as a certification.

**Q: How do deployments relate to Operational Excellence?**
> Frequent, small, reversible, automated changes, with learning from failure.

**Q: What does the Reliability pillar expect?**
> Automatic recovery, tested procedures, horizontal scaling and managed change.
