---
title: Automation framework architecture
description: Layers, page objects versus screenplay, reporting and governance.
minutes: 13
objectives:
  - Lay out a framework in layers
  - Compare POM, app actions and screenplay
  - Define what makes it maintainable at scale
---

## Explain it like I'm 10

An automation framework is the structure your tests are built on: layers for tests, page interactions, helpers and reporting. Good structure keeps tests readable and easy to fix. Page objects and the screenplay pattern are two ways to organise interactions.

It is like a well-run kitchen. Recipes are the tests. Prep stations handle chopping and sauces. A clear system means a new cook can find things and fix a dish without rebuilding the kitchen.

Tiny example: a test says loginPage.signIn("ana"). The page object knows the field locators. If the button's label changes, you fix one line in the page object, not 40 tests. The screenplay pattern instead says "Ana attempts to sign in", built from small tasks an actor performs.

Words to know:
- Framework: the shared structure and code your tests use.
- Layer: a level with one job, like tests, pages or utilities.
- Page object: a class wrapping one page's locators and actions.
- Screenplay pattern: organising tests around actors, tasks and questions.
- Reporting: producing readable results.
- Governance: rules for how the framework is used and changed.

## Layers

```
tests/         intent only: journeys and assertions
flows/         reusable multi-step business actions
pages/         page objects and components
fixtures/      auth, data, environment, injected by the runner
clients/       API clients for setup and teardown
data/          factories, builders
config/        environments, projects, tags
reporting/     traces, JUnit, dashboards, flake tracker
```

Dependencies point downward. Tests do not touch selectors. Selectors live in one place.

## Patterns

| Pattern | Idea | Good for |
|---|---|---|
| Page object | One class per page, actions as methods | Most UI suites |
| Component object | One class per widget | Design systems |
| App actions | Set state through API or app internals | Speed |
| Screenplay | Actors perform tasks | Very large, multi-actor suites; more ceremony |
| BDD (Cucumber) | Gherkin for non-developers | Only when business people actually read it |

## Maintainability rules

One owner per area. Lint rules (no `waitForTimeout`, no `.only`, await required). A `data-testid` convention only where roles cannot work. Code review like production code. Tests live with the product code, so a change can update both. A deprecation path for helpers. Budget: PR time under 10 minutes, flake rate under an agreed percent.

A shared framework is a product: versioned, documented, with users, and a changelog.

**Reporting:** JUnit XML is the common format, so any dashboard can read it. Allure adds history and categories on top. The HTML report plus traces is enough for a small team.

**AI-assisted testing:** Playwright's agents and its MCP server let a model drive a browser through the accessibility tree. That is useful for drafting tests and triaging failures. Three cautions: a generated test records what the app *does*, not what it *should* do; a self-healing locator can hide a real regression; and a model in CI needs a test account and no production data. Review the output as code, and keep humans deciding what is correct.

**Metrics:** escaped defects, time to feedback, flake rate, mean time to diagnose, pipeline cost. Not test count, not coverage alone.

```ts run
// A dependency rule check, as a lint would do it.
const allowed: Record<string, string[]> = { tests: ["flows", "pages", "fixtures"], flows: ["pages", "clients"], pages: [], fixtures: ["clients", "data"] };
const imports = [["tests", "pages"], ["pages", "tests"], ["flows", "clients"]];
for (const [from, to] of imports) console.log(`${from}->${to} ${allowed[from].includes(to) ? "ok" : "VIOLATION"}`);
```

## Exercise: fix the failing test

The page object asserts internally, so it cannot be used for a one-item case. Remove the assertion from `add`, and leave the test to assert on `items()`.

```ts exercise id=pom
class TodoPage {
  private rows: string[] = [];
  add(t: string) { this.rows.push(t); if (this.rows.length !== 2) throw new Error("expected 2"); }
  items() { return [...this.rows]; }
}
const p = new TodoPage();
try {
  p.add("first"); // BUG: an assertion inside the page object
  console.log(p.items().length === 1 ? "PASS" : "FAIL");
} catch (e) { console.log(`FAIL ${(e as Error).message}`); }
```

```text expect id=pom
PASS
```

```ts solution id=pom
class TodoPage {
  private rows: string[] = [];
  add(t: string) { this.rows.push(t); }
  items() { return [...this.rows]; }
}
const p = new TodoPage();
try {
  p.add("first");
  console.log(p.items().length === 1 ? "PASS" : "FAIL");
} catch (e) { console.log(`FAIL ${(e as Error).message}`); }
```

## Interview check

**Q: Design a framework from zero for a 50-person front-end org.**
> Start from risks and user journeys. Use Playwright with fixtures, thin page objects, API setup and per-worker accounts, a shared package, CI sharding, traces, flake tracking and contribution rules. Pilot it on one team.

**Q: Should assertions live in page objects?**
> Generally no. Tests state expectations, and page objects describe capabilities. Otherwise the object can't be reused for the negative case.

**Q: Screenplay versus POM?**
> Screenplay composes better for many actors but costs ceremony. POM with fixtures fits most suites.

**Q: Is BDD worthwhile?**
> Only if non-developers really read and write it. Otherwise Gherkin is just an expensive extra layer.

**Q: Would you let AI write your tests?**
> As drafts, yes. It can only observe current behaviour, so a person states the expected result, and a healed locator gets reviewed like any other change.

**Q: How do you measure the framework's success?**
> Escaped defects, PR feedback time, flake rate and how long diagnosis takes.
