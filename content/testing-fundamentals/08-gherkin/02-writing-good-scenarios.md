---
title: Writing good scenarios
description: Declarative style, one behaviour, the BRIEF principles and rewriting a bad scenario.
minutes: 11
objectives:
  - Rewrite imperative scenarios declaratively
  - Use tenses and step purposes correctly
  - Apply BRIEF
---

## Explain it like I'm 10

A good scenario describes what the user wants, not every click. It covers one behaviour, uses each keyword for its own job, and stays short. The BRIEF principles sum this up.

It is like giving directions. Bad: "turn left, walk 40 steps, push the green door, climb 12 stairs". Good: "go to the library on the first floor". The first breaks whenever a door moves; the second still makes sense.

Tiny example: bad, "Given I type sam into the box with id u1 and click button b7". Good, "Given Sam is logged in". Bad scenarios check five things; good ones check one, like "Then Sam sees the cart total of 20".

Words to know:
- Imperative style: describing each step and click.
- Declarative style: describing the intent and outcome.
- One behaviour: each scenario checks a single rule.
- BRIEF: business language, real data, intention revealing, essential, focused, and brief.
- Rewrite: improving a scenario without changing its meaning.
- Incidental detail: information that does not matter to the rule.

## Imperative versus declarative

```gherkin
# Imperative: a test script. Breaks whenever the UI moves.
Scenario: Login
  Given I open "/login"
  When I type "ann" into "#user"
  And I type "pw" into "#pass"
  And I click "#submit"
  Then I see "Welcome"
```

```gherkin
# Declarative: what, not how. Survives redesign.
Scenario: Returning member signs in
  Given Ann is a registered member
  When she signs in with valid credentials
  Then she sees her dashboard
```

The *how* moves into step definitions.

## Each keyword has one job

- **Given**: context, past tense or state. No user interaction if avoidable; set up directly.
- **When**: one single event.
- **Then**: an observable outcome. Verify what a user or external system sees, not a database row.

Keep to one `When`. Several means two behaviours, or a process that should be one domain action.

## BRIEF

Seb Rose and Gáspár Nagy's checklist: **B**usiness language, **R**eal data, **I**ntention revealing, **E**ssential (remove anything not illustrating the rule), **F**ocused (one rule), and brief (about five lines).

Use memorable personas and real values, but only the data that matters. "Given a user with 3 items, a cart id of 8841, a country of FR" leaves the reader guessing which fact matters.

```typescript run
const uiWords = /\b(click|type|button|page|field|url|#\w+|\/\w+)\b/i;
function lint(steps: string[]): string[] {
  const out: string[] = [];
  if (steps.filter((s) => s.startsWith("When")).length > 1) out.push("multiple When");
  if (steps.some((s) => uiWords.test(s))) out.push("imperative UI words");
  if (steps.length > 7) out.push("too long");
  return out;
}
console.log(lint(["Given I open /login", "When I click submit", "When I type name", "Then welcome"]));
console.log(lint(["Given Ann is a member", "When she signs in", "Then she sees her dashboard"]));
```

Real linters exist too, such as gherkin-lint.

## Exercise: rewrite a scenario

Replace the steps with a three-line declarative version whose keywords come out as shown.

```typescript exercise id=rewrite
const steps = ["Given I go to /cart", "When I click #apply", "And I type SAVE10 in #code", "Then the div.total shows 90"];
console.log(steps.map((s) => s.split(" ")[0]).join(" "));
console.log(/#|\/cart|div\./.test(steps.join(" ")));
```

```text expect id=rewrite
Given When Then
false
```

```typescript solution id=rewrite
const steps = ["Given a cart worth 100", "When Ann applies the SAVE10 coupon", "Then she pays 90"];
console.log(steps.map((s) => s.split(" ")[0]).join(" "));
console.log(/#|\/cart|div\./.test(steps.join(" ")));
```

## Interview check

**Q: Declarative versus imperative Gherkin?**
> Declarative states intent; imperative lists UI steps. Declarative survives UI changes and reads as a specification.

**Q: Why only one When?**
> One scenario should illustrate one behaviour. Several Whens blur cause and effect.

**Q: Should Then check the database?**
> Generally not. Verify observable outcomes, per Cucumber's own guidance.

**Q: How much data belongs in a scenario?**
> Only what illustrates the rule.

**Q: What is BRIEF?**
> Business language, Real data, Intention revealing, Essential, Focused, and short.
