---
title: BDD anti-patterns
description: Testing tool syndrome, slow suites, step coupling and how to recover.
minutes: 10
objectives:
  - Name the common BDD failures
  - Plan a recovery
---

## Explain it like I'm 10

An anti-pattern is a common way of doing something that seems sensible but causes problems. BDD has several, like using Cucumber only as a test tool without the conversations, slow suites full of click-by-click steps, and steps that depend on each other. This lesson lists them and how to recover.

It is like buying a fancy recipe book but never talking to the people who will eat the meal. You cook a lot, but nobody gets what they wanted.

Tiny example: a project has 300 step definitions, but 60 are never used by any scenario. Deleting them makes the suite easier to read. A suite that takes 2 hours because every scenario clicks through the browser is sped up by testing most rules lower down.

Words to know:
- Anti-pattern: a common approach that causes more harm than good.
- Testing tool syndrome: using a BDD tool without BDD conversations.
- Slow suite: tests that take too long to run often.
- Step coupling: scenarios whose steps only work if an earlier scenario ran first.
- Unused step: a step definition no scenario uses.
- Recovery plan: steps to fix a struggling suite.

## Catalogue

| Anti-pattern | Symptom | Fix |
|---|---|---|
| Tool-first BDD | QA writes Gherkin alone | Start with discovery |
| After-the-fact scenarios | Written after code | Move to before development |
| Imperative scripts | `click`, `#id` in steps | Declarative rewrite |
| Scenario for everything | Thousands of slow UI scenarios | Key examples only, push variations down to units |
| Regex jungle | Hundreds of near-duplicate steps | Shared domain language, thin steps, driver layer |
| Conjunction steps | `Given I log in and add an item` | Split, or raise abstraction |
| Coupled steps | Steps depend on the previous scenario | Independent setup |
| Long Background | Hidden context | Keep short; move detail |
| Then before When | Assertions in Given | Respect each keyword's job |
| Everything through the UI | Slow, flaky | Most scenarios at API level |
| Incidental data | Irrelevant values | Only essential data |
| Ignored reports | Nobody reads them | Assign an owner; or drop Gherkin |

## Recovery plan

1. Tag scenarios by value; find business-critical ones.
2. Delete duplicates and move variations to unit tests.
3. Create a driver layer and consolidate step definitions.
4. Add example mapping for *new* stories, leaving old ones until touched.
5. Be honest: if nobody but engineers reads them, migrate to code tests.

```typescript run
const steps = ["I click login", "I press login", "I hit login", "I tap login", "the total is 5"];
const norm = (s: string) => s.replace(/\b(click|press|hit|tap)\b/, "activate");
const groups: Record<string, number> = {};
for (const s of steps) groups[norm(s)] = (groups[norm(s)] ?? 0) + 1;
for (const [k, v] of Object.entries(groups)) if (v > 1) console.log(`${v} near-duplicates: ${k}`);
```

## Exercise: unused steps

Print step definitions no scenario uses.

```typescript exercise id=unused
const defs = ["a balance of (\\d+)", "I withdraw (\\d+)", "I legacy thing"];
const used = ["a balance of 5", "I withdraw 3"];
console.log("TODO");
```

```text expect id=unused
I legacy thing
```

```typescript solution id=unused
const defs = ["a balance of (\\d+)", "I withdraw (\\d+)", "I legacy thing"];
const used = ["a balance of 5", "I withdraw 3"];
console.log(defs.filter((d) => !used.some((u) => new RegExp(`^${d}$`).test(u))).join("\n"));
```

## Interview check

**Q: Biggest BDD anti-pattern?**
> Treating it as a test tool without conversations.

**Q: Your Cucumber suite takes three hours. What now?**
> Audit by value, push variations down, run through the API, parallelise, and keep a small UI smoke set.

**Q: How do you avoid step explosion?**
> Shared domain language, parameters, and thin steps over a driver.

**Q: Conjunction steps?**
> Steps that do several things. They reduce reuse and hide intent.

**Q: When should a team abandon Gherkin?**
> When nobody outside engineering reads it. Keep the examples, drop the layer.
