---
title: Visual regression and contract testing
description: How screenshot diffing works (thresholds, anti-aliasing, stable rendering), where visual tests pay off, consumer-driven contract testing with Pact for BFF APIs and micro-frontend events, and a contract verifier.
minutes: 15
objectives:
  - Explain screenshot diffing with per-pixel thresholds and a max-diff budget, and make renders deterministic
  - Describe consumer-driven contracts (consumer tests, pact files, provider verification, can-i-deploy)
  - Implement a contract check that tolerates additive provider changes
---

## Explain it like I'm 10

Visual testing takes screenshots and compares them with approved ones to catch unexpected look changes. Contract testing checks that two separately built pieces still agree on the shape of the data they exchange.

**Picture it:** visual testing is a "spot the difference" puzzle between yesterday's and today's drawing. Tiny smudges are ignored by allowing a small threshold. Contract testing is a pen-pal agreement: "my letters will always have a date, a greeting and a signature." Each side checks its own letters against that agreement before sending.

**Tiny example:** a button's colour change shows 2 percent of pixels changed, above a 0.1 percent threshold, so the test flags it for review. The checkout front end expects `{ total: number }` from the server. A contract test fails on the server side if a developer renames it to `amount`.

**Words to know:**
- **Visual regression test**: comparing screenshots to a baseline.
- **Baseline**: the approved reference image.
- **Threshold**: how much difference is allowed.
- **Anti-aliasing**: edge smoothing that creates tiny pixel differences.
- **Contract test**: checks both sides of an interface agree.
- **Consumer-driven**: the user of an API writes the expectations.
- **Pact**: a popular contract testing tool.
- **BFF**: backend-for-frontend, a server API made for one front end.

## Visual regression

A visual test renders a story or page, takes a screenshot and compares it to an approved baseline. Tools: Playwright `toHaveScreenshot()`, Chromatic (Storybook), Percy, Applitools (AI-assisted matching), Loki, BackstopJS.

```ts
await expect(page.getByTestId("price-card")).toHaveScreenshot("price-card.png", {
  maxDiffPixelRatio: 0.001,   // budget for differing pixels
  threshold: 0.2,             // per-pixel colour distance tolerance (0..1, YIQ-based in pixelmatch)
  animations: "disabled",
  mask: [page.getByTestId("timestamp")],
});
```

Determinism is the whole game: run in the **same container image** (fonts and rendering differ across OSes; baselines are platform-specific in Playwright), disable animations and carets, freeze time and random seeds, mock data, wait for fonts (`document.fonts.ready`) and images.

```js run
// pixelmatch-style diff over greyscale "images" (arrays of rows), with a per-pixel threshold
// and a budget for the number of differing pixels.
function diff(a, b, { threshold = 0.1, maxDiffPixels = 0 } = {}) {
  let count = 0; const map = [];
  for (let y = 0; y < a.length; y++) {
    let row = "";
    for (let x = 0; x < a[y].length; x++) {
      const delta = Math.abs(a[y][x] - b[y][x]) / 255;
      if (delta > threshold) { count++; row += "X"; } else row += ".";
    }
    map.push(row);
  }
  return { count, pass: count <= maxDiffPixels, map };
}
const baseline = [[255, 255, 255, 255], [255, 0, 0, 255], [255, 255, 255, 255]];
const aliasing = [[255, 250, 255, 255], [255, 10, 5, 255], [255, 255, 255, 248]];     // sub-pixel noise
const moved    = [[255, 255, 255, 255], [255, 255, 0, 0], [255, 255, 255, 255]];       // button shifted right
for (const [name, img] of [["anti-aliasing noise", aliasing], ["layout shift", moved]]) {
  const r = diff(baseline, img, { threshold: 0.1, maxDiffPixels: 1 });
  console.log(`${name}: ${r.count} px differ -> ${r.pass ? "PASS" : "FAIL"}  ${r.map.join("/")}`);
}
```

Where visual tests pay off: design-system components (every variant), critical page templates, theming and RTL. Where they hurt: data-heavy pages that change constantly. Approvals should be part of code review, owned by the team that changed the code.

## Contract testing

Integration environments are slow and shared. Consumer-driven contract testing (**Pact**) checks the agreement between two parties in isolation:

