---
title: A test runner from scratch
description: describe, it, hooks, async, isolation and reporting in under 60 lines.
minutes: 14
objectives:
  - Separate collection from execution
  - Implement hooks and async tests
  - Explain why runners isolate failures
---

## Explain it like I'm 10

A test runner is the program that finds your tests, runs them, and reports what passed and failed. This lesson builds a small one from scratch, so the tools you use every day stop being magic.

It is like a teacher running a spelling test. They group questions into sections, read each one, set up the room before and tidy after, wait for slow answers, and at the end write up the scores.

Tiny example: you register two tests in a group called "maths". One checks 2 plus 2 is 4, and passes. One checks 2 times 2 is 5, and throws an error. The runner catches that error, keeps going, and prints "1 passed, 1 failed". A timeout stops a test that hangs forever.

Words to know:
- Test runner: a program that runs tests and reports results.
- describe: a function that groups related tests.
- it: a function that defines one test.
- Hook: code that runs before or after tests, like setup or cleanup.
- Async: code that finishes later, such as waiting for a network reply.
- Isolation: each test not affecting the others.
- only and skip: flags to run just one test or leave one out.

## How a runner works

Every xUnit-style runner has two phases:

1. **Collection**: calling `describe` and `it` only *registers* functions. No test runs yet.
2. **Execution**: walk the tree, run hooks and tests, catch each failure, report.

That split explains a classic bug: code directly inside a `describe` body runs at collection time, before any `beforeEach`.

```typescript run
type Test = { name: string; fn: () => unknown };
type Suite = { name: string; tests: Test[]; before: (() => unknown)[]; after: (() => unknown)[] };
const suites: Suite[] = [];
let current: Suite;
const describe = (name: string, body: () => void) => {
  current = { name, tests: [], before: [], after: [] };
  suites.push(current);
  body();
};
const it = (name: string, fn: () => unknown) => current.tests.push({ name, fn });
const beforeEach = (fn: () => unknown) => current.before.push(fn);
const afterEach = (fn: () => unknown) => current.after.push(fn);

async function run() {
  let passed = 0, failed = 0;
  for (const s of suites) {
    console.log(s.name);
    for (const t of s.tests) {
      try {
        for (const h of s.before) await h();
        await t.fn();
        passed++; console.log(`  ok   ${t.name}`);
      } catch (e) {
        failed++; console.log(`  FAIL ${t.name}: ${(e as Error).message}`);
      } finally {
        for (const h of s.after) await h();
      }
    }
  }
  console.log(`${passed} passed, ${failed} failed`);
}

describe("stack", () => {
  let items: number[];
  console.log("(collection: describe body runs now)");
  beforeEach(() => { items = []; });
  it("starts empty", () => { if (items.length) throw new Error("not empty"); });
  it("async works", async () => { await Promise.resolve(); items.push(1); });
  it("reports failure", () => { throw new Error("boom"); });
  it("is isolated", () => { if (items.length) throw new Error("leaked"); });
});
await run();
```

Details that matter:

- The `try` wraps hooks too, and `finally` guarantees cleanup after failure.
- `await` on every call handles both sync and async tests. Forgetting `await` in a real test means it can pass before its assertions run.
- One test's exception cannot stop the others.

## What real runners add

| Feature | Vitest / Jest | pytest | JUnit 5 |
|---|---|---|---|
| Discovery | File glob | `test_*` names | `@Test` |
| Setup | `beforeEach` | Fixtures with scopes | `@BeforeEach` |
| Parametrise | `it.each` | `@pytest.mark.parametrize` | `@ParameterizedTest` |
| Isolation | Worker per file | Same process by default | New instance per test method |

Jest and Vitest isolate each test *file*, not each test. State in a module survives between tests in a file.

## Exercise: only and skip

Add `only` and `skip`. If any test is marked `only`, run just those. Skipped tests print `skip`.

```typescript exercise id=only
type T = { name: string; fn: () => void; mode?: "only" | "skip" };
const tests: T[] = [
  { name: "a", fn: () => {} },
  { name: "b", fn: () => {}, mode: "skip" },
  { name: "c", fn: () => {}, mode: "only" },
];
function run(ts: T[]) {
  for (const t of ts) console.log(`ok ${t.name}`); // TODO
}
run(tests);
run(tests.slice(0, 2));
```

```text expect id=only
ok c
ok a
skip b
```

```typescript solution id=only
type T = { name: string; fn: () => void; mode?: "only" | "skip" };
const tests: T[] = [
  { name: "a", fn: () => {} },
  { name: "b", fn: () => {}, mode: "skip" },
  { name: "c", fn: () => {}, mode: "only" },
];
function run(ts: T[]) {
  const focused = ts.filter((t) => t.mode === "only");
  for (const t of focused.length ? focused : ts) {
    if (t.mode === "skip") { console.log(`skip ${t.name}`); continue; }
    t.fn();
    console.log(`ok ${t.name}`);
  }
}
run(tests);
run(tests.slice(0, 2));
```

## Exercise: timeouts

A test that never resolves must not hang the run. Use `Promise.race` with a timer. Print `timeout` or `ok`.

```typescript exercise id=timeout
async function withTimeout(fn: () => Promise<unknown>, ms: number): Promise<string> {
  await fn(); // TODO: race it, and clear the timer
  return "ok";
}
console.log(await withTimeout(async () => {}, 20));
console.log("TODO hanging test");
```

```text expect id=timeout
ok
timeout
```

```typescript solution id=timeout
async function withTimeout(fn: () => Promise<unknown>, ms: number): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<string>((res) => { timer = setTimeout(() => res("timeout"), ms); });
  const result = await Promise.race([fn().then(() => "ok"), limit]);
  clearTimeout(timer);
  return result;
}
console.log(await withTimeout(async () => {}, 20));
console.log(await withTimeout(() => new Promise(() => {}), 20));
```

## Interview check

**Q: In what order do describe bodies and beforeEach run?**
> All describe bodies run during collection, then for each test beforeEach, the test, afterEach.

**Q: What happens if you forget to await an async assertion?**
> The test can finish first and pass, and the rejection may surface elsewhere or never. Lint rules such as no-floating-promises catch it.

**Q: How does a runner handle one failing test?**
> It catches the exception per test, records it, always runs teardown, and continues.

**Q: Does JUnit share an instance across test methods?**
> By default no: JUnit creates a new instance per method to isolate fields. `@TestInstance(PER_CLASS)` changes that.

**Q: Should `.only` reach main?**
> No, it silently disables other tests. Vitest's `allowOnly` defaults to `!process.env.CI`, so `.only` already fails where `CI` is set; for Jest use a lint rule such as `jest/no-focused-tests`.
