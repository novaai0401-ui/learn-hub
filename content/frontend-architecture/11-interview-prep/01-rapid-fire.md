---
title: Rapid-fire questions
description: Forty short questions across the whole track with crisp senior-level answers, plus a seeded flashcard drill and a keyword grader to practise against.
minutes: 20
objectives:
  - Answer core tooling, micro-frontend, performance and platform questions in one or two sentences
  - Drill with a deterministic flashcard runner
  - Check your own answers for the key terms an interviewer listens for
---

## Explain it like I'm 10

This lesson is a fast review of the whole track: short questions with crisp, senior-level answers, and a flashcard drill to practise them.

**Picture it:** a quiz night where each answer must be one or two sentences. "What does contenthash do?" "Puts a hash of the file's content in its name so browsers can cache it forever and still get updates." Practising like this makes answers come out clearly under pressure.

**Tiny example:** "Loader or plugin?" A loader transforms single files; a plugin hooks into the whole build. "Why singleton for React in Module Federation?" Two copies break hooks. "What is INP?" The delay from an interaction to the next paint, good at 200 ms or less.

**Words to know:**
- **Rapid-fire**: short questions answered quickly.
- **Flashcard drill**: repeated practice with question cards.
- **Seeded**: shuffled in a repeatable order.
- **Keyword grader**: a checker that looks for key terms in your answer.
- **Crisp answer**: short, precise and with the key trade-off.

Answer out loud first, then read the model answer. The aim is a precise first sentence, then depth on request.

## Build tooling

1. **Loader vs plugin?** Loaders transform one module's source; plugins tap compiler hooks and see the whole build.
2. **What is the module graph?** Modules as nodes, imports (static and dynamic) as edges, built by resolving, loading and parsing from each entry.
3. **What creates an async chunk?** A dynamic `import()` boundary.
4. **Why `runtimeChunk: "single"`?** Isolates the chunk manifest so app and vendor hashes stay stable, and guarantees one runtime per page.
5. **contenthash vs chunkhash?** contenthash is per emitted file content, so CSS and JS of a chunk hash independently.
6. **Two tree-shaking mechanisms?** usedExports marking plus minifier removal, and `sideEffects` skipping whole modules.
7. **What breaks tree shaking?** CommonJS, side-effectful top-level code, barrels without `sideEffects`, dynamic namespace access.
8. **What does `/*#__PURE__*/` do?** Tells the minifier a call has no side effects and can be dropped if unused.
9. **How does HMR decide to reload?** It bubbles from the changed module to importers; no accepting boundary on a path means a full reload.
10. **Production source maps?** `hidden-source-map`, uploaded to the error tracker, not deployed.
11. **Babel phases?** Parse, transform (merged visitor traversal), generate.
12. **Plugin vs preset order?** Plugins first, in order; presets after, in reverse order.
13. **`useBuiltIns: "usage"`?** Injects core-js imports per file for features used and missing in targets.
14. **Why is Vite dev fast?** No bundling of source: native ESM served on demand, dependencies pre-bundled once.
15. **What bundler does Vite 8 use?** Rolldown, for both dependency optimisation and builds.
16. **Turbopack status?** Default bundler for `next dev` and `next build` in Next.js 16.

## Micro-frontends and packages

17. **Main reason for MFEs?** Independent delivery by autonomous teams.
18. **When not?** Few teams, heavy shared state, no need for independent deploys.
19. **How does MF share React?** `shared` with `singleton: true`; containers register versions in a share scope; the highest wins.
20. **Singleton version mismatch?** Warning, or an error with `strictVersion`.
21. **"Shared module is not available for eager consumption"?** Missing async bootstrap boundary, or use `eager` in the host.
22. **"Invalid hook call" in a remote?** Two React instances.
23. **How do MFEs communicate?** URL, props from the shell, custom events or a versioned pub/sub bus; avoid a shared store.
24. **Multi-zones trade-off?** Independent Next.js apps per path; cross-zone navigation is a full page load.
25. **`^0.4.2` means?** `>=0.4.2 <0.5.0`.
26. **Why peer dependencies for a component library?** So the host provides the single React instance.
27. **`dependsOn: ["^build"]`?** Build workspace dependencies first.
28. **Changesets: two bumps, patch and minor?** The higher wins: minor.

## Performance, browser, data, quality, security

