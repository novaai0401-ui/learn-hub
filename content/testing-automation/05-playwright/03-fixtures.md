---
title: Fixtures and the page object model
description: Dependency-injected setup, scopes, and a fixture resolver from scratch.
minutes: 13
objectives:
  - Define test-scoped and worker-scoped fixtures
  - Explain lazy setup and teardown order
  - Combine fixtures with page objects
---

## Explain it like I'm 10

Fixtures are reusable setup pieces, like a logged-in page or a test database, that Playwright hands to each test that asks for them. They know what they depend on and clean up after themselves. Page objects wrap a page's actions into simple named methods.

It is like a school lunch counter. You ask for a sandwich; the counter knows a sandwich needs bread first, makes both in order, and clears the plate after you finish.

Tiny example: a test asks for todoPage. That needs a page, which needs a browser. The resolver builds browser, then page, then todoPage, and tears them down in reverse. A fixture nobody asks for is never built. If a needs b and b needs a, that is a cycle, and it reports an error.

Words to know:
- Fixture: setup that is provided to tests on request.
- Dependency injection: giving a test what it needs instead of it building it.
- Scope: how long a fixture lives, per test or per worker.
- Teardown: cleanup after use.
- Page object: a class wrapping a page's actions and locators.
- Cycle: things that depend on each other in a loop.

## Why fixtures

`beforeEach` hooks run whether a test needs them or not, and they share state through outer variables. A **fixture** is declared
in the test's parameters and is set up on demand, then torn down after `use`.

```ts
import { test as base, expect } from "@playwright/test";
import { TodoPage } from "./todo-page";

type Fx = { todoPage: TodoPage; account: { email: string }; failOnPageError: void };
type WorkerFx = { apiToken: string };

export const test = base.extend<Fx, WorkerFx>({
  apiToken: [async ({}, use) => {
    await use(await createToken());            // once per worker
  }, { scope: "worker" }],

  account: async ({ apiToken }, use, testInfo) => {
    const email = `user-${testInfo.workerIndex}-${Date.now()}@test.example`;
    await createUser(apiToken, email);
    await use({ email });
    await deleteUser(apiToken, email);         // teardown, runs even on failure
  },

  todoPage: async ({ page }, use) => {
    const p = new TodoPage(page);
    await p.goto();
    await use(p);
  },

  // auto fixture: runs for every test without being named
  failOnPageError: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await use();
    expect(errors).toEqual([]);
  }, { auto: true }],
});
```

`page`, `context`, `browser`, `request`, `browserName` are the built-in fixtures. `mergeTests` combines fixture sets.

## Page objects

```ts
export class TodoPage {
  readonly input: Locator;
  readonly items: Locator;
  constructor(private page: Page) {
    this.input = page.getByLabel("New todo");
    this.items = page.getByRole("listitem");
  }
  goto() { return this.page.goto("/"); }
  async add(title: string) {
    await this.input.fill(title);
    await this.page.getByRole("button", { name: "Add" }).click();
  }
}
```

Assign locators in the constructor. A field initialiser that reads `this.page` is an error (TS2729) under modern targets, because class fields initialise before a parameter property is set.

Keep assertions in tests rather than in page objects, keep them free of branching logic, and model *user capabilities*, not every
element.

## From scratch: dependency order and teardown

```ts run
type Fixture = { deps: string[]; setup: (v: Record<string, unknown>) => unknown; teardown?: () => void };
const fixtures: Record<string, Fixture> = {
  browser: { deps: [], setup: () => "browser", teardown: () => console.log("close browser") },
  page: { deps: ["browser"], setup: () => "page", teardown: () => console.log("close page") },
  todoPage: { deps: ["page"], setup: () => "todoPage" },
  unused: { deps: [], setup: () => { console.log("never logged"); } },
};
function runTest(wanted: string[], body: (v: Record<string, unknown>) => void) {
  const done: Record<string, unknown> = {};
  const stack: string[] = [];
  const need = (n: string) => {
    if (n in done) return;
    fixtures[n].deps.forEach(need);
    console.log(`setup ${n}`);
    done[n] = fixtures[n].setup(done);
    stack.push(n);
  };
  wanted.forEach(need);
  try { body(done); }
  finally { while (stack.length) fixtures[stack.pop()!].teardown?.(); }
}
runTest(["todoPage"], (v) => console.log(`test uses ${v.todoPage}`));
```

Only what is requested is set up, dependencies come first, and teardown runs in reverse.

## Exercise: detect a fixture cycle

Print `cycle` if resolving `a` hits a cycle, else print `ok`, for each of the two graphs.

```ts exercise id=cycle
const g1: Record<string, string[]> = { a: ["b"], b: ["c"], c: ["a"] };
const g2: Record<string, string[]> = { a: ["b", "c"], b: ["c"], c: [] };
function check(g: Record<string, string[]>) {
  // TODO: depth-first search from "a"
  return "ok";
}
console.log(check(g1));
console.log(check(g2));
```

```text expect id=cycle
cycle
ok
```

```ts solution id=cycle
const g1: Record<string, string[]> = { a: ["b"], b: ["c"], c: ["a"] };
const g2: Record<string, string[]> = { a: ["b", "c"], b: ["c"], c: [] };
function check(g: Record<string, string[]>) {
  const path = new Set<string>();
  const visit = (n: string): boolean => {
    if (path.has(n)) return true;
    path.add(n);
    const bad = g[n].some(visit);
    path.delete(n);
    return bad;
  };
  return visit("a") ? "cycle" : "ok";
}
console.log(check(g1));
console.log(check(g2));
```

## Interview check

**Q: Fixtures or hooks?**
> Fixtures are composable, lazy, typed, and their teardown is tied to their setup. Hooks are fine for something truly applying to all tests in a file.

**Q: Test scope versus worker scope?**
> A test-scoped fixture is created for each test. A worker-scoped one lives as long as the worker process, which suits expensive things like a seeded account per worker.

**Q: Are page objects still useful?**
> Yes, for repeated flows, kept thin. Fixtures inject them. Avoid putting assertions or conditional logic in them, and avoid a deep inheritance tree.

**Q: How do you create unique test data in parallel?**
> Include `testInfo.workerIndex` or a UUID in the data, create it through an API in a fixture, and delete it in teardown.

**Q: What does `{ auto: true }` give you?**
> A fixture that runs for every test without being requested. It is good for global checks like failing on page errors, or attaching logs.
