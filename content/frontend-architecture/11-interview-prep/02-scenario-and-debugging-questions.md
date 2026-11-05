---
title: Scenario and debugging questions
description: Production incidents and puzzling symptoms an interviewer describes, with how to reason from symptom to cause to fix, plus a symptom-to-cause triage engine you can extend.
minutes: 20
objectives:
  - Reason from a symptom to likely causes, to the evidence that distinguishes them, to a fix and a prevention
  - Handle classic front-end platform incidents (post-deploy white screens, duplicate React, stale caches, regressions in Web Vitals, CSP breakages)
  - Structure answers as hypothesis, evidence, fix, prevention
---

## Explain it like I'm 10

Interviewers often describe a real-looking problem, like "the page got slow after last week's release", and ask how you would find and fix it. They want to see calm reasoning from symptom to cause.

**Picture it:** a doctor's visit. The patient says "my tummy hurts". A good doctor asks when it started, what changed, checks a few likely causes in order, and only then prescribes. They do not guess the rarest illness first.

**Tiny example:** symptom: "invalid hook call" after adding a micro-frontend. Likely cause: two copies of React. Check: is React shared as a singleton? Fix: configure sharing and remove the extra copy. Another: bundle jumped 300 KB. Check the bundle analyser; a full library was imported instead of one function.

**Words to know:**
- **Symptom**: what users or monitors observe.
- **Root cause**: the underlying reason.
- **Triage**: checking likely causes in a sensible order.
- **Hypothesis**: a guess you can test.
- **Regression**: something that worked before and now does not.
- **Mitigation**: a quick action to reduce harm while fixing.

Answer each scenario with four parts: **hypotheses** (ranked), **evidence** you would collect to tell them apart, the **fix**, and the **prevention** so it does not recur. Interviewers grade the process as much as the answer.

## Scenarios

**1. White screen for some users right after every deploy.**
Hypotheses: ChunkLoadError (old HTML or runtime requesting deleted hashed chunks); HTML cached by CDN or service worker pointing at missing assets; a new remote incompatible with the cached shell. Evidence: error tracker grouped by release (`ChunkLoadError`, `Loading chunk 123 failed`), CDN logs with 404s on `.js`, age of the HTML in the response headers. Fix: keep previous builds' assets for days; HTML `no-cache`; handle chunk load errors with one retry then a reload prompt. Prevention: deploy order (assets, then HTML), retention policy, synthetic check after deploy.

**2. A federated remote throws "Invalid hook call" only inside the shell.**
Two React copies. Evidence: network panel shows two React chunks; `__REACT_DEVTOOLS_GLOBAL_HOOK__.renderers.size > 1`; inspect each container's `shared` config. Fix: `react` and `react-dom` shared as singletons everywhere, design-system packages peer-depend on React. Prevention: a CI check on every remote's federation stats for duplicated singletons.

**3. Bundle grew 300 kB after adding one icon.**
Tree shaking failed: CJS build of the icon library, barrel without `sideEffects: false`, Babel converting ESM to CJS, or namespace import. Evidence: bundle analyzer, `stats.json` reasons, `--stats-optimization-bailout`. Fix: import the ESM entry or per-icon path, `optimizePackageImports` (Next.js), fix Babel `modules`. Prevention: size-limit budget per route in CI.

**4. LCP regressed from 2.1 s to 3.4 s after a release; lab scores unchanged.**
Field-only change: perhaps a new A/B test or consent script hiding content, the hero image lazy-loaded or no longer in the HTML, a new font, or a slower TTFB for logged-in users. Evidence: RUM LCP attribution by release (element, sub-parts), segment by device and route. Fix depends on the sub-part. Prevention: RUM regression alerts per release and an LCP element check in e2e.

**5. INP is poor only on the search page on Android.**
Long tasks on input: synchronous filtering of a large list on every keystroke, heavy re-render, hydration still running. Evidence: RUM INP attribution (target, event type, LoAF scripts), a throttled performance trace. Fix: debounce plus `startTransition` for results, virtualise the list, move filtering to a worker, reduce hydration. Prevention: INP budget for the route and a Long Animation Frames dashboard.

**6. After enabling CSP in production, analytics and a payment widget broke.**
They inject inline scripts or load from hosts not covered, or the policy was enforced without a report-only phase. Evidence: `securitypolicyviolation` reports. Fix: revert to report-only, add nonces with `strict-dynamic`, use the vendor's CSP guidance. Prevention: staged rollout and e2e tests that fail on CSP violations.

**7. Users keep seeing an old version for days.**
Service worker waiting phase, cache-first HTML in the SW, `sw.js` cached by the CDN, or long `max-age` on HTML. Evidence: `Cache-Control` and `Age` headers, the SW in DevTools Application panel. Fix: `no-cache` for HTML and `sw.js`, network-first navigations, update prompt with `skipWaiting`. Prevention: header tests in CI and a kill-switch worker.

**8. HMR started doing full reloads on every save.**
A module on the edited path exports non-components (constants with components) so React Fast Refresh boundaries are lost, or a circular import pulls the change to the entry. Evidence: the HMR log in the console ("[HMR] ... full reload"), the import chain. Fix: split constants from component modules, break the cycle. Prevention: lint rule `react-refresh/only-export-components`.

**9. Production build works locally but the deployed app 404s on lazy routes.**
`publicPath` wrong for the CDN or sub-path; chunks requested from the page origin. Evidence: the failing chunk URLs. Fix: `publicPath: "auto"` or the CDN base; Vite `base`. Prevention: e2e against the real deploy URL structure.

