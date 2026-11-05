---
title: Rapid-fire Q&A
description: Short, version-aware answers to the Next.js questions asked most often, with a self-quiz.
minutes: 15
objectives:
  - Answer the 25 most common Next.js questions in one or two sentences
  - State the version for every version-specific fact
  - Spot the trap in each question
---

## Explain it like I'm 10

A quick-fire set of the Next.js questions asked most often, with short answers that say which version they apply to, because many behaviours changed between versions. It ends with a self-quiz.

Think of a quiz show round where each answer must be quick and exact, and "it depends on the version" is a valid start if you then say how.

Example: "Is fetch cached by default?" Short answer: in Next 14, yes; from Next 15, no, unless you opt in.

**Words to know**
- **Rapid-fire**: many short questions answered quickly.
- **Version-aware**: an answer that names which version it applies to.
- **App Router / Pages Router**: the newer and older routing systems.
- **Self-quiz**: questions to test yourself.

Answer out loud first, then compare. Interviewers at senior level care less about the definition and more
about the **trade-off** and the **version**. Always say which version and whether Cache Components is on.

| # | Question | Crisp answer |
|---|---|---|
| 1 | Default component type in `app/`? | Server Component. |
| 2 | What does `"use client"` mark? | A module boundary; it and its imports join the client bundle. |
| 3 | `"use server"` marks? | Server Functions (actions), not Server Components. |
| 4 | Layout vs template? | Layout persists; template remounts per navigation. |
| 5 | `params` in 15/16? | A Promise; sync access removed in 16. |
| 6 | fetch cached by default? | 14 yes; 15/16 no ("auto no cache"), but the route may still prerender. |
| 7 | GET route handler cached? | 14 static by default; 15+ dynamic by default. |
| 8 | Four caches? | Request memoization, Data Cache, Full Route Cache, Router Cache. |
| 9 | Router cache in 15? | Page segments not reused (staleTimes.dynamic 0); layouts/loading reused. |
| 10 | Enable PPR in 16? | `cacheComponents: true`. |
| 11 | `use cache` key? | build id + function id + args + closures. |
| 12 | `revalidateTag` in 16? | Needs a profile: `revalidateTag(tag, "max")` = SWR. |
| 13 | `updateTag`? | Server-Action-only, read-your-writes. |
| 14 | `refresh()`? | Re-render the client router from an action, no cache invalidation. |
| 15 | Middleware in 16? | Renamed `proxy.ts`, Node runtime only. |
| 16 | `NEXT_PUBLIC_`? | Inlined at build. |
| 17 | `output: "standalone"`? | Minimal traced server for Docker. |
| 18 | Default bundler in 16? | Turbopack for dev and build; `--webpack` to opt out. |
| 19 | Parallel route slot without default.tsx in 16? | Build fails. |
| 20 | Intercepting `(..)` counts what? | Route segments, not folders. |
| 21 | Hydration error top causes? | Time, randomness, browser APIs in render, invalid nesting, extensions. |
| 22 | Static export loses? | ISR, actions, proxy, dynamic routes beyond generateStaticParams, image optimiser. |
| 23 | Who protects data, proxy or DAL? | DAL and each action; proxy is optimistic. |
| 24 | ISR first visitor after expiry sees? | Stale page; regeneration in background. |
| 25 | Minimum Node for 16? | 20.9. |

## Simulation: version-aware answer bot

```typescript run
const facts: Record<string, Record<string, string>> = {
  "fetch default": { "14": "cached (force-cache)", "15": "not cached", "16": "not cached" },
  "middleware file": { "14": "middleware.ts (edge)", "15": "middleware.ts (edge; node stable in 15.5)", "16": "proxy.ts (node)" },
  "PPR flag": { "14": "experimental.ppr", "15": "experimental.ppr (canary)", "16": "cacheComponents: true" },
  "bundler default": { "14": "webpack", "15": "webpack (turbopack dev opt-in)", "16": "turbopack" },
};
for (const [q, byV] of Object.entries(facts)) console.log(q.padEnd(16), Object.entries(byV).map(([v, a]) => `${v}: ${a}`).join(" | "));
```

## Exercise: grade the answers

`grade(answers)` compares a candidate's answers (question id to answer) with the key and prints the score
and the ids answered wrong, in key order. Matching is case-insensitive and ignores surrounding spaces.

```typescript exercise id=rapid-grade
const KEY: Record<string, string> = { q5: "promise", q6: "no", q10: "cacheComponents", q15: "proxy.ts", q18: "turbopack" };
function grade(a: Record<string, string>): string {
  // TODO: "score 3/5 wrong: q6,q15"
  return "";
}
console.log(grade({ q5: " Promise ", q6: "yes", q10: "cachecomponents", q15: "middleware.ts", q18: "Turbopack" }));
console.log(grade({ q5: "promise", q6: "no", q10: "cacheComponents", q15: "proxy.ts", q18: "turbopack" }));
```

```text expect id=rapid-grade
score 3/5 wrong: q6,q15
score 5/5 wrong: none
```

```typescript solution id=rapid-grade
const KEY: Record<string, string> = { q5: "promise", q6: "no", q10: "cacheComponents", q15: "proxy.ts", q18: "turbopack" };
function grade(a: Record<string, string>): string {
  const ids = Object.keys(KEY);
  const wrong = ids.filter((id) => (a[id] ?? "").trim().toLowerCase() !== KEY[id].toLowerCase());
  return `score ${ids.length - wrong.length}/${ids.length} wrong: ${wrong.length ? wrong.join(",") : "none"}`;
}
console.log(grade({ q5: " Promise ", q6: "yes", q10: "cachecomponents", q15: "middleware.ts", q18: "Turbopack" }));
console.log(grade({ q5: "promise", q6: "no", q10: "cacheComponents", q15: "proxy.ts", q18: "turbopack" }));
```

## Interview check

**Q: "Is fetch cached in Next.js?" What is the trap?**
> The version. 14 cached by default; 15 and 16 do not cache fetch in the Data Cache, yet a route with no dynamic APIs is still prerendered so the result is frozen until revalidation. With Cache Components you cache with `use cache` instead.

**Q: Can a Client Component be async?**
> No; async components are Server Components only. In a Client Component unwrap a promise with `use()` under Suspense, or use a data library.

**Q: What does `connection()` do?**
> Awaiting it from `next/server` marks the render as request-time (dynamic), replacing `unstable_noStore`; useful before reading `Date.now()` or env values that must be per request.

**Q: What is `after()`?**
> A `next/server` API (stable in 15.1) to schedule work after the response is sent (logging, analytics) in Server Components, actions, route handlers and proxy.

**Q: What does `server-only` do?**
> A package whose import makes the build fail if the module is pulled into a client bundle; guards DB and secret-handling modules.
