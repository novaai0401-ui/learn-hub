---
title: "Testing Node services: node:test, Jest/Vitest and supertest"
description: The test pyramid for APIs, the built-in test runner, Jest vs Vitest, HTTP tests with supertest and inject, mocking time and network, and testcontainers.
minutes: 15
objectives:
  - Write tests with node:test and assert, and know when Jest or Vitest is the better fit
  - Test HTTP handlers in-process with supertest or Fastify inject
  - Control time, randomness and network in tests (fake timers, MSW/undici MockAgent)
  - Use real dependencies via testcontainers for integration tests
---

## Explain it like I'm 10

Testing a Node service means checking small functions alone, checking the HTTP API answers correctly, and sometimes checking it against real databases. Node has a built-in test runner; Jest and Vitest are popular alternatives. supertest sends fake HTTP requests to your app. You can fake time and network calls, or start real databases in containers for integration tests.

Think of checking a new bicycle. Test each part on the bench (unit), ride it round the yard (API test), and take it on a real road (integration).

Example: request(app).get("/health").expect(200) checks the endpoint without you calling listen(); supertest quietly uses a throwaway port, and Fastify's app.inject() needs no port at all. The trick is a buildApp(deps) function, so a test can hand in a fake database. Fake timers or an injected clock let a test jump 60 seconds forward instantly.

**Words to know**
- **node:test**: Node's built-in test runner.
- **Jest / Vitest**: popular third-party test runners.
- **supertest / inject**: tools to send requests to an app in tests.
- **Mock**: a fake replacement for a dependency.
- **Fake timers**: controllable clocks in tests.
- **Testcontainers**: starts real services like databases in Docker for tests.

## What to test where

```text
            ▲ few     E2E / contract tests (Pact, Playwright against a deployed env)
           ███        Integration: app + real Postgres/Redis in containers, via HTTP
         ███████      Component: whole app in-process, deps faked (supertest / inject)
     █████████████    Unit: pure functions, validators, mappers, reducers
```

For APIs, the highest-value layer is usually **in-process HTTP tests**: they exercise routing, validation, middleware and serialisation without a network port, and run in milliseconds.

## node:test

Built in since Node 18, stable in 20: `node --test` discovers `**/*.test.{js,mjs,cjs}` (and more patterns), runs files in parallel subprocesses, supports `describe/it`, hooks, mocks (`mock.fn`, `mock.method`, `mock.timers`), snapshots (22.3+), coverage (`--experimental-test-coverage`), watch mode and reporters (spec, tap, junit, lcov).

```js
// orders.test.js
import { describe, it, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import { priceOrder } from "./pricing.js";

describe("priceOrder", () => {
  it("applies a 10% coupon", () => {
    assert.deepEqual(priceOrder([{ price: 1000, qty: 2 }], "TEN"), { subtotal: 2000, discount: 200, total: 1800 });
  });
  it("rejects negative quantities", () => {
    assert.throws(() => priceOrder([{ price: 1, qty: -1 }]), { code: "INVALID_QTY" });
  });
});
```

```bash
node --test --test-reporter=spec --experimental-test-coverage
```

### Coverage and runner controls

