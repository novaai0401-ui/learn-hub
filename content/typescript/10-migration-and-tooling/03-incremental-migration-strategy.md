---
title: Incremental migration strategy
description: Migrating a real JS codebase to strict TypeScript - ordering, typing boundaries first, ratcheting strictness, and tracking any.
minutes: 12
objectives:
  - Plan a file-by-file migration that keeps the app shippable
  - Ratchet strictness flags without a big-bang rewrite
  - Measure progress and avoid any-leakage
---

## Explain it like I'm 10

Moving a large JavaScript codebase to strict TypeScript all at once is risky. A good plan goes step by step: switch on TypeScript gently, type the edges where data comes in and goes out first, then turn up strictness bit by bit while counting the remaining "any" types so they only go down.

Think of cleaning a very messy house. You do not empty everything at once. You do the front door first, then one room at a time, and keep a chart that only ever goes up.

Example: start with allowJs and a type-check step in CI. Convert small files that import no other JS first, and type the API client early. Then switch on noImplicitAny, then strictNullChecks, and fail CI if the count of any types or suppression comments goes up.

**Words to know**
- **Incremental migration**: converting gradually while the app keeps working.
- **Boundary**: places where data enters or leaves, like APIs.
- **Ratcheting**: tightening a rule step by step and never letting it loosen.
- **any-leakage**: one any spreading untyped values to other code.

## A playbook that works

1. **Toolchain first.** Add `typescript`, a tsconfig with `allowJs`, `checkJs: false`, `noEmit`, and
   a `tsc --noEmit` CI step. The bundler keeps emitting. Nothing breaks.
2. **Types for dependencies.** Install `@types/*`; write minimal `.d.ts` shims (`declare module "x"`)
   for the rest.
3. **Leaves first.** Convert utility modules with no internal imports (`.js` → `.ts`), then move up
   the import graph. Each converted leaf improves inference for its importers.
4. **Boundaries early.** Type API clients, env config and shared models (with runtime validation):
   they flow everywhere.
5. **Ratchet strictness.** Turn on `noImplicitAny`, then `strictNullChecks` (the biggest one), then
   the rest of `strict`, then `noUncheckedIndexedAccess`. Use `@ts-expect-error` with ticket links
   for leftovers and count them.
6. **Lint.** `@typescript-eslint` with `no-explicit-any`, `no-floating-promises`, `ban-ts-comment`.

Per-folder strictness: a separate `tsconfig.strict.json` that `include`s migrated folders, checked in
CI, grows until it covers everything (or tools like `typescript-strict-plugin` per file).

## What "any-leakage" looks like

```typescript run
function legacyParse(s: string): any { return JSON.parse(s); }

const user = legacyParse('{"name":"Ada","age":"36"}');
const nextYear = user.age + 1;          // no error: any spreads silently
console.log(nextYear);                  // "361" – string concatenation, a real bug

function safeParse(s: string): unknown { return JSON.parse(s); }
const u = safeParse('{"name":"Ada","age":"36"}');
const age = typeof u === "object" && u !== null && "age" in u ? Number(u.age) : NaN;
console.log(age + 1);
```

Return `unknown` from boundaries; `any` disables checking for everything it touches.

## Exercise: migration progress report

Given a file list, report how many are `.ts`/`.tsx` vs `.js`/`.jsx`, the percentage converted
(rounded to an integer), and the JS files with no imports from other JS files ("leaves" to convert
next), sorted.

```typescript exercise id=migration-report
type File = { path: string; imports: string[] };

function report(files: File[]): { ts: number; js: number; percent: number; nextLeaves: string[] } {
  // TODO
  return { ts: 0, js: 0, percent: 0, nextLeaves: [] };
}

const files: File[] = [
  { path: "src/app.js", imports: ["src/api.js", "src/utils/date.ts"] },
  { path: "src/api.js", imports: ["src/utils/http.js"] },
  { path: "src/utils/http.js", imports: [] },
  { path: "src/utils/format.js", imports: ["src/utils/date.ts"] },
  { path: "src/utils/date.ts", imports: [] },
  { path: "src/ui/Button.tsx", imports: [] },
];
console.log(report(files));
```

```text expect id=migration-report
{
  "ts": 2,
  "js": 4,
  "percent": 33,
  "nextLeaves": [
    "src/utils/format.js",
    "src/utils/http.js"
  ]
}
```

```typescript solution id=migration-report
type File = { path: string; imports: string[] };

const isJs = (p: string) => /\.jsx?$/.test(p);

function report(files: File[]): { ts: number; js: number; percent: number; nextLeaves: string[] } {
  const js = files.filter((f) => isJs(f.path));
  const ts = files.length - js.length;
  const nextLeaves = js
    .filter((f) => !f.imports.some(isJs))
    .map((f) => f.path)
    .sort();
  return { ts, js: js.length, percent: Math.round((ts / files.length) * 100), nextLeaves };
}

const files: File[] = [
  { path: "src/app.js", imports: ["src/api.js", "src/utils/date.ts"] },
  { path: "src/api.js", imports: ["src/utils/http.js"] },
  { path: "src/utils/http.js", imports: [] },
  { path: "src/utils/format.js", imports: ["src/utils/date.ts"] },
  { path: "src/utils/date.ts", imports: [] },
  { path: "src/ui/Button.tsx", imports: [] },
];
console.log(report(files));
```

## Exercise: fix the strictNullChecks fallout

After enabling `strictNullChecks`, `find` returns `User | undefined`. Rewrite `displayName` so it
handles the missing case without `!`, returning `"unknown user"`.

```typescript exercise id=strict-null-fix
type User = { id: number; name: string; nickname?: string };
const users: User[] = [{ id: 1, name: "Ada", nickname: "Countess" }, { id: 2, name: "Bob" }];

function displayName(id: number): string {
  const u = users.find((x) => x.id === id)!;   // TODO: remove the `!`
  return u.nickname ?? u.name;
}

console.log([1, 2, 3].map((id) => { try { return displayName(id); } catch { return "crash"; } }).join(","));
```

```text expect id=strict-null-fix
Countess,Bob,unknown user
```

```typescript solution id=strict-null-fix
type User = { id: number; name: string; nickname?: string };
const users: User[] = [{ id: 1, name: "Ada", nickname: "Countess" }, { id: 2, name: "Bob" }];

function displayName(id: number): string {
  const u = users.find((x) => x.id === id);
  if (!u) return "unknown user";
  return u.nickname ?? u.name;
}

console.log([1, 2, 3].map((id) => { try { return displayName(id); } catch { return "crash"; } }).join(","));
```

## Interview check

**Q: How would you migrate a 200k-line JS app to TypeScript?**
> Incrementally: `allowJs` + `noEmit` type-check in CI, `@types` and shims, convert leaves up the import
> graph, type boundaries (API, config) with runtime validation early, then ratchet strict flags and
> track `any`/suppression counts. Never a big-bang rewrite.

**Q: Which strict flag hurts the most to enable, and why turn it on anyway?**
> `strictNullChecks`: it surfaces every possibly-undefined access. It also catches the most production
> bugs (`Cannot read properties of undefined`).

**Q: How do you stop `any` creeping back?**
> `noImplicitAny`, lint `no-explicit-any` and `no-unsafe-*` rules, return `unknown` from boundaries, and
> track counts (e.g. `type-coverage`) in CI.

**Q: Should the migration change runtime behaviour?**
> No. Keep conversion PRs type-only so they are easy to review; fix real bugs the types reveal in
> separate, tested changes.
