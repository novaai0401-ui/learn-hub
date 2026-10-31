---
title: Acceptance criteria
description: Gherkin, rule-based criteria, and how they differ from the Definition of Done.
minutes: 10
objectives:
  - Write Given-When-Then criteria
  - Separate per-story criteria from the DoD
---

## Criteria

Acceptance criteria are specific conditions for one story, agreed with the PO and team before work starts. Two styles:

```gherkin
Scenario: expired card
  Given a saved card that expired last month
  When I check out with it
  Then I see "Card expired"
  And no charge is created
```

Or a rule list: "Password at least 12 characters; locked after 5 failures."

Keep them observable, include edge cases, avoid implementation detail. Three Amigos (product, dev, test) writes them together. Acceptance criteria apply to one item; **Definition of Done applies to every item**.

```js run
const scenario = `Given a cart
When I pay
Then I see a receipt`;
const steps = scenario.split("\n").map(l => l.split(" ")[0]);
console.log(steps.join(" -> "));
```

## Exercise: parse steps

Count lines beginning with Given, When or Then (And does not count).

```js exercise id=gw
const t = "Given a\nAnd b\nWhen c\nThen d\nAnd e";
console.log(0);
```

```text expect id=gw
3
```

```js solution id=gw
const t = "Given a\nAnd b\nWhen c\nThen d\nAnd e";
console.log(t.split("\n").filter(l => /^(Given|When|Then)\b/.test(l)).length);
```

## Interview check

**Q: Acceptance criteria versus Definition of Done?**
> Criteria are specific to one item's behaviour. The DoD is the quality bar for every item.

**Q: Who writes acceptance criteria?**
> Typically the PO with developers and testers. The conversation matters more than the author.

**Q: When should they be written?**
> During refinement, before the Sprint. They can be finalised at Planning. Writing too early wastes effort on items that may change, while writing during the Sprint causes rework.

**Q: What is a poor criterion?**
> "The page should be user-friendly." It is not testable. Replace it with "Task completes in under 3 clicks" or similar.

**Q: How do criteria aid estimation?**
> They reveal scope and edge cases, which reduces surprise. Differing estimates often expose a different understanding of the criteria, and that conversation is worth more than the number.