29. **CWV thresholds?** LCP 2.5 s, INP 200 ms, CLS 0.1, at p75.
30. **CLS computation?** Largest session window (1 s gap, 5 s max) of unexpected shift scores.
31. **Why can't Lighthouse measure INP?** No real interactions; TBT is the lab proxy.
32. **LCP sub-parts?** TTFB, resource load delay, load duration, render delay.
33. **preload vs prefetch?** Preload for this page now at high priority; prefetch for a future navigation at idle.
34. **HTML and hashed asset caching?** HTML `no-cache` with ETag; assets `max-age=31536000, immutable`.
35. **Why do transform animations stay smooth under load?** The compositor thread animates layers without the main thread.
36. **staleTime vs gcTime?** Freshness window vs how long unused data stays cached.
37. **Idempotency key?** Lets the server deduplicate retried mutations.
38. **Flaky test definition?** Different outcomes on the same commit.
39. **Strict CSP?** Per-response nonce plus `strict-dynamic`, `object-src 'none'`, `base-uri 'none'`.
40. **Dependency confusion?** Public package shadowing a private name; prevent with scopes mapped to the private registry.

## Drill

```js run
// Seeded flashcards: same order every run for a given seed (change it to reshuffle).
const cards = [
  ["Loader vs plugin?", "loader: per-module transform; plugin: compiler hooks, whole build"],
  ["Why runtimeChunk single?", "isolate the manifest so other hashes stay stable"],
  ["MF singleton mismatch?", "highest version used; warning, or error with strictVersion"],
  ["CLS window rules?", "1 s gap, 5 s max, largest window wins"],
  ["no-cache vs no-store?", "store but revalidate vs never store"],
  ["Why Vite dev is fast?", "native ESM on demand, deps pre-bundled"],
];
function shuffle(arr, seed) {
  const a = [...arr];
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
shuffle(cards, 42).slice(0, 4).forEach(([q, a], i) => console.log(`${i + 1}. ${q}\n   -> ${a}`));
```

```js exercise id=grader
// Implement grade(answer, keywords): keywords is a list where each item is a string or an array of
// synonyms (any one counts). Matching is case-insensitive substring. Return "<hits>/<total> <missing>"
// where missing lists the first synonym of each missed keyword joined by ", " (or "complete").
function grade(answer, keywords) {
  // TODO
  return "";
}
const keys = ["singleton", ["share scope", "shared scope"], "highest", ["strictVersion", "strict version"]];
console.log(grade("Mark React as a singleton; containers register into the shared scope and the highest version wins.", keys));
console.log(grade("We use Module Federation shared config.", keys));
console.log(grade("Singleton, share scope, highest version, and STRICTVERSION to fail fast.", keys));
```

```text expect id=grader
3/4 strictVersion
0/4 singleton, share scope, highest, strictVersion
4/4 complete
```

```js solution id=grader
function grade(answer, keywords) {
  const text = answer.toLowerCase();
  const missing = [];
  let hits = 0;
  for (const k of keywords) {
    const options = Array.isArray(k) ? k : [k];
    if (options.some(o => text.includes(o.toLowerCase()))) hits++;
    else missing.push(options[0]);
  }
  return `${hits}/${keywords.length} ${missing.length ? missing.join(", ") : "complete"}`;
}
const keys = ["singleton", ["share scope", "shared scope"], "highest", ["strictVersion", "strict version"]];
console.log(grade("Mark React as a singleton; containers register into the shared scope and the highest version wins.", keys));
console.log(grade("We use Module Federation shared config.", keys));
console.log(grade("Singleton, share scope, highest version, and STRICTVERSION to fail fast.", keys));
```

## Interview check

**Q: In one sentence, what is Module Federation?**
> A webpack 5 (and now Rspack/Vite via MF 2.0) feature that lets independently built and deployed applications load each other's modules at runtime while negotiating shared dependencies through a share scope.

**Q: In one sentence, why does tree shaking need ES modules?**
> Because ESM imports and exports are static, the bundler can know every used binding without executing code, which CommonJS's dynamic `require` and `module.exports` prevent.

**Q: In one sentence, what is INP?**
> The latency from a user interaction to the next paint, taken as roughly the worst interaction of the visit, with 200 ms or less at p75 as good.

**Q: In one sentence, what does a design token tier structure buy you?**
> Components consume semantic tokens, so themes and brands are a remapping of semantics to primitives without touching components.

**Q: In one sentence, how do you ship hashed assets and HTML?**
> Upload immutable, content-hashed assets with a one-year immutable cache first, then deploy `no-cache` HTML that references them, keeping old assets available for users on old HTML.