Coverage is built in (V8's own coverage, no Istanbul instrumentation) but still behind `--experimental-test-coverage` in Node 24. The flags a CI pipeline uses:

```bash
# thresholds (22.8+) fail the run; lcov feeds Sonar/Codecov; junit feeds the Tekton/Harness test tab
node --test \
  --experimental-test-coverage \
  --test-coverage-include="src/**" --test-coverage-exclude="**/*.test.*" \
  --test-coverage-lines=80 --test-coverage-branches=70 --test-coverage-functions=80 \
  --test-reporter=spec --test-reporter-destination=stdout \
  --test-reporter=lcov --test-reporter-destination=coverage/lcov.info \
  --test-reporter=junit --test-reporter-destination=reports/junit.xml
```

Real Node 24 run on a two-function file where the tests call only one function:

```text
ℹ file      | line % | branch % | funcs % | uncovered lines
ℹ lib.mjs   | 100.00 |    66.67 |   50.00 |
ℹ Error: 50.00% function coverage does not meet threshold of 80%.
exit code 1
```

Note line coverage was 100% because both functions sit on single lines: line coverage alone flatters you, so gate on branches and functions too. Other controls: `--test-name-pattern` / `--test-skip-pattern` to filter, `test.only` with `--test-only`, `--test-concurrency` (files run in parallel subprocesses by default; `--test-isolation=none` (added as `--experimental-test-isolation` in 22.8) runs them in one process for speed at the cost of shared state), `--test-force-exit` for suites that leak handles, `--watch` for TDD, and `/* node:coverage ignore next */` comments to exclude lines. Coverage of code run in child processes or workers is included because it comes from V8 (`NODE_V8_COVERAGE`).

```js exercise id=coverage-gate
// Implement gate(report, thresholds) the way node --test applies --test-coverage-*:
// totals are summed across files (covered/total), each percentage is compared with its
// threshold, and every failing metric produces the real message format. Return the list
// of messages and the exit code. Expected:
// 66.67% branch coverage does not meet threshold of 70%.
// 50.00% function coverage does not meet threshold of 80%.
// exit code 1
const report = [
  { file: "src/lib.mjs", lines: [12, 12], branches: [2, 3], functions: [1, 2] },
  { file: "src/util.mjs", lines: [8, 8], branches: [2, 3], functions: [1, 2] },
];
function gate(report, thresholds) {
  // TODO: order of checks: line, branch, function (as Node prints them)
  return { messages: [], code: 0 };
}
const r = gate(report, { lines: 80, functions: 80, branches: 70 });
console.log([...r.messages, `exit code ${r.code}`].join("\n"));
```

```text expect id=coverage-gate
66.67% branch coverage does not meet threshold of 70%.
50.00% function coverage does not meet threshold of 80%.
exit code 1
```

```js solution id=coverage-gate
const report = [
  { file: "src/lib.mjs", lines: [12, 12], branches: [2, 3], functions: [1, 2] },
  { file: "src/util.mjs", lines: [8, 8], branches: [2, 3], functions: [1, 2] },
];
function gate(report, thresholds) {
  const pct = (key) => {
    const covered = report.reduce((s, f) => s + f[key][0], 0), total = report.reduce((s, f) => s + f[key][1], 0);
    return total === 0 ? 100 : (covered / total) * 100;
  };
  const messages = [];
  for (const [key, label] of [["lines", "line"], ["branches", "branch"], ["functions", "function"]]) {
    const p = pct(key);
    if (thresholds[key] != null && p < thresholds[key]) messages.push(`${p.toFixed(2)}% ${label} coverage does not meet threshold of ${thresholds[key]}%.`);
  }
  return { messages, code: messages.length ? 1 : 0 };
}
const r = gate(report, { lines: 80, functions: 80, branches: 70 });
console.log([...r.messages, `exit code ${r.code}`].join("\n"));
```

## Jest vs Vitest vs node:test

| | node:test | Jest | Vitest |
|---|---|---|---|
| Install | none | jest + babel/ts-jest or swc | vitest (Vite) |
| ESM / TS | native ESM; TS via type stripping | ESM support still experimental; TS via transform | native ESM and TS through esbuild |
| Speed | fast, minimal | slower start (module registry per file) | fast, watch mode with HMR-like reruns |
| Ecosystem | growing | largest: mocks, snapshot, jsdom | Jest-compatible API, shares Vite config with front-end code |
| Pick when | libraries and services wanting zero deps | existing Jest estates, React Native | Vite/Next monorepos, new TS projects |

## HTTP tests with supertest

```js
import request from "supertest";
import { buildApp } from "../src/app.js";      // export the app WITHOUT calling listen()

it("POST /orders validates the body", async () => {
  const app = buildApp({ ordersRepo: fakeRepo() });   // inject fakes via a factory: no module mocking needed
  const res = await request(app).post("/orders").send({ items: [] }).expect(400);
  assert.equal(res.body.errors[0].path, "items");
});
```

Separating `buildApp(deps)` from `server.listen()` is the single most useful testability decision. Fastify's `app.inject()` and Nest's `Test.createTestingModule().overrideProvider()` serve the same purpose.

The model below is what supertest does in spirit: drive the app's handler with a request object and assert on the response, all in-process. It simplifies by calling a plain handler function rather than going through a real socket (supertest actually binds an ephemeral port).

```js run
function buildApp({ repo }) {
  return async function handler(req) {
    if (req.method === "GET" && req.path.startsWith("/orders/")) {
      const order = await repo.find(req.path.split("/")[2]);
      return order ? { status: 200, body: order } : { status: 404, body: { title: "Not found" } };
    }
    if (req.method === "POST" && req.path === "/orders") {
      if (!Array.isArray(req.body?.items) || req.body.items.length === 0) return { status: 400, body: { errors: [{ path: "items", message: "At least 1 item(s)" }] } };
      return { status: 201, body: await repo.create(req.body) };
    }
    return { status: 404, body: {} };
  };
}
// a tiny test harness: describe/it/assert
const results = [];
async function it(name, fn) { try { await fn(); results.push(`ok - ${name}`); } catch (e) { results.push(`not ok - ${name}: ${e.message}`); } }
const assertEqual = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };

const fakeRepo = () => { const db = new Map([["o1", { id: "o1", items: 2 }]]); let n = 1; return { find: async id => db.get(id), create: async o => { const r = { id: `o${++n}`, items: o.items.length }; db.set(r.id, r); return r; } }; };
const app = buildApp({ repo: fakeRepo() });
await it("GET existing order", async () => assertEqual(await app({ method: "GET", path: "/orders/o1" }), { status: 200, body: { id: "o1", items: 2 } }));
await it("GET missing order is 404", async () => assertEqual((await app({ method: "GET", path: "/orders/zz" })).status, 404));
await it("POST empty items is 400", async () => assertEqual((await app({ method: "POST", path: "/orders", body: { items: [] } })).body.errors[0].path, "items"));
await it("POST creates", async () => assertEqual(await app({ method: "POST", path: "/orders", body: { items: [{ sku: "A" }] } }), { status: 201, body: { id: "o2", items: 1 } }));
console.log(results.join("\n"));
```

## Controlling time and the network

* **Time**: `mock.timers.enable({ apis: ["setTimeout", "Date"] })` in node:test, `vi.useFakeTimers()`, `jest.useFakeTimers()`. Or inject a `clock` dependency (simplest and framework-free).
* **Network**: never hit real third parties in unit/component tests. Use undici's `MockAgent` (intercepts `fetch`), MSW (works in Node and browser), or `nock` (before v14 it only patched the `http` module and missed `fetch`; v14 rebuilt it on MSW interceptors and covers both).
* **Randomness/IDs**: inject the ID generator or seed it.

```js exercise id=fake-clock
// Write a cache with TTL that takes an injected clock, then test it with a fake clock.
// createCache({ ttlMs, now }) has get(k) and set(k, v). Expected output:
// t=0 get a -> 1
// t=999 get a -> 1
// t=1000 get a -> undefined
function createCache({ ttlMs, now }) {
  const m = new Map();
  return {
    set(k, v) { m.set(k, { v, at: now() }); },
    get(k) {
      // TODO: return undefined (and delete) when the entry is ttlMs or older
      return m.get(k)?.v;
    },
  };
}
let t = 0;
const cache = createCache({ ttlMs: 1000, now: () => t });
cache.set("a", 1);
for (const at of [0, 999, 1000]) { t = at; console.log(`t=${at} get a -> ${cache.get("a")}`); }
```

```text expect id=fake-clock
t=0 get a -> 1
t=999 get a -> 1
t=1000 get a -> undefined
```

```js solution id=fake-clock
function createCache({ ttlMs, now }) {
  const m = new Map();
  return {
    set(k, v) { m.set(k, { v, at: now() }); },
    get(k) {
      const e = m.get(k);
      if (!e) return undefined;
      if (now() - e.at >= ttlMs) { m.delete(k); return undefined; }
      return e.v;
    },
  };
}
let t = 0;
const cache = createCache({ ttlMs: 1000, now: () => t });
cache.set("a", 1);
for (const at of [0, 999, 1000]) { t = at; console.log(`t=${at} get a -> ${cache.get("a")}`); }
```

## Integration tests with real dependencies

Mocks of Postgres do not tell you a migration breaks, a unique index rejects a row or a query plan is wrong. **Testcontainers** starts real throwaway containers from the test:

```js
import { PostgreSqlContainer } from "@testcontainers/postgresql";
let pg;
before(async () => { pg = await new PostgreSqlContainer("postgres:16-alpine").start(); await migrate(pg.getConnectionUri()); });
after(() => pg.stop());
```

In CI (Tekton/Harness) this needs a Docker-compatible runtime in the build pod, or use service containers / a sidecar database instead.

## Interview check

**Q: How do you structure an Express/Fastify app to be testable?**
> A `buildApp(deps)` factory that wires dependencies and returns the app without listening; tests pass fakes and drive it with supertest or `inject`; `server.js` alone calls `listen`.

**Q: node:test vs Jest vs Vitest?**
> node:test: built-in, zero dependencies, native ESM, good for services and libraries. Jest: biggest ecosystem but heavier and its ESM support is still experimental. Vitest: Jest-compatible API, fast, native ESM/TS, great in Vite/Next monorepos.

**Q: How do you test code that uses timers or `Date.now()`?**
> Inject a clock, or use fake timers (`mock.timers`, `vi.useFakeTimers`) to advance time deterministically. Never sleep in tests.

**Q: How do you mock `fetch` in Node?**
> undici `MockAgent` with `setGlobalDispatcher`, or MSW's Node integration. Older `nock` (before v14) only patched the `http` module and missed undici-based `fetch`.

**Q: When are mocks the wrong tool?**
> For database behaviour (constraints, transactions, SQL dialect, migrations) and message brokers: use testcontainers or real ephemeral instances, and contract tests (Pact) for service boundaries.
