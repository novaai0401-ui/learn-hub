---
title: Gherkin syntax
description: Feature, Rule, Background, Examples, doc strings, tables and tags.
minutes: 11
objectives:
  - Read and write all the keywords
  - Know keyword matching rules
  - Use Rule and Scenario Outline
---

## Explain it like I'm 10

Gherkin is a plain-language format for writing behaviour examples that a computer can also run. It uses keywords like Feature, Scenario, Given, When and Then, plus extras for shared setup, tables of examples, and tags.

It is like a recipe card format that every cook in the kitchen agrees on. Title at the top, ingredients, then steps in order. Because the format is fixed, a machine can read it too.

Tiny example: "Feature: Login. Scenario: wrong password. Given a user Sam. When Sam logs in with the wrong password. Then an error is shown." A Scenario Outline with an Examples table can run the same steps for 3 different passwords. A tag like "at smoke" lets you run only quick checks.

Words to know:
- Gherkin: the language used to write BDD scenarios.
- Feature: the top-level description of a capability.
- Scenario: one example.
- Given, When, Then: setup, action and expected outcome.
- Background: steps that run before every scenario in a feature.
- Rule: a group of scenarios for one business rule.
- Examples table: rows of values for a scenario outline.
- Tag: a label used to filter scenarios.

## A full example

```gherkin
@payments
Feature: Withdraw cash
  So that I can get money, as an account holder, I withdraw from an ATM.

  Background:
    Given an account with balance 100

  Rule: Cannot exceed balance

    Example: Sufficient funds
      When I withdraw 30
      Then the balance is 70

    @edge
    Scenario Outline: Boundary amounts
      When I withdraw <amount>
      Then the result is "<result>"

      Examples:
        | amount | result   |
        | 100    | ok       |
        | 101    | rejected |

  Rule: Statements

    Example: Multi-line and tables
      Given these transactions
        | date  | amount |
        | 01-02 | 30     |
      When I request a statement
      Then I get
        """
        1 transaction
        """
```

## Keywords

- **Primary**: `Feature`, `Rule` (Gherkin 6 and later), `Example` or `Scenario`, `Given`, `When`, `Then`, `And`, `But`, `*`, `Background`, `Scenario Outline` or `Scenario Template`, `Examples` or `Scenarios`.
- **Secondary**: `"""` doc strings, `|` data tables, `@` tags, `#` comments (start of line only).

## Rules that interviewers probe

- **Cucumber ignores the step keyword when matching.** A `Given` and a `Then` with the same text are duplicates. `Given`, `When`, `Then` are for humans.
- One `Background` per Feature or Rule. It runs before each scenario, after `Before` hooks. Keep it short, around four lines.
- Tags inherit from Feature and Rule down to scenarios and Examples. They cannot go on `Background` or steps.
- A Scenario Outline runs once per row. A table can have several `Examples` blocks, tagged differently.
- Gherkin exists in over 70 spoken languages (`# language: fr`).

```typescript run
// Scenario Outline expansion: pure text substitution before matching.
const steps = ["When I withdraw <amount>", 'Then the result is "<result>"'];
const rows = [{ amount: "100", result: "ok" }, { amount: "101", result: "rejected" }];
for (const row of rows) {
  console.log("--");
  for (const s of steps) console.log(s.replace(/<(\w+)>/g, (_, k) => (row as any)[k]));
}
```

## Exercise: tag filter

Evaluate a simple tag expression `@a and not @b`.

```typescript exercise id=tags
const scenarios = [{ n: "s1", t: ["@smoke"] }, { n: "s2", t: ["@smoke", "@slow"] }, { n: "s3", t: [] as string[] }];
const selected: string[] = []; // TODO: @smoke and not @slow
console.log(selected.join(","));
```

```text expect id=tags
s1
```

```typescript solution id=tags
const scenarios = [{ n: "s1", t: ["@smoke"] }, { n: "s2", t: ["@smoke", "@slow"] }, { n: "s3", t: [] as string[] }];
const selected = scenarios.filter((s) => s.t.includes("@smoke") && !s.t.includes("@slow")).map((s) => s.n);
console.log(selected.join(","));
```

## Interview check

**Q: Does Cucumber distinguish Given from Then?**
> No. Keywords are not considered in matching, so same-text steps are duplicates.

**Q: Background versus Before hook?**
> Background is visible and for business context. Hooks are hidden technical setup.

**Q: What does `Rule` add?**
> It groups examples under one business rule, mirroring example mapping.

**Q: Scenario Outline pitfall?**
> Big tables of variations that belong in faster unit tests.

**Q: How do tags combine on the command line?**
> With tag expressions: `--tags "@smoke and not @slow"`.
