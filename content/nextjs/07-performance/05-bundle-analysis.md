---
title: Bundle analysis and keeping client JS small
description: next analyze for Turbopack, @next/bundle-analyzer for webpack, reading the module graph, barrel files, optimizePackageImports and bundle budgets in CI.
minutes: 14
objectives:
  - Run the right bundle analyzer for Turbopack and webpack builds in Next 16
  - Find why a heavy module is in the client bundle and fix it
  - Enforce a per-route budget in CI
---

## Explain it like I'm 10

The browser has to download and run all your client JavaScript, so smaller is faster. Bundle analysis tools draw a map of what is inside your bundle and why. Common culprits are big libraries, "barrel" files that pull in far more than you use, and code that accidentally became client code. Budgets in your build pipeline stop size from creeping up.

Think of packing a school bag. The analysis is tipping it out on the floor to see what is making it heavy. A barrel file is a box labelled "stationery" that you grabbed for one pencil but which holds 200 items.

Example: importing one icon from an icon library's index pulls in 500 icons. optimizePackageImports, or importing the single icon file, brings it back to one.

**Words to know**
- **Bundle**: the packaged JavaScript sent to the browser.
- **Bundle analyzer**: a tool visualising bundle contents.
- **Module graph**: the network of imports between files.
- **Barrel file**: an index file re-exporting many modules.
- **optimizePackageImports**: a Next.js setting that imports only used parts of listed packages.
- **Bundle budget**: a size limit checked in CI.

## The tools in 16

| Bundler | Tool | How |
|---|---|---|
| **Turbopack** (default in 16) | built-in analyzer, added in **16.1** as `next experimental-analyze`, documented as **`next analyze`** in 16.4 | `npx next analyze` builds the module graph (no app build artefacts) and serves an interactive UI on port 4000; `--output --snapshot <name>` writes to `.next/diagnostics/analyze`; `next analyze export --snapshot <name>` (16.4) streams JSON Lines for scripts |
| **webpack** (`next build --webpack`) | `@next/bundle-analyzer` plugin | wrap the config: `withBundleAnalyzer({ enabled: process.env.ANALYZE === "true" })`, then `ANALYZE=true npm run build`; opens treemaps for client, Node server and Edge bundles |

```ts
// next.config.ts (webpack builds only)
import bundleAnalyzer from "@next/bundle-analyzer";
const withBundleAnalyzer = bundleAnalyzer({ enabled: process.env.ANALYZE === "true" });
export default withBundleAnalyzer({ /* config */ });
```

Since 16.0, `next build` no longer prints per-route "First Load JS" sizes, so the analyzer (or Lighthouse/field
data) is where you get numbers now. The Turbopack analyzer can filter by **route**, **environment** (client or server)
and file type, and shows **import traces**: the chain of imports that pulled a module in. That chain is what you
need to fix a regression.

## Reading the result: the usual suspects

| Finding | Cause | Fix |
|---|---|---|
| `moment`, `lodash`, a chart library in the **client** graph of a mostly static page | imported by a `"use client"` file, often high in the tree | move the work into a Server Component, or `next/dynamic` it below the fold |
| a whole icon library for 3 icons | barrel file (`index.ts` re-exporting everything) defeats tree shaking in dev and sometimes prod | deep imports, or `optimizePackageImports: ["icon-lib"]` (many popular libraries such as `lucide-react`, `date-fns`, `lodash-es` are optimised by default) |
| a server SDK (DB driver, AWS SDK) in the client graph | a shared util imported from both sides | `import "server-only"` in the util, split client-safe helpers out |
| the same library twice in different versions | dependency ranges | dedupe the lockfile, align versions in the monorepo |
| big JSON or translations in the client | imported dictionary | load in Server Components, pass only needed strings |
| polyfills | old `browserslist` | update targets |

Server bundle size matters less for users but affects cold start and memory; `serverExternalPackages` keeps
native or huge server packages out of the bundle and loads them from `node_modules` at runtime.

## Budgets in CI

A senior answer is not "we ran the analyzer once". Store snapshots per build, compare against `main`, fail the
pipeline (Tekton task / Harness step) when a route's client JS grows beyond a budget, and print the import trace
of new heavy modules in the PR comment.

```bash
npx next analyze --output --snapshot pr-123
npx next analyze export --snapshot pr-123 > bundle-graph.jsonl     # then a script checks budgets
```

## Simulation: why is this module in the client bundle?

