---
title: Build a test runner from scratch
description: What describe, it, expect and hooks really do, by implementing them.
minutes: 14
objectives:
  - Explain the collect phase and the run phase
  - Implement describe, it, hooks and a matcher
  - Explain why a missing await produces a false pass
---

## Explain it like I'm 10

Tools like Vitest and Jest give you describe, it, expect and hooks. This lesson builds those yourself, so you see they are simple. A runner first collects all the tests, then runs them one by one and reports.

It is like a teacher planning a quiz. First they write all the questions on a list. Only after the list is complete do they ask each question and mark the answers.

Tiny example: a test starts some work that finishes later but does not wait for it. The runner thinks the test finished with no error, so it reports a pass, even though the check fails a moment later. That is a false pass. Waiting for the work, or returning it, fixes it.

Words to know:
- Test runner: a program that runs tests and reports results.
- describe: groups related tests.
- it: defines one test.
- expect: makes a check and throws if it fails.
- Hook: code that runs before or after tests.
- Collection phase: the runner gathering all tests before running.
- False pass: a test that passes even though the code is wrong.

## Two phases

Every runner (Vitest, Jest, Playwright Test, Mocha) works in two phases:

1. **Collect**: import the file. `describe` runs its body *immediately*; `it` only registers a callback.
2. **Run**: walk the registered tree, calling hooks and tests, catching each failure so one test cannot stop the others.

That is why code directly inside `describe` runs before any test and before any `beforeAll`. It is the source of a classic
bug: reading data set up in `beforeAll` while still in the `describe` body.

```ts run
type T = { name: string; fn: () => unknown | Promise<unknown> };
const tests: T[] = [];
const before: T["fn"][] = [];
let prefix = "";

function describe(name: string, body: () => void) {
  const old = prefix;
  prefix = `${old}${name} > `;
  console.log(`collect ${name}`);
  body(); // runs NOW, in the collect phase
  prefix = old;
}
const it = (name: string, fn: T["fn"]) => tests.push({ name: prefix + name, fn });
const beforeEach = (fn: T["fn"]) => before.push(fn);

function expect(actual: unknown) {
  return {
    toBe(want: unknown) {
      if (!Object.is(actual, want)) throw new Error(`expected ${want}, got ${actual}`);
    },
  };
}

describe("math", () => {
  let n = 0;
  beforeEach(() => { n = 1; });
  it("adds", () => expect(n + 1).toBe(2));
  it("fails", () => expect(n).toBe(5));
});

for (const t of tests) {
  try {
    for (const b of before) await b();
    await t.fn();
    console.log(`PASS ${t.name}`);
  } catch (e) {
    console.log(`FAIL ${t.name}: ${(e as Error).message}`);
  }
}
```

`toBe` uses `Object.is`, so `NaN` equals `NaN` and `0` differs from `-0`. `toEqual` compares recursively.

## The false pass

A test fails only by throwing or by returning a promise that rejects. If you forget `await` or `return`, the assertion
runs after the runner has moved on, and the test has already passed.

```ts run
async function run(name: string, fn: () => unknown) {
  try { await fn(); console.log(`PASS ${name}`); }
  catch { console.log(`FAIL ${name}`); }
}
const later = async () => { await null; throw new Error("assertion failed"); };

await run("awaited", async () => { await later(); });
await run("forgot await", async () => { later().catch(() => {}); });
```

Real runners report the stray rejection as an unhandled error if it arrives in time. Do not rely on that. Use the lint
rules `no-floating-promises` and `@vitest/valid-expect`.

## Exercise: fix the failing test

This test always fails because the runner compares objects by identity. Add a recursive `toEqual` and use it. Keep the
output format.

```ts exercise id=toequal
function expect(actual: unknown) {
  return {
    toBe(want: unknown) {
      if (!Object.is(actual, want)) throw new Error("not identical");
    },
    // TODO: add toEqual(want)
  };
}
try {
  expect({ a: 1, b: [2, { c: 3 }] }).toBe({ a: 1, b: [2, { c: 3 }] });
  console.log("PASS");
} catch (e) {
  console.log(`FAIL ${(e as Error).message}`);
}
```

```text expect id=toequal
PASS
FAIL not equal
```

```ts solution id=toequal
function same(a: any, b: any): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
}
function expect(actual: unknown) {
  return {
    toEqual(want: unknown) {
      if (!same(actual, want)) throw new Error("not equal");
    },
  };
}
for (const want of [{ a: 1, b: [2, { c: 3 }] }, { a: 1, b: [2, { c: 4 }] }]) {
  try {
    expect({ a: 1, b: [2, { c: 3 }] }).toEqual(want);
    console.log("PASS");
  } catch (e) {
    console.log(`FAIL ${(e as Error).message}`);
  }
}
```

## Interview check

**Q: In what order do `describe` bodies and `beforeAll` run?**
> All `describe` bodies run during collection, before any test or hook. Then `beforeAll` runs, then for each test the outer `beforeEach`, inner `beforeEach`, the test, inner `afterEach`, outer `afterEach`.

**Q: How can a test pass with a broken assertion?**
> A missing `await` or `return` on async work, an assertion inside a callback that never runs, or an empty loop. Guard with `expect.assertions(n)`, `expect.hasAssertions()`, and the no-floating-promises lint rule.

**Q: `toBe` versus `toEqual` versus `toStrictEqual`?**
> `toBe` is `Object.is`. `toEqual` is recursive and ignores `undefined` properties. `toStrictEqual` also checks `undefined` properties, sparse arrays and object types.

**Q: Why do runners isolate test files?**
> Modules and globals leak state. Separate workers or fresh module contexts stop one file's mutation from affecting another and allow parallelism. Tests inside a file still share module state.

**Q: Why not simply have a test call `process.exit` on failure?**
> The runner has to survive a failure to report every result, run cleanup and give a useful summary. Throwing is how a test signals failure to a surrounding try/catch.