**10. CI cache made production call the staging API.**
An environment variable missing from the task hash in Turborepo/Nx. Fix: declare env inputs, strict env mode, rebuild. Prevention: separate cache namespaces per environment and a deploy-time config endpoint instead of build-time variables.

## A triage engine

```js run
const rules = [
  { cause: "deleted hashed chunks after deploy (ChunkLoadError)", needs: ["white screen", "after deploy"], evidence: "404s on .js in CDN logs" },
  { cause: "duplicate React instance", needs: ["invalid hook call"], evidence: "two react chunks in network panel" },
  { cause: "tree shaking bailout", needs: ["bundle grew"], evidence: "bundle analyzer / optimization bailout stats" },
  { cause: "service worker serving old shell", needs: ["old version"], evidence: "SW waiting in DevTools, cache headers" },
  { cause: "CSP enforced without report-only", needs: ["broke", "csp"], evidence: "securitypolicyviolation reports" },
  { cause: "wrong publicPath", needs: ["404", "lazy"], evidence: "chunk URLs point at the page origin" },
];
function triage(report) {
  const text = report.toLowerCase();
  const scored = rules.map(r => ({ ...r, score: r.needs.filter(n => text.includes(n)).length / r.needs.length }))
    .filter(r => r.score > 0).sort((a, b) => b.score - a.score);
  return scored.length ? scored.map(r => `${(r.score * 100).toFixed(0)}% ${r.cause} -> check: ${r.evidence}`) : ["no rule matched: gather more evidence"];
}
for (const report of [
  "Users get a white screen right after deploy on Tuesday",
  "Remote shows Invalid hook call",
  "After turning on CSP, checkout broke",
  "Lazy routes 404 in prod",
]) console.log(`> ${report}\n  ${triage(report).join("\n  ")}`);
```

```js exercise id=triage
// Implement rank(hypotheses, observations): each hypothesis has { name, predicts: [...], rulesOut: [...] }.
// Score = number of observations it predicts. Any observation in rulesOut eliminates it.
// Return the surviving names sorted by score desc, then name, as "name(score)".
function rank(hypotheses, observations) {
  // TODO
  return [];
}
const hypotheses = [
  { name: "chunk-404", predicts: ["after-deploy", "js-404", "some-users"], rulesOut: ["all-users-always"] },
  { name: "cdn-html-cache", predicts: ["after-deploy", "old-html-age", "some-users"], rulesOut: [] },
  { name: "bad-build", predicts: ["all-users-always", "after-deploy"], rulesOut: ["some-users"] },
  { name: "remote-incompatible", predicts: ["mf-error", "after-deploy"], rulesOut: [] },
];
console.log(rank(hypotheses, ["after-deploy", "some-users", "js-404"]).join(" "));
console.log(rank(hypotheses, ["after-deploy", "all-users-always"]).join(" "));
```

```text expect id=triage
chunk-404(3) cdn-html-cache(2) remote-incompatible(1)
bad-build(2) cdn-html-cache(1) remote-incompatible(1)
```

```js solution id=triage
function rank(hypotheses, observations) {
  return hypotheses
    .filter(h => !h.rulesOut.some(o => observations.includes(o)))
    .map(h => ({ name: h.name, score: h.predicts.filter(p => observations.includes(p)).length }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .map(h => `${h.name}(${h.score})`);
}
const hypotheses = [
  { name: "chunk-404", predicts: ["after-deploy", "js-404", "some-users"], rulesOut: ["all-users-always"] },
  { name: "cdn-html-cache", predicts: ["after-deploy", "old-html-age", "some-users"], rulesOut: [] },
  { name: "bad-build", predicts: ["all-users-always", "after-deploy"], rulesOut: ["some-users"] },
  { name: "remote-incompatible", predicts: ["mf-error", "after-deploy"], rulesOut: [] },
];
console.log(rank(hypotheses, ["after-deploy", "some-users", "js-404"]).join(" "));
console.log(rank(hypotheses, ["after-deploy", "all-users-always"]).join(" "));
```

## Interview check

**Q: Checkout conversion dropped 4 percent after a release, with no errors. Where do you start?**
> Segment by release, device, browser and route in RUM and analytics; compare Web Vitals and funnel steps before and after; check feature flags and A/B allocation changes; look for silent failures (a button not responding: INP or a swallowed promise rejection, a third-party script blocked by CSP). Roll back first if the impact is large and the cause unclear.

**Q: One remote is slow to load only in production. How do you investigate?**
> Compare the waterfall in production vs staging: remoteEntry caching headers, CDN region and cache hit ratio, missing preloads from the manifest, duplicate shared dependencies negotiated differently because of a different host version, and compression. RUM with the remote name as an attribute shows who is affected.

**Q: Memory grows steadily in a long-lived SPA dashboard. Causes?**
> Event listeners and subscriptions not cleaned up on unmount (bus handlers, intervals, observers), unbounded caches (query cache with long gcTime, memoisation maps), detached DOM retained by closures, and MFEs mounted repeatedly without unmount. Use heap snapshots and the detached elements view, then fix the lifecycle.

**Q: A hydration mismatch warning appears only for some users. Why?**
> Server and client render different output: locale or time zone differences in date formatting, `Date.now()`/random values in render, browser extensions altering the DOM, or feature flags evaluated differently. Pass the same locale/time zone and flags to both, move non-deterministic values to effects, and use `suppressHydrationWarning` only for known benign cases.

**Q: How do you structure your answer to any debugging scenario?**
> State ranked hypotheses, the evidence that separates them, the mitigation (often rollback first), the root-cause fix, and the prevention (tests, budgets, alerts, process) so it does not recur.
