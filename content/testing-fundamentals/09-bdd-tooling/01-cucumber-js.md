---
title: Cucumber in JavaScript and TypeScript
description: "@cucumber/cucumber setup, World, hooks, parameter types and Playwright integration."
minutes: 11
objectives:
  - Configure cucumber-js with TypeScript
  - Write a custom World and parameter types
  - Choose alternatives
---

## Explain it like I'm 10

Cucumber is the best-known tool for running Gherkin scenarios. This lesson sets it up for JavaScript and TypeScript, covers its World object, hooks and custom parameter types, and shows how it can drive a browser with Playwright.

It is like putting on a play. Gherkin is the script. Cucumber is the stage manager reading each line and cueing the actor. Playwright is the actor who actually presses the buttons in a browser.

Tiny example: a step "Given a balance of $20" needs to turn "$20" into a money value. A custom parameter type called money does that once, so every step can use it. Steps stay thin: they call helper code instead of holding all the logic themselves.

Words to know:
- Cucumber: a tool that runs Gherkin scenarios.
- TypeScript: JavaScript with type checking.
- World: the per-scenario shared object.
- Hook: code run before or after scenarios, like opening a browser.
- Parameter type: a custom rule turning step text into a value.
- Playwright: a library for controlling browsers.
- Thin steps: step definitions that call helpers instead of holding logic.

## Setup

```bash
npm i -D @cucumber/cucumber tsx
npx cucumber-js --tags "@smoke and not @slow"
```

```javascript
// cucumber.mjs
export default {
  paths: ["features/**/*.feature"],
  import: ["features/support/**/*.ts", "features/steps/**/*.ts"],
  format: ["progress", "html:reports/cucumber.html"],
};
```

Running TypeScript needs a loader, for example `NODE_OPTIONS="--import tsx"`. See the current cucumber-js docs for your module type, since this has changed between versions.

```typescript
import { Given, When, Then, Before, After, setWorldConstructor, defineParameterType, World } from "@cucumber/cucumber";
import assert from "node:assert/strict";

class AtmWorld extends World { balance = 0 }
setWorldConstructor(AtmWorld);

defineParameterType({ name: "money", regexp: /\$(\d+)/, transformer: (s) => Number(s) });

Given("a balance of {money}", function (this: AtmWorld, n: number) { this.balance = n; });
When("I withdraw {money}", function (this: AtmWorld, n: number) { this.balance -= n; });
Then("the balance is {money}", function (this: AtmWorld, n: number) { assert.equal(this.balance, n); });

Before({ tags: "@db" }, async function () { /* reset state */ });
After(async function ({ result }) { /* screenshot when failed */ });
```

## Keep steps thin

Steps should delegate to a domain-language driver. Then one scenario can run through the UI or directly against the API (the Screenplay pattern is one structured option). Page Objects hold UI details; steps hold none.

Alternatives: **playwright-bdd** turns Gherkin into Playwright tests; **@amiceli/vitest-cucumber** works with Vitest. If no business reader exists, skip Gherkin.

```typescript run
// Parameter types: named regex plus transformer.
const types: Record<string, { re: string; to: (s: string) => unknown }> = {
  money: { re: "\\$(\\d+)", to: Number },
};
function compile(e: string) {
  const conv: ((s: string) => unknown)[] = [];
  const re = e.replace(/\{(\w+)\}/g, (_, n) => { conv.push(types[n].to); return types[n].re; });
  return (t: string) => { const m = t.match("^" + re + "$"); return m && m.slice(1).map((a, i) => conv[i](a)); };
}
console.log(compile("I withdraw {money}")("I withdraw $30"));
console.log(compile("I withdraw {money}")("I withdraw 30"));
```

## Exercise: add a parameter type

Add a `{color}` type accepting only red or blue.

```typescript exercise id=ptype
const types: Record<string, string> = { int: "(\\d+)" }; // TODO add color
const toRe = (e: string) => new RegExp("^" + e.replace(/\{(\w+)\}/g, (_, n) => types[n] ?? "(.*)") + "$");
console.log(toRe("paint {color}").test("paint red"), toRe("paint {color}").test("paint green"));
```

```text expect id=ptype
true false
```

```typescript solution id=ptype
const types: Record<string, string> = { int: "(\\d+)", color: "(red|blue)" };
const toRe = (e: string) => new RegExp("^" + e.replace(/\{(\w+)\}/g, (_, n) => types[n] ?? "(.*)") + "$");
console.log(toRe("paint {color}").test("paint red"), toRe("paint {color}").test("paint green"));
```

## Interview check

**Q: How do you share state in cucumber-js?**
> A custom World class, one instance per scenario, reached through `this`.

**Q: What belongs in a step definition?**
> A thin call into a driver or domain API, plus assertion.

**Q: How do you take a screenshot on failure?**
> In an `After` hook, checking the result status.

**Q: How do you run a subset?**
> Tag expressions with `--tags`.

**Q: How do you avoid every scenario running through the browser?**
> Layer steps over a driver with API and UI implementations, and run most at API level.
