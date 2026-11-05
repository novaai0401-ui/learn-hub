---
title: Contract testing and visual regression
description: Consumer-driven contracts with Pact and can-i-deploy, and screenshot-based visual regression with thresholds and baselines.
minutes: 14
objectives:
  - Explain consumer-driven contract testing and the Pact broker workflow
  - Use can-i-deploy as a deployment gate
  - Configure visual regression with sensible thresholds and baseline management
---

## Explain it like I'm 10

Two special kinds of tests. Contract tests check that a service and the apps calling it still agree on what requests and responses look like. Visual regression tests take screenshots of the UI and compare them to approved pictures, catching accidental layout changes.

Contract: like a pen pal agreement. You agree letters will always have a date at the top and a name at the bottom. Before changing your letter style, you check against every pen pal's written list of what they expect.

Visual: like a spot-the-difference puzzle between yesterday's approved screenshot and today's.

Tiny example: the web app (consumer) records a contract: "GET /user/7 returns id and name". The user service (provider) runs that contract in its pipeline. Before deploying, "can-i-deploy" asks whether this provider version satisfies every consumer in production. Separately, a button moved 3 pixels: the visual test shows 0.4 percent of pixels changed, above the 0.1 percent threshold, so a human must approve the new baseline.

Words to know:
- **Consumer / provider**: the caller / the service being called.
- **Consumer-driven contract**: expectations written by the consumer.
- **Pact**: a popular contract testing tool.
- **can-i-deploy**: a check that versions are compatible before release.
- **Baseline**: the approved reference screenshot.
- **Threshold**: how much difference is allowed.

## Why contracts

E2E tests that spin up a front end plus ten services are slow and flaky. **Consumer-driven contract testing** replaces many of them: the consumer (Next.js BFF or browser client) records the requests it makes and the minimal responses it relies on; the provider (Spring Boot API) replays those interactions against itself in its own CI.

```text
 consumer CI                     Pact Broker                     provider CI
 ----------                      -----------                     -----------
 unit test vs Pact mock  --->  publish pact (consumer v=sha) --> verify pact against real provider
                                  record verification result <--- publish result (provider v=sha)
 deploy?  can-i-deploy --to-environment prod  (asks broker: is this version compatible with what is in prod?)
```

```bash
pact-broker can-i-deploy --pacticipant shop-web --version 4e1a9c2 --to-environment production
```

```text
Sample output
CONSUMER | C.VERSION | PROVIDER   | P.VERSION | SUCCESS?
---------|-----------|------------|-----------|---------
shop-web | 4e1a9c2   | cart-api   | 7b3d001   | true
shop-web | 4e1a9c2   | search-api | 2c9e8f4   | true

All required verification results are published and successful
```

After a deploy, record it: `pact-broker record-deployment --pacticipant shop-web --version 4e1a9c2 --environment production`. Then the broker knows what is live.