```text
 consumer (checkout MFE) test:  "when I GET /cart/42, I expect { id, items[].sku, items[].qty, total }"
   -> runs against a Pact mock server -> writes a pact file (the contract)
   -> publishes it to the Pact Broker tagged with the consumer version and branch
 provider (cart BFF) pipeline:
   -> replays every consumer's interactions against the real provider (with provider states for data)
   -> publishes verification results
 deploy gate:  pact-broker can-i-deploy --pacticipant checkout --version $SHA --to-environment production
```

Key ideas: the consumer specifies **only what it uses** (so the provider can add fields freely), matching is by **type and shape** (`like()`, `eachLike()`, regexes) rather than exact values, and **can-i-deploy** checks the matrix of versions in each environment (the same idea as the MFE compatibility check in module 04). For events between MFEs and for message queues, Pact has message pacts; JSON Schema with compatibility checks in CI is a lighter alternative.

```js exercise id=contract
// Implement verify(expectation, response): expectation is a "shape" where leaves are type names
// ("string" | "number" | "boolean"), objects are nested shapes and [shape] means an array whose every
// element matches shape (and must be non-empty). Extra fields in the response are allowed.
// Return a sorted list of error paths like "items[1].qty: expected number" or "total: missing".
function verify(expectation, response, path = "") {
  // TODO
  return [];
}
const expectation = { id: "string", items: [{ sku: "string", qty: "number" }], total: "number" };
console.log(verify(expectation, { id: "42", items: [{ sku: "A", qty: 1, name: "x" }], total: 10, currency: "EUR" }));
console.log(verify(expectation, { id: 42, items: [{ sku: "A", qty: 1 }, { sku: "B", qty: "2" }] }));
```

```text expect id=contract
[]
[
  "id: expected string",
  "items[1].qty: expected number",
  "total: missing"
]
```

```js solution id=contract
function verify(expectation, response, path = "") {
  const errors = [];
  const at = k => (path ? `${path}.${k}` : k);
  for (const [k, shape] of Object.entries(expectation)) {
    const v = response?.[k];
    const p = at(k);
    if (v === undefined) { errors.push(`${p}: missing`); continue; }
    if (Array.isArray(shape)) {
      if (!Array.isArray(v) || v.length === 0) { errors.push(`${p}: expected non-empty array`); continue; }
      v.forEach((el, i) => errors.push(...verify(shape[0], el, `${p}[${i}]`)));
    } else if (typeof shape === "object") {
      errors.push(...verify(shape, v, p));
    } else if (typeof v !== shape) errors.push(`${p}: expected ${shape}`);
  }
  return path ? errors : errors.sort();
}
const expectation = { id: "string", items: [{ sku: "string", qty: "number" }], total: "number" };
console.log(verify(expectation, { id: "42", items: [{ sku: "A", qty: 1, name: "x" }], total: 10, currency: "EUR" }));
console.log(verify(expectation, { id: 42, items: [{ sku: "A", qty: 1 }, { sku: "B", qty: "2" }] }));
```

## Interview check

**Q: How do you keep visual regression tests from being flaky?**
> Render in a pinned container image with fixed fonts, disable animations and carets, freeze time and randomness, mock data, wait for fonts and images, mask dynamic regions, and use a small per-pixel threshold plus a diff-pixel budget.

**Q: What is consumer-driven contract testing?**
> Consumers record the requests they make and the parts of responses they rely on as a contract; providers verify against all consumers' contracts in their own pipeline; a broker tracks which versions are compatible so `can-i-deploy` gates releases without a shared integration environment.

**Q: Why should a consumer contract specify only the fields it uses?**
> So providers can add fields and evolve without breaking anyone, and a failing verification means a real consumer would break. Exact-value matching or full-schema snapshots produce false failures.

**Q: Contract tests or e2e tests?**
> Both, at different volumes. Contracts give fast, precise feedback on interface compatibility per pipeline; a few e2e journeys verify the system works together. Replacing contracts with a large e2e suite recreates the release train.

**Q: How would you contract-test events between micro-frontends?**
> Use message pacts or JSON Schemas per topic and version, published by the producer and checked by consumers in CI, plus a compatibility check (no removed required fields within a version) before a producer deploys.
