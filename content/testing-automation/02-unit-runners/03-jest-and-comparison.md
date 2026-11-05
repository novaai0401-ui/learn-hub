---
title: Jest from scratch, and Vitest compared
description: Setup with TypeScript and Next.js, the ESM problem, and when each runner fits.
minutes: 11
objectives:
  - Configure Jest 30 with TypeScript and jsdom
  - Explain Jest's module system and the ESM trade-offs
  - Plan a migration to Vitest
---

## Explain it like I'm 10

Jest is an older, very popular JavaScript test runner. This lesson sets it up with TypeScript and Next.js, explains why modern module formats cause it trouble, and compares it with Vitest so you know when each fits.

It is like comparing two bikes. One is a trusted older model everyone knows how to fix. The other is newer and lighter. Both get you there; the best one depends on your roads.

Tiny example: moving from Jest to Vitest, the call jest.fn becomes vi.fn, and jest.mock becomes vi.mock. jest.requireActual becomes await vi.importActual, and mock factories must list their exports by name. A project already built with Vite often finds Vitest easier; an old project with lots of Jest setup may stay.

Words to know:
- Jest: a widely used JavaScript test runner.
- Vitest: a newer test runner built on Vite.
- TypeScript: JavaScript with types.
- ESM: ECMAScript modules, the modern import and export format.
- CommonJS: the older require-style module format.
- Transform: converting code before it runs, like TypeScript to JavaScript.
- Migration: moving from one tool to another.

## Setup

**Jest 30** is the current major. A TypeScript and DOM project:

```bash
npm install -D jest @types/jest ts-jest jest-environment-jsdom @testing-library/jest-dom
npx ts-jest config:init
```

```ts
// jest.config.ts
import type { Config } from "jest";

const config: Config = {
  preset: "ts-jest",
  testEnvironment: "jsdom",        // separate package since Jest 28
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1", "\\.css$": "<rootDir>/test/style-stub.js" },
  collectCoverageFrom: ["src/**/*.{ts,tsx}"],
};
export default config;
```

```ts
// jest.setup.ts
import "@testing-library/jest-dom";
```

For speed, swap `ts-jest` for `@swc/jest`, with the caveat that neither SWC nor Babel type-checks. Next.js provides
`next/jest`, which loads `next.config`, handles CSS and images, and uses the SWC transform.

CI:

```bash
npx jest --ci --coverage --maxWorkers=2 --shard=1/3
```

`--ci` stops new snapshots being written automatically, so a missing snapshot fails instead of quietly being created.

## How Jest differs

Jest has its own module registry and runs each file in a `vm` context. That gives it strong mocking (`jest.mock`,
`jest.resetModules`), and it is why native ESM support still needs `--experimental-vm-modules` and
`jest.unstable_mockModule`. A CommonJS transform is what most projects actually run.

| | Vitest | Jest |
|---|---|---|
| Transform | Vite pipeline, shares your app config | Babel, ts-jest or SWC, separate config |
| ESM and TS | Native | Needs a transform; ESM is experimental |
| Watch | Module graph | Git-based plus dependency graph |
| Browser tests | Browser Mode | jsdom only |
| Ecosystem | Jest-compatible API | Largest, React Native default |

**Choose:** Vitest for anything Vite-based or new. Stay on Jest when React Native or heavy Jest-specific infrastructure makes
migration poor value. Do not migrate for its own sake.

**Migration:** replace `jest` with `vi` in code (`jest.fn` becomes `vi.fn`), note `vi.mock` factories must return named exports
explicitly and a default as `default`, switch `jest.requireActual` to `await vi.importActual`, and enable `globals` at first
to keep the diff small.

```ts run
// jest.resetModules in miniature: a registry caches module instances.
const factories: Record<string, () => { count: number }> = { counter: () => ({ count: 0 }) };
let registry: Record<string, { count: number }> = {};
const require_ = (name: string) => (registry[name] ??= factories[name]());

require_("counter").count++;
console.log(require_("counter").count); // cached: the same instance
registry = {}; // resetModules
console.log(require_("counter").count); // a fresh instance
```

## Exercise: migrate the calls

Convert Jest calls in each source line to Vitest by mapping `jest.requireActual(` to `await vi.importActual(` and every
other `jest.` to `vi.`. Print the converted lines.

```ts exercise id=migrate
const lines = ["const f = jest.fn();", "jest.mock('./a');", "const r = jest.requireActual('./a');"];
// TODO
```

```text expect id=migrate
const f = vi.fn();
vi.mock('./a');
const r = await vi.importActual('./a');
```

```ts solution id=migrate
const lines = ["const f = jest.fn();", "jest.mock('./a');", "const r = jest.requireActual('./a');"];
for (const l of lines) {
  console.log(l.replace("jest.requireActual(", "await vi.importActual(").replace(/jest\./g, "vi."));
}
```

## Interview check

**Q: Would you migrate a large Jest suite to Vitest?**
> Only with a reason: slow CI, or ESM dependencies that keep breaking the transform. Measure a pilot first. If Jest works and the pain is low, the migration has no user value.

**Q: Why does Jest struggle with ESM?**
> Its mocking is built around a synchronous CommonJS registry, and ESM imports are static and asynchronous. Hence the `unstable_mockModule` API, used with dynamic imports.

**Q: What does `--ci` do?**
> It stops snapshots being written on their own. Without it, a missing snapshot is created and the test passes, proving nothing.

**Q: Does `@swc/jest` type-check?**
> No, it strips types. Run `tsc --noEmit` as a separate CI step.

**Q: What does `jest.resetModules` do?**
> It clears the module registry so the next `require` yields fresh module state. It is useful for testing behaviour at import time, such as reading environment variables.
