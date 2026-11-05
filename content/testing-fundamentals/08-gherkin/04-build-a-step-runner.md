---
title: Build a step runner
description: Step definitions, cucumber expressions, World, ambiguous and undefined steps, and hooks.
minutes: 14
objectives:
  - Match steps with expressions
  - Share scenario state with a World
  - Report undefined, ambiguous, skipped and failed
---

## Explain it like I'm 10

Gherkin steps are just sentences. A step runner connects each sentence to a piece of code, called a step definition, by matching patterns. It also shares data between steps, reports steps that match nothing or more than one thing, and runs hooks before and after.

It is like a phrasebook. Each phrase, like "order a coffee", links to an action. If you say a phrase not in the book, it is undefined. If two pages match the phrase, it is ambiguous and nobody knows which to use.

Tiny example: the pattern "I have {int} apples" matches "I have 5 apples" and passes the number 5 to the code. A shared object called World stores "apples = 5" so the next step can use it. If no pattern matches a step, the runner prints a suggested snippet to paste in.

Words to know:
- Step definition: code linked to a step sentence.
- Cucumber expression: a simple pattern like "{int}" to match step text.
- World: a shared object for data between steps in one scenario.
- Undefined step: a step with no matching definition.
- Ambiguous step: a step matching more than one definition.
- Hook: code run before or after scenarios.
- Snippet: suggested starting code for an undefined step.

## How matching works

Registering `Given("I have {int} cukes", fn)` compiles the expression to a regex. For each pickle step, Cucumber searches **all** step definitions, ignoring the keyword.

- None match: **undefined** (with a snippet suggestion).
- Two or more: **ambiguous** error. Never first-match.
- A step throws: **failed**, and the rest are **skipped**.

A new **World** object per scenario holds state, so scenarios stay isolated.

```typescript run
type Fn = (this: any, ...args: any[]) => void;
const defs: { re: RegExp; fn: Fn; src: string }[] = [];
const toRegex = (e: string) => new RegExp("^" + e
  .replace(/\{int\}/g, "(-?\\d+)")
  .replace(/\{string\}/g, '"([^"]*)"')
  .replace(/\{word\}/g, "(\\S+)") + "$");
const def = (e: string, fn: Fn) => defs.push({ re: toRegex(e), fn, src: e });
const Given = def, When = def, Then = def;

function runScenario(name: string, steps: string[]) {
  const world: Record<string, any> = {};
  let status = "passed";
  for (const text of steps) {
    if (status !== "passed") { console.log(`  skipped   ${text}`); continue; }
    const hits = defs.flatMap((d) => { const m = text.match(d.re); return m ? [{ d, m }] : []; });
    if (hits.length === 0) { status = "undefined"; console.log(`  undefined ${text}`); continue; }
    if (hits.length > 1) { status = "ambiguous"; console.log(`  ambiguous ${text}: ${hits.map((h) => h.d.src).join(" / ")}`); continue; }
    const args = hits[0].m.slice(1).map((a) => (/^-?\d+$/.test(a) ? Number(a) : a));
    try { hits[0].d.fn.apply(world, args); console.log(`  passed    ${text}`); }
    catch (e) { status = "failed"; console.log(`  failed    ${text}: ${(e as Error).message}`); }
  }
  console.log(`${name}: ${status}`);
}
Given("balance {int}", function (n) { this.balance = n; });
When("I withdraw {int}", function (n) { if (n > this.balance) throw new Error("insufficient"); this.balance -= n; });
Then("balance is {int}", function (n) { if (this.balance !== n) throw new Error(`was ${this.balance}`); });
When("I do {word}", function () {});
When("I do magic", function () {});

runScenario("ok", ["balance 100", "I withdraw 30", "balance is 70"]);
runScenario("failing", ["balance 10", "I withdraw 30", "balance is 10"]);
runScenario("undefined", ["balance 1", "I teleport"]);
runScenario("ambiguous", ["I do magic"]);
```

Use `function`, not an arrow function, in real cucumber-js steps, because `this` is the World.

## Exercise: snippets

Print a suggested step definition for undefined text, turning numbers into `{int}` and quoted strings into `{string}`.

```typescript exercise id=snip
function snippet(text: string): string {
  return text; // TODO
}
console.log(snippet('I pay 30 to "Ann"'));
```

```text expect id=snip
When('I pay {int} to {string}', function (int, string) { /* pending */ })
```

```typescript solution id=snip
function snippet(text: string): string {
  const params: string[] = [];
  const expr = text.replace(/"[^"]*"|\b\d+\b/g, (m) => {
    const p = m.startsWith('"') ? "string" : "int";
    params.push(p);
    return `{${p}}`;
  });
  return `When('${expr}', function (${params.join(", ")}) { /* pending */ })`;
}
console.log(snippet('I pay 30 to "Ann"'));
```

## Exercise: hooks

Add `before` and `after` around steps, with `after` running even after failure.

```typescript exercise id=hooks
function run(steps: (() => void)[]) {
  for (const s of steps) s(); // TODO print "before", steps, "after"; report "failed" on throw
}
run([() => console.log("step1"), () => { throw new Error("x"); }, () => console.log("step3")]);
```

```text expect id=hooks
before
step1
failed
after
```

```typescript solution id=hooks
function run(steps: (() => void)[]) {
  console.log("before");
  try { for (const s of steps) s(); }
  catch { console.log("failed"); }
  finally { console.log("after"); }
}
run([() => console.log("step1"), () => { throw new Error("x"); }, () => console.log("step3")]);
```

## Interview check

**Q: What happens with two matching step definitions?**
> Cucumber raises an ambiguous step error rather than guessing.

**Q: How is state shared between steps?**
> Through a World created per scenario, or dependency injection in Java (PicoContainer, Spring).

**Q: Cucumber expressions versus regex?**
> Expressions are readable and typed through parameter types; regex offers more power.

**Q: Why are steps after a failure skipped?**
> Their preconditions no longer hold, so results would mean nothing.

**Q: Why avoid arrow functions in cucumber-js?**
> Arrow functions do not bind `this`, so they cannot reach the World.
