---
title: What BDD really is
description: Dan North's origin, discovery, formulation and automation, and why BDD is not a tool.
minutes: 10
objectives:
  - Tell BDD's origin
  - Name the three practices
  - Explain why tool-first BDD fails
---

## Explain it like I'm 10

BDD, behaviour-driven development, was started by Dan North. It is mainly about people agreeing what software should do, using concrete examples, before anyone builds it. Writing tests from those examples comes later. It is a way of working, not a tool.

It is like planning a birthday party with friends. First you talk and agree examples: "if it rains, we go indoors". Then you write them down clearly. Only then do you set up checks, like a weather alert. Buying party software does not do the talking for you.

Tiny example: discovery, the team talks: "what if a coupon is expired?" Formulation, they write "Given an expired coupon, when I apply it, then I see 'coupon expired'". Automation, a developer turns that into a test.

Words to know:
- BDD: behaviour-driven development, agreeing behaviour through examples.
- Discovery: talking together to explore examples.
- Formulation: writing examples in a clear structured form.
- Automation: turning the examples into running tests.
- Scenario: one concrete example of behaviour.
- Failure mode: using a BDD tool without the conversations, getting the cost without the benefit.

## Origin

Dan North, teaching TDD around 2003 to 2006, kept hearing: where do I start, what do I test, what do I call it? Changing the word "test" to "behaviour", and naming tests as sentences (`shouldRejectExpiredCard`), helped. He wrote JBehave, published "Introducing BDD" (2006) and took Given-When-Then to business analysts, working with Chris Matts. So BDD is TDD's vocabulary shift extended to whole-team conversation.

## Three practices

The Cucumber community names them:

1. **Discovery**: structured conversations on concrete examples, *before* code.
2. **Formulation**: writing the examples in business language that can run.
3. **Automation**: connecting them to the system, so they guide development and check it.

Order matters. Most of the value is in discovery. Liz Keogh puts it well: having conversations is more important than capturing them, which matters more than automating them.

## Failure mode

A QA team writing Gherkin after development, alone, is not BDD. It is an expensive UI test script with an extra regex layer. If business people neither read nor shaped the scenarios, drop Cucumber and use your test framework.

```typescript run
// An abstract rule hides a question which an example reveals.
const rule = "Refunds are allowed within 30 days";
const examples = [
  { bought: 0, today: 30, q: "Day 30 inclusive?" },
  { bought: 0, today: 45, q: "Faulty item after 30 days?" },
  { bought: 0, today: 10, q: "Was it a gift, and refunded to whom?" },
];
console.log(rule);
for (const e of examples) console.log(`- bought day ${e.bought}, returned day ${e.today}: ${e.q}`);
```

## Exercise: is it BDD?

Print `bdd` only if business helped and examples came before code.

```typescript exercise id=isbdd
const teams = [
  { name: "A", business: true, before: true },
  { name: "B", business: false, before: false },
  { name: "C", business: true, before: false },
];
console.log(teams.map((t) => `${t.name}:TODO`).join(" "));
```

```text expect id=isbdd
A:bdd B:scripts C:scripts
```

```typescript solution id=isbdd
const teams = [
  { name: "A", business: true, before: true },
  { name: "B", business: false, before: false },
  { name: "C", business: true, before: false },
];
console.log(teams.map((t) => `${t.name}:${t.business && t.before ? "bdd" : "scripts"}`).join(" "));
```

## Interview check

**Q: What is BDD?**
> A collaborative practice that uses concrete examples to build shared understanding, then turns them into executable specifications.

**Q: Is using Cucumber doing BDD?**
> No. Without shared discovery it is an expensive test layer.

**Q: Who invented it?**
> Dan North, building on TDD, with collaborators such as Chris Matts.

**Q: Which practice gives the most value?**
> Discovery, since it finds misunderstandings before code exists.

**Q: When should you not use Cucumber?**
> When no non-developer reads the scenarios. Plain tests are cheaper.
