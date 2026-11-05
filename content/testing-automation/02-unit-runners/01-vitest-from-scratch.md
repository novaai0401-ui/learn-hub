---
title: Vitest from scratch
description: Install, config, first test, watch mode, CI and the Vitest 5 changes.
minutes: 13
objectives:
  - Install and configure Vitest for a TypeScript project
  - Explain how Vitest uses the Vite pipeline
  - Run it in CI with the right reporters
---

## Explain it like I'm 10

Vitest is a fast tool for running JavaScript and TypeScript tests. It shares setup with the Vite build tool, re-runs tests as you save files, and fits easily into CI. This lesson installs it, writes a first test, and covers its newer features.

It is like a kitchen timer that also tastes the food. Every time you change the recipe, it quickly tastes again and tells you if something is off.

Tiny example: you write a test checking sum of 2 and 3 is 5. Save the file, and in watch mode Vitest runs it at once and shows a green tick. In CI, you split 40 test files across 3 machines with --shard=1/3 and so on, called sharding. Each machine works out its own share without talking to the others.

Words to know:
- Vitest: a test runner built on Vite.
- Vite: a fast build tool for web apps.
- Config: a file of settings.
- Watch mode: re-running tests automatically when files change.
- CI: continuous integration, automatic checks on every change.
- Sharding: splitting tests across machines.
- Browser mode: running tests in a real browser instead of a pretend one.
- Pool: the set of worker processes or threads running tests.

## Why Vitest

Vitest reuses Vite's transform pipeline and config, so TypeScript, JSX and ESM work with no Babel setup, and its API is
close to Jest's. **Vitest 5** (5.0.5 at the time of writing) requires Node 22.12 or later and Vite 6.4 or later.

## Install and config

```bash
npm install -D vitest
```

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node", // or "jsdom" / "happy-dom" for DOM tests
    coverage: { provider: "v8" },
  },
});
```

```json
{ "scripts": { "test": "vitest run", "test:watch": "vitest" } }
```

`vitest` alone watches when run in a terminal; `vitest run` runs once. Vitest detects CI and never watches there.

## First test

```ts
// src/slug.test.ts
import { describe, expect, it } from "vitest";
import { slug } from "./slug";

describe("slug", () => {
  it("lower-cases and hyphenates", () => {
    expect(slug("Hello World")).toBe("hello-world");
  });
  it.each([
    ["  a  ", "a"],
    ["A_B", "a-b"],
  ])("normalises %s", (input, want) => {
    expect(slug(input)).toBe(want);
  });
});
```

Import from `vitest` explicitly. `test.globals: true` gives Jest-style globals, but explicit imports are clearer and safer
for tooling. One catch: React Testing Library's auto-cleanup relies on a global `afterEach`, so without globals you call
`cleanup()` in a setup file, as `workbench/testing-lab/src/test-setup.ts` does.

## CI

```bash
npx vitest run --coverage --reporter=default --reporter=junit --outputFile.junit=reports/junit.xml
npx vitest run --shard=1/3     # split files across machines
npx vitest run --changed origin/main   # only tests affected by the diff
```

## What changed in Vitest 5

Upgraders should check the migration guide. The items most likely to bite:

* `clearMocks` now defaults to `true`, so mock call history clears between tests.
* `test.sequential` and `describe.sequential` are gone. Use `concurrent: false`.
* Worker ids (`VITEST_POOL_ID`, `VITEST_WORKER_ID`) start at 1.
* Vitest no longer searches parent directories for a config file.
* `coverage.include` and `coverage.exclude` match project-relative paths, and a pattern with no wildcard matches everything inside that directory.
* Attachments, failure screenshots, blob reports and HTML, JSON and JUnit reporter output move under `.vitest/`, and the JSON and JUnit reporters write to files by default rather than stdout.

## Browser Mode

jsdom imitates a browser. **Vitest Browser Mode** runs tests in a real one, through a provider such as `@vitest/browser-playwright`, so layout, focus and CSS are real, at the cost of speed. Use it for components whose behaviour depends on the browser. In Vitest 5 `browser.locators.exact` defaults to `true`, so text matches are exact and case-sensitive, and `toHaveTextContent` checks exact equality and no longer accepts a regex (use `toMatchTextContent` for partial or regex matches). The WebdriverIO provider moved to the vitest-community organisation.

```ts
// vitest.config.ts, with @vitest/browser-playwright installed
import { defineConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";

export default defineConfig({
  test: { browser: { enabled: true, provider: playwright(), instances: [{ browser: "chromium" }] } },
});
```

## Projects

One repository often needs several setups: `node` for server code, `jsdom` for components, a real browser for a few. `test.projects` holds them in one config, and `vitest run --project=browser` picks one. Each project has its own environment and setup files, while the run shares one report.

## Pools and isolation

By default each file runs in an isolated worker. `--pool=threads` can be faster, while `forks` (child processes) is the
safer default for native modules. `--no-isolate` is faster still, but state leaks between files. Tests marked
`test.concurrent` run at the same time within one file and must use the `expect` from the test context for snapshots.

```ts run
// A miniature it.each: expand a table into named cases.
function each<T extends unknown[]>(table: T[]) {
  return (title: string, fn: (...a: T) => boolean) => {
    for (const row of table) {
      let i = 0;
      const name = title.replace(/%s/g, () => String(row[i++]));
      console.log(`${fn(...row) ? "PASS" : "FAIL"} ${name}`);
    }
  };
}
const slug = (s: string) => s.trim().toLowerCase().replace(/[\s_]+/g, "-");
each<[string, string]>([["Hello World", "hello-world"], ["A_B", "a-b"], ["  a ", "a"]])(
  "slug(%s) is %s",
  (input, want) => slug(input) === want,
);
```

## Exercise: shard the files

`--shard=i/n` needs a stable split. Sort the file names, then give index `k` to shard `(k % n) + 1`. Print the files of
shard 2 of 3.

```ts exercise id=shardfiles
const files = ["e.test.ts", "a.test.ts", "d.test.ts", "b.test.ts", "c.test.ts"];
const shard = 2, total = 3;
// TODO: print each file of this shard
```

```text expect id=shardfiles
b.test.ts
e.test.ts
```

```ts solution id=shardfiles
const files = ["e.test.ts", "a.test.ts", "d.test.ts", "b.test.ts", "c.test.ts"];
const shard = 2, total = 3;
[...files].sort().forEach((f, k) => {
  if (k % total === shard - 1) console.log(f);
});
```

The real algorithm sorts differently (it hashes paths), but the requirement is the same: every shard must compute the same
split independently, with no coordination.

## Interview check

**Q: Why is Vitest fast?**
> It reuses Vite's on-demand transforms, caches them, and runs files in parallel workers. Watch mode follows the module graph, so only affected tests rerun.

**Q: `vitest` versus `vitest run`?**
> `vitest` is watch mode in a terminal, `vitest run` is a single run. In CI, Vitest does not watch, but use `run` so that intent is explicit.

**Q: Why are explicit imports better than `globals: true`?**
> No global type setup, no clash with other globals, and clear origin. The cost is having to call RTL's `cleanup` yourself, because it hooks into a global `afterEach`.

**Q: How do you run only what a PR affects?**
> `vitest run --changed <base>` uses the module graph. Keep a full run on main, because the graph misses non-code dependencies such as config or environment.

**Q: threads versus forks?**
> Threads share a process and start faster. Forks give stronger isolation and work with native modules that are not thread-safe. Pick forks if you see segfaults or hangs.
