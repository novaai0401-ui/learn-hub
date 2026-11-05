---
title: Debugging scenarios
description: Production incidents interviewers describe, with a systematic triage for stale data, slow pages, hydration errors and deploy failures.
minutes: 16
objectives:
  - Triage a stale-data report layer by layer
  - Diagnose slow TTFB, streaming and build failures
  - Communicate root cause and fix like a lead
---

## Explain it like I'm 10

Interviewers describe real production problems and ask how you would find the cause. This lesson covers prices staying old after edits, pages suddenly getting slow, streaming working locally but not in production, errors after a deploy, failed upgrades, and memory growing until the server is killed, each with a step-by-step way to investigate.

Think of a detective. First collect clues (what changed, where, when), form a guess, test it, then fix and make sure it cannot happen again.

Example: "Prices are stale after admin updates." Check the layers one by one: does a hard reload fix it (browser cache)? Do the response headers show a CDN or Next cache HIT? Does it depend on which pod answered? If the save simply never revalidates, the fix is to call updateTag (or revalidateTag with "max") for the price tag in the Server Action that saves.

**Words to know**
- **Triage**: deciding what to check first.
- **Stale data**: cached data that is out of date.
- **TTFB**: time to first byte from the server.
- **Buffering proxy**: a proxy that holds the whole response, which breaks streaming.
- **ChunkLoadError**: the browser asking for a file from an old deploy.
- **OOMKilled**: a container stopped for using too much memory.

## Scenario 1: "Prices are stale after the admin updates them"

Walk the layers from the user outward:

```text
1. Browser Router Cache   -> does a hard reload fix it? then it is client cache: mutate via Server Action
                             with updateTag/revalidatePath, or router.refresh()
2. CDN / ingress cache    -> check response headers (Age, x-cache, Cache-Control s-maxage)
3. Full Route Cache       -> is the route static (○/● in build output)? x-nextjs-cache: HIT/STALE/MISS
4. Data Cache / use cache -> is the price fetch cached? which tags? did revalidateTag run (logs)?
5. Multiple pods          -> does the bug depend on which pod you hit? shared cacheHandler + tag sync
6. Origin                 -> is the DB/replica itself behind (read replica lag)?
```

## Scenario 2: "Page TTFB jumped from 100 ms to 2 s after a small change"

Likely a route went **static -> dynamic**: someone added `cookies()`, `headers()` or `searchParams` in a layout,
or a `no-store` fetch. Check `next build` output (○ became ƒ). Fix: move the request-time read into a small
Suspense-wrapped component (PPR) or a Client Component; guard with `dynamic = "error"` or Cache Components validation.

## Scenario 3: "Works in dev, streaming does not work in prod"

Buffering proxy (nginx, OpenShift HAProxy route, corporate gateway), compression middleware buffering, or an
`await` at the top of the layout blocking everything. Check with `curl -N` for chunked arrival.

## Scenario 4: "Failed to find Server Action" / ChunkLoadError after deploy

Version skew during rolling update, or pods built separately with different encryption keys/build ids. Same
image everywhere, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, `deploymentId`, keep old static assets.

## Scenario 5: "Build fails after upgrading to 16"

Custom `webpack` config with Turbopack default (use `--webpack` or migrate), sync `params`/`cookies()` access
(run the async API codemod), missing `default.tsx` in parallel slots, `middleware` -> `proxy` rename, Node < 20.9,
`next lint` removed (use ESLint CLI), `revalidateTag` without a profile (type error).

## Scenario 6: memory grows until OOMKilled

In-memory ISR/use cache LRU (`cacheMaxMemorySize` default 50 MB, but entries can be large), module-level
caches/maps growing per request, large `unstable_cache` keys, image optimiser. Heap snapshot via `--inspect`,
set memory limits with headroom, move cache to Redis.

## Simulation: triage helper