Key properties: contracts capture **only what the consumer uses** (Postel's law), so the provider can add fields freely; removing a field a consumer reads fails provider verification **before** deploy.

```js run
// Minimal contract verification: does the provider response satisfy what the consumer relies on?
// Pact uses type-based matchers; here "like" means "same JS type".
function matches(expected, actual, path = "$") {
  const errs = [];
  if (expected && typeof expected === "object" && !Array.isArray(expected)) {
    if (typeof actual !== "object" || actual === null) return [`${path}: expected object`];
    for (const k of Object.keys(expected)) {
      if (!(k in actual)) errs.push(`${path}.${k}: missing`);
      else errs.push(...matches(expected[k], actual[k], `${path}.${k}`));
    }
  } else if (typeof expected !== typeof actual) errs.push(`${path}: expected ${typeof expected}, got ${typeof actual}`);
  return errs;
}
const contract = { id: "c1", total: 10.5, items: [], currency: "EUR" };
const providerV1 = { id: "c9", total: 99, items: [], currency: "USD", promo: null };
const providerV2 = { id: "c9", total: "99.00", items: [] };
console.log("v1:", matches(contract, providerV1));
console.log("v2:", matches(contract, providerV2));
```

## Visual regression

Render a component (Storybook story) or page, screenshot it, and diff against an approved **baseline**. Issues:

- **Determinism**: fonts, animations, time, random data and GPU rendering differ between machines. Run in a pinned container image, disable animations, freeze time, mock data.
- **Thresholds**: Playwright `expect(page).toHaveScreenshot({ maxDiffPixels: 100 })` or `maxDiffPixelRatio`; per-pixel colour `threshold` (default 0.2 in Playwright) ignores antialiasing noise.
- **Baselines** belong to the platform they were taken on; Playwright stores them per browser and OS in the snapshot file name. Updating baselines (`--update-snapshots`) is a reviewed change. Hosted tools (Chromatic, Percy) give an approval UI per PR.

```ts
// playwright test (static, for reference)
test("cart page", async ({ page }) => {
  await page.goto("/cart");
  await expect(page).toHaveScreenshot("cart.png", { maxDiffPixelRatio: 0.01, animations: "disabled" });
});
```

## Exercise: pixel diff with threshold

Images are arrays of rows of grey values 0-255. A pixel differs when `|a-b| > colorThreshold`. `visualDiff(base, actual, { colorThreshold, maxDiffPixelRatio })` returns `"pass (k/n)"` or `"fail (k/n)"` where k is differing pixels and n total. Different dimensions return `"fail: size mismatch"`.

```js exercise id=visual-diff
function visualDiff(base, actual, opts) {
  // TODO
  return "";
}
const base = [[10, 10, 10, 10], [10, 200, 200, 10], [10, 10, 10, 10]];
const noisy = [[12, 10, 9, 10], [10, 198, 203, 10], [10, 11, 10, 10]];
const changed = [[10, 10, 10, 10], [10, 30, 30, 10], [10, 10, 10, 10]];
const opts = { colorThreshold: 5, maxDiffPixelRatio: 0.1 };
console.log(visualDiff(base, noisy, opts));
console.log(visualDiff(base, changed, opts));
console.log(visualDiff(base, changed, { colorThreshold: 5, maxDiffPixelRatio: 0.2 }));
console.log(visualDiff(base, [[1, 2]], opts));
```

```text expect id=visual-diff
pass (0/12)
fail (2/12)
pass (2/12)
fail: size mismatch
```

```js solution id=visual-diff
function visualDiff(base, actual, opts) {
  if (base.length !== actual.length || base.some((r, i) => r.length !== actual[i].length)) return "fail: size mismatch";
  let k = 0, n = 0;
  base.forEach((row, y) => row.forEach((v, x) => { n++; if (Math.abs(v - actual[y][x]) > opts.colorThreshold) k++; }));
  return `${k / n <= opts.maxDiffPixelRatio ? "pass" : "fail"} (${k}/${n})`;
}
const base = [[10, 10, 10, 10], [10, 200, 200, 10], [10, 10, 10, 10]];
const noisy = [[12, 10, 9, 10], [10, 198, 203, 10], [10, 11, 10, 10]];
const changed = [[10, 10, 10, 10], [10, 30, 30, 10], [10, 10, 10, 10]];
const opts = { colorThreshold: 5, maxDiffPixelRatio: 0.1 };
console.log(visualDiff(base, noisy, opts));
console.log(visualDiff(base, changed, opts));
console.log(visualDiff(base, changed, { colorThreshold: 5, maxDiffPixelRatio: 0.2 }));
console.log(visualDiff(base, [[1, 2]], opts));
```

## Interview check

**Q: What problem does contract testing solve that e2e does not?**
> It verifies integration compatibility per service pair, in each team's own pipeline, quickly and deterministically, without deploying the whole system. It tells you which side broke the contract.

**Q: What does can-i-deploy check?**
> Whether the version you want to deploy has successful verification results against the versions of its counterparts recorded as deployed in the target environment.

**Q: The provider removed a field. When is it caught?**
> In provider CI, when it verifies consumer pacts that still use the field. The provider cannot deploy until consumers stop relying on it (expand/contract for APIs).

**Q: Why are visual tests flaky and how do you fix it?**
> Rendering differs by OS, fonts, GPU, animation timing and data. Run in a pinned container, disable animations, freeze clocks, mock data, use per-pixel thresholds and a small diff-ratio budget.

**Q: Who approves a visual baseline change?**
> It is a reviewed change, like code: the PR author updates snapshots and reviewers (often design) approve the diff, either in the PR or in a tool like Chromatic.
