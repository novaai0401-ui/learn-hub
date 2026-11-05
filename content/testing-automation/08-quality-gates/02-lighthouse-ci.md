---
title: Lighthouse CI and performance budgets
description: lhci setup, assertions, and how to handle noisy metrics.
minutes: 10
objectives:
  - Configure Lighthouse CI
  - Set budgets on Core Web Vitals proxies
  - Reduce run-to-run noise
---

## Explain it like I'm 10

Lighthouse measures how fast and healthy a web page is. Lighthouse CI runs it on every change and fails the build if scores or sizes go past set limits, called budgets. Speed numbers are noisy, so you run it several times. Careful: by default the check only looks at the best run, so you may need to ask for the middle one.

It is like timing a runner. One run may be slow because of wind. You time three runs. If you only keep the best time, a runner who is slow two times out of three still looks fine; the middle time is fairer. You set a rule: "slower than 12 seconds means more training".

Tiny example: the budget says the JavaScript bundle must stay under 300 kilobytes. A change adds a library and the bundle becomes 342, over by 42, so the check fails. Lab tests run on a set machine; field data comes from real users and can differ.

Words to know:
- Lighthouse: a tool that audits web pages for speed and quality.
- Lighthouse CI: running Lighthouse automatically in CI.
- Performance budget: a limit on a size or timing.
- Assertion: a rule that fails if a budget is broken.
- Noise: random variation in measurements.
- Lab data: measurements from a controlled test.
- Field data: measurements from real users.

## Setup

```bash
npm install -D @lhci/cli
```

```json
{
  "ci": {
    "collect": {
      "startServerCommand": "npm run start",
      "url": ["http://localhost:3000/", "http://localhost:3000/pricing"],
      "numberOfRuns": 3
    },
    "assert": {
      "preset": "lighthouse:recommended",
      "assertions": {
        "categories:performance": ["error", { "minScore": 0.9 }],
        "largest-contentful-paint": ["error", { "maxNumericValue": 2500 }],
        "total-blocking-time": ["warn", { "maxNumericValue": 200 }],
        "cumulative-layout-shift": ["error", { "maxNumericValue": 0.1 }]
      }
    },
    "upload": { "target": "temporary-public-storage" }
  }
}
```

```bash
npx lhci autorun
```

`temporary-public-storage` uploads reports to a **public** URL, so use `filesystem` or a private LHCI server for internal apps.

## Lab versus field

Lighthouse is **lab** data: a simulated device and network. Interaction to Next Paint (INP) needs real interaction, so the lab proxy is Total Blocking Time. **Field** data (CrUX, your own RUM with `web-vitals`) is what users experience. Use the lab to stop regressions and the field to judge reality.

Noise: use several runs, a dedicated runner, and tolerance. Do not fail a PR on a 1-point drop.

Watch the aggregation. The LHCI docs give the default assertion options as `{"aggregationMethod": "optimistic", "minScore": 1}`, so by default an assertion is checked against the **best** of your runs: it fails only if every run is bad. That cuts noise, and also hides a regression that shows up in two runs of three. The other methods are `median`, `pessimistic` and `median-run`. For a strict gate:

```json
"largest-contentful-paint": ["error", { "maxNumericValue": 2500, "aggregationMethod": "median-run" }]
```

```ts run
const runs = [2100, 2600, 2300];
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const optimistic = Math.min(...runs); // lower is better for a time metric
const pessimistic = Math.max(...runs);
console.log(optimistic, median(runs), pessimistic);
console.log(pessimistic <= 2500 ? "pass" : "fail"); // the worst run breaks the budget
```

## Exercise: bundle budget

Print `name size OK` or `name size OVER by N` for each asset, in kB.

```ts exercise id=budget
const budget: Record<string, number> = { main: 170, vendor: 300 };
const sizes = [{ name: "main", kb: 165 }, { name: "vendor", kb: 342 }];
// TODO
```

```text expect id=budget
main 165 OK
vendor 342 OVER by 42
```

```ts solution id=budget
const budget: Record<string, number> = { main: 170, vendor: 300 };
const sizes = [{ name: "main", kb: 165 }, { name: "vendor", kb: 342 }];
for (const { name, kb } of sizes) {
  const over = kb - budget[name];
  console.log(`${name} ${kb} ${over > 0 ? `OVER by ${over}` : "OK"}`);
}
```

## Interview check

**Q: Lab versus field data?**
> Lab is controlled and repeatable, so it is good in CI. Field is real users, and shows the real distribution.

**Q: Why three runs?**
> Single runs are noisy. By default assertions use the `optimistic` method, the best run, so one bad run does not fail the build. Set `aggregationMethod` to `median-run` for a stricter gate.

**Q: What are the Core Web Vitals?**
> LCP, INP and CLS. The good thresholds are 2.5 s, 200 ms and 0.1, at the 75th percentile of field data.

**Q: What stands in for INP in the lab?**
> Total Blocking Time. Lighthouse does no real interaction.

**Q: What's the risk in the default upload target?**
> Temporary public storage publishes the report publicly, which isn't right for internal apps.