```typescript run
type Obs = { hardReloadFixes: boolean; xNextjsCache?: "HIT" | "STALE" | "MISS"; podDependent: boolean; cdnAge: number; buildSymbol: "○" | "●" | "ƒ" };
function triage(o: Obs): string {
  if (o.hardReloadFixes) return "Router Cache: revalidate inside the Server Action (updateTag) or router.refresh()";
  if (o.cdnAge > 0) return "CDN serving cached copy: purge or fix Cache-Control";
  if (o.podDependent) return "per-pod caches: shared cacheHandler + tag coordination";
  if (o.buildSymbol !== "ƒ" && o.xNextjsCache === "HIT") return "Full Route Cache: revalidateTag/revalidatePath not called or wrong tag";
  return "check Data Cache tags and origin replica lag";
}
console.log(triage({ hardReloadFixes: true, podDependent: false, cdnAge: 0, buildSymbol: "ƒ" }));
console.log(triage({ hardReloadFixes: false, podDependent: true, cdnAge: 0, buildSymbol: "●", xNextjsCache: "HIT" }));
console.log(triage({ hardReloadFixes: false, podDependent: false, cdnAge: 0, buildSymbol: "●", xNextjsCache: "HIT" }));
```

## Exercise: why did the route become dynamic?

`whyDynamic(diff)` receives lines added in a PR and returns the first line that would make a static route
dynamic (previous model), or `"still static"`. Triggers: `cookies()`, `headers()`, `searchParams`,
`connection()`, `cache: "no-store"`, `revalidate = 0`, `force-dynamic`.

```typescript exercise id=why-dynamic
function whyDynamic(lines: string[]): string {
  // TODO
  return "still static";
}
console.log(whyDynamic(["import { Badge } from './badge'", "const theme = (await cookies()).get('t')", "await headers()"]));
console.log(whyDynamic(["const r = await fetch(url, { cache: \"no-store\" })"]));
console.log(whyDynamic(["const r = await fetch(url)", "export const revalidate = 300"]));
```

```text expect id=why-dynamic
const theme = (await cookies()).get('t')
const r = await fetch(url, { cache: "no-store" })
still static
```

```typescript solution id=why-dynamic
function whyDynamic(lines: string[]): string {
  const triggers = [/cookies\(\)/, /headers\(\)/, /searchParams/, /connection\(\)/, /cache:\s*"no-store"/, /revalidate\s*=\s*0\b/, /force-dynamic/];
  return lines.find((l) => triggers.some((t) => t.test(l))) ?? "still static";
}
console.log(whyDynamic(["import { Badge } from './badge'", "const theme = (await cookies()).get('t')", "await headers()"]));
console.log(whyDynamic(["const r = await fetch(url, { cache: \"no-store\" })"]));
console.log(whyDynamic(["const r = await fetch(url)", "export const revalidate = 300"]));
```

## Interview check

**Q: A user reports stale data. What is your first question?**
> Does a hard reload fix it, and does it depend on which server answered? That separates browser Router Cache from server caches and per-pod divergence quickly.

**Q: How do you see whether Next served from cache?**
> Response headers: `x-nextjs-cache` (HIT/STALE/MISS) on ISR routes, `Cache-Control`, CDN `Age`; plus `next build` symbols and verbose cache logging (`NEXT_PRIVATE_DEBUG_CACHE=1` for cache handlers).

**Q: TTFB regressed after adding a theme toggle. Why?**
> Reading `cookies()` in the root layout made every route dynamic. Read the theme in a small Suspense-wrapped component or client-side with a blocking inline script, keeping routes static.

**Q: How do you confirm streaming end to end?**
> `curl -N` and watch chunks arrive over time; check `Transfer-Encoding: chunked` and that no proxy adds `Content-Length` after buffering.

**Q: How do you explain an incident to stakeholders?**
> Impact, timeline, root cause in one sentence (e.g. "per-pod ISR caches diverged because invalidation reached one pod"), fix, and the guard that prevents recurrence (shared cache handler, preflight check in the pipeline).