```typescript run
const imports: Record<string, string[]> = {
  "app/page.tsx": ["components/Header.tsx", "components/PriceChart.tsx"],
  "components/Header.tsx": ["lib/format.ts"],
  "components/PriceChart.tsx": ["chart-lib", "lib/format.ts"],
  "lib/format.ts": ["moment"],
  "chart-lib": [], moment: [],
};
const useClient = new Set(["components/PriceChart.tsx"]);
const sizeKb: Record<string, number> = { "chart-lib": 180, moment: 70, "lib/format.ts": 1, "components/PriceChart.tsx": 3 };

function clientTraces(entry: string) {
  const traces = new Map<string, string[]>();
  const walk = (m: string, client: boolean, chain: string[]) => {
    const isClient = client || useClient.has(m);
    const here = [...chain, m];
    if (isClient && !traces.has(m)) traces.set(m, here);
    for (const i of imports[m] ?? []) walk(i, isClient, here);
  };
  walk(entry, false, []);
  return traces;
}
const t = clientTraces("app/page.tsx");
const total = [...t.keys()].reduce((s, m) => s + (sizeKb[m] ?? 0), 0);
console.log("client JS:", total, "kB");
for (const [m, chain] of t) if ((sizeKb[m] ?? 0) >= 50) console.log(`${m} (${sizeKb[m]} kB): ${chain.join(" -> ")}`);
```

Note that `moment` is client-side only because `PriceChart` imports `lib/format.ts`. The Header's import of
the same file stays on the server.

## Exercise: enforce a budget

`check(routes, budgets)` receives client JS per route (kB) for the base branch and the PR, and budgets per route.
Return one line per route in input order: `"<route> ok"`, `"<route> over budget by <n>kB"` (PR size minus budget),
or `"<route> grew <n>%"` when it is within budget but grew more than 10% over base (rounded to a whole percent).
Over-budget wins.

```typescript exercise id=bundle-budget
type R = { route: string; base: number; pr: number };
function check(rs: R[], budgets: Record<string, number>): string[] {
  // TODO
  return [];
}
console.log(check([
  { route: "/", base: 90, pr: 92 },
  { route: "/product/[id]", base: 140, pr: 210 },
  { route: "/search", base: 100, pr: 125 },
], { "/": 120, "/product/[id]": 180, "/search": 150 }).join("\n"));
```

```text expect id=bundle-budget
/ ok
/product/[id] over budget by 30kB
/search grew 25%
```

```typescript solution id=bundle-budget
type R = { route: string; base: number; pr: number };
function check(rs: R[], budgets: Record<string, number>): string[] {
  return rs.map((r) => {
    const b = budgets[r.route];
    if (b !== undefined && r.pr > b) return `${r.route} over budget by ${r.pr - b}kB`;
    const growth = ((r.pr - r.base) / r.base) * 100;
    if (growth > 10) return `${r.route} grew ${Math.round(growth)}%`;
    return `${r.route} ok`;
  });
}
console.log(check([
  { route: "/", base: 90, pr: 92 },
  { route: "/product/[id]", base: 140, pr: 210 },
  { route: "/search", base: 100, pr: 125 },
], { "/": 120, "/product/[id]": 180, "/search": 150 }).join("\n"));
```

## Interview check

**Q: How do you analyze bundles in Next.js 16?**
> With Turbopack (the default), `next analyze` (introduced as `next experimental-analyze` in 16.1): an interactive module graph filterable by route and client/server, with import traces, plus `--output` snapshots and `next analyze export` for CI. For webpack builds, `@next/bundle-analyzer` with `ANALYZE=true`.

**Q: The analyzer shows a 200 kB chart library on your landing page. What do you do?**
> Follow the import trace to the `"use client"` file that pulls it in; if the chart is below the fold, load it with `next/dynamic` (optionally `ssr: false`), or render a static version on the server; make sure no shared util drags it into other routes.

**Q: What are barrel files and why do they hurt?**
> An `index.ts` that re-exports a whole library; importing one symbol can pull in or force the bundler to parse all of it. Use deep imports or `optimizePackageImports`, which rewrites imports to the specific modules.

**Q: How do you stop bundle regressions over time?**
> Per-route budgets in CI from analyzer snapshots compared to the base branch, import traces in PR comments, lint rules on `"use client"` placement, `server-only` on server modules, and field Web Vitals per route.

**Q: Does `next build` still show First Load JS per route?**
> No, the size columns were removed in 16.0. Use the analyzer, or Lighthouse and field data, for numbers.
