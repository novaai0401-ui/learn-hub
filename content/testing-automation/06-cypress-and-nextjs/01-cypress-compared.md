---
title: Cypress from scratch, compared with Playwright
description: Setup, the command queue, intercepts, Cypress 16 changes, and how to choose.
minutes: 13
objectives:
  - Install Cypress and write a first test
  - Explain the command queue and retry-ability
  - Compare the architecture with Playwright
---

## Explain it like I'm 10

Cypress is another popular tool for testing web apps in a browser. Its commands go into a queue and run one after another later, which surprises newcomers. This lesson sets it up, explains the queue and request intercepts, and compares it with Playwright.

It is like writing a shopping list instead of shopping right away. Writing "buy milk" does not get you milk yet. If you try to pour milk while still writing the list, there is none.

Tiny example: you write a command to get a heading, then try to save its text into a normal variable on the next line. The variable is empty, because the command has not run yet. You must use .then or an alias to wait for it.

Words to know:
- Cypress: a browser testing tool.
- Command queue: Cypress's list of commands that run later in order.
- Chain: commands linked one after another.
- Alias: a saved name for a value to use later.
- cy.intercept: Cypress's tool for catching network requests.
- Playwright: another browser testing tool.

## Setup

```bash
npm install -D cypress        # 16.x needs Node 22, 24 or 26+
npx cypress open              # creates cypress.config.ts and scaffolds
npx cypress run               # headless, for CI
```

```ts
// cypress.config.ts
import { defineConfig } from "cypress";

export default defineConfig({
  e2e: { baseUrl: "http://localhost:5199", retries: { runMode: 2, openMode: 0 } },
});
```

```ts
// cypress/e2e/todos.cy.ts
describe("todos", () => {
  it("adds", () => {
    cy.intercept("GET", "/api/todos", { fixture: "todos.json" }).as("list");
    cy.visit("/");
    cy.wait("@list");
    cy.get("#new-todo").type("Ship it{enter}");
    cy.contains("li", "Ship it").should("be.visible");
  });
});
```

Official CI action: `cypress-io/github-action`. `cypress run --record --parallel` uses Cypress Cloud to balance specs; open-source sharding is on you.

## The command queue

`cy.*` commands do not run when called. They **enqueue**, and Cypress runs them later. So `const x = cy.get("a")` is not an element, and `await` is not
how you sequence. Queries retry until the assertions after them pass. Actions are not retried.

```ts run
class Cy {
  q: (() => void)[] = [];
  get(s: string) { this.q.push(() => console.log(`get ${s}`)); return this; }
  click() { this.q.push(() => console.log("click")); return this; }
  run() { this.q.forEach((f) => f()); }
}
const cy = new Cy();
cy.get("button").click();
console.log("test body finished");
cy.run();
```

## Comparison

| | Playwright | Cypress |
|---|---|---|
| Runs | Outside the browser, over a protocol | Inside the browser, next to your app |
| Languages | JS/TS, Python, Java, .NET | JS/TS |
| Browsers | Chromium, Firefox, WebKit | Chromium family, Firefox, experimental WebKit |
| Tabs and origins | Multi-tab, multi-origin natural | One tab; `cy.origin` for cross-origin |
| Parallelism | Free, in the runner | Spec-level; balanced with Cloud |
| Async model | `async`/`await` | Command chain |
| Debugging | Trace viewer, UI mode | Interactive runner with time travel |
| Component tests | Experimental | Mature |

Cypress 16 notes: Chromium browsers now intercept on the native network; `Cypress.env()` is replaced by `Cypress.expose()` and `cy.env()`; `cy.exec()` is
removed in favour of `cy.task()`; the Electron browser is deprecated; component testing needs Vite 8 or later.

**How I'd choose:** new project, Playwright, because of free parallelism, WebKit, multi-tab and traces. An existing healthy Cypress suite stays, because a rewrite has a real cost and no user value.

## Exercise: fix the failing test

The test treats a command as a synchronous value. Sequence it through `then`, Cypress-style, so the value is read inside the callback.

```ts exercise id=cyvalue
const queue: (() => void)[] = [];
const cy = {
  get(text: string) {
    const chain = { value: undefined as string | undefined,
      then(fn: (v: string) => void) { queue.push(() => fn(chain.value!)); return chain; } };
    queue.push(() => { chain.value = text; });
    return chain;
  },
};
const el = cy.get("Saved");
console.log(el.value === "Saved" ? "PASS" : "FAIL"); // BUG
queue.forEach((f) => f());
```

```text expect id=cyvalue
PASS
```

```ts solution id=cyvalue
const queue: (() => void)[] = [];
const cy = {
  get(text: string) {
    const chain = { value: undefined as string | undefined,
      then(fn: (v: string) => void) { queue.push(() => fn(chain.value!)); return chain; } };
    queue.push(() => { chain.value = text; });
    return chain;
  },
};
cy.get("Saved").then((v) => console.log(v === "Saved" ? "PASS" : "FAIL"));
queue.forEach((f) => f());
```

## Interview check

**Q: Playwright versus Cypress?**
> Playwright runs outside the page, supports several languages, WebKit, multi-tab, and has free parallelism. Cypress runs in the browser, with an excellent interactive runner and mature component testing. I would pick Playwright for new work, and not rewrite a healthy Cypress suite.

**Q: Why can't you `await cy.get()`?**
> Commands enqueue and return chainables, not promises. Values are accessed with `.then` or aliases.

**Q: What retries in Cypress?**
> Queries and their chained assertions. Actions such as `.click()` do not, so split long chains after actions.

**Q: How do you log in fast in Cypress?**
> `cy.session()` caches and restores cookies and storage, with `cy.request` doing the login by API.

**Q: `cy.intercept` versus `cy.wait(5000)`?**
> Alias the route and `cy.wait("@alias")`. It waits for the actual request, instead of for a guess.
