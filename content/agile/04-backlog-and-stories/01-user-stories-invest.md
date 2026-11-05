---
title: User stories and INVEST
description: Card, conversation, confirmation, and the six qualities of a good story.
minutes: 11
objectives:
  - Write a story that names user and outcome
  - Apply each INVEST letter
---

## Explain it like I'm 10

A user story is a short description of something a user wants, written from their point of view. It is a reminder to have a conversation, not a full specification. INVEST is a checklist for good stories.

Think of a note on the fridge: "As a hungry kid, I want a snack I can grab myself, so I don't wait for Mum." It tells who, what and why, and starts a talk about which snack.

Tiny example: "As a shopper, I want to save my cart, so I can finish later." Too big? Split it: "save cart on this device" first, "sync across devices" later.

Words to know:
- **User story**: who wants what and why, in plain words.
- **INVEST**: independent, negotiable, valuable, estimable, small, testable.
- **Three Cs**: card, conversation, confirmation.
- **Epic**: a big story that needs splitting.
- **Bill Wake**: the person who coined the INVEST checklist.

## What a story is

A story is a promise of a conversation, not a mini-spec. Ron Jeffries' three Cs: **Card** (a short statement), **Conversation** (the detail), **Confirmation** (acceptance tests). A common template, which Scrum does not require:

> As a returning customer, I want to reorder my last basket, so that I save time on weekly shopping.

The "so that" is the point; drop it and you lose the ability to find a simpler solution. "As a user, I want a database table" is a technical task in costume.

## INVEST (Bill Wake)

| Letter | Means | Failure example |
|---|---|---|
| Independent | Can be ordered freely | "Payment UI" cannot go without "Payment API" |
| Negotiable | Details open | A UI mock locked in pixels |
| Valuable | Valuable to a user or customer | "Refactor layer" alone |
| Estimable | Team can size it | Unknown tech: do a spike |
| Small | Fits inside a Sprint, ideally days | Epic |
| Testable | You can tell if it is Done | "Make it fast" |

A **spike** is a timeboxed investigation that produces knowledge, not product.

```js run
function lint(s) {
  const issues = [];
  if (!/^As an? /.test(s)) issues.push("no role");
  if (!/so that/.test(s)) issues.push("no benefit");
  if (/fast|easy|better/.test(s)) issues.push("untestable word");
  return issues.length ? issues.join(", ") : "ok";
}
console.log(lint("As a buyer, I want to reorder so that I save time"));
console.log(lint("Make the checkout fast"));
```

## Exercise: size check

Print the ids of stories whose estimate fits within half a Sprint capacity of 20 (estimate at most 10).

```js exercise id=size
const st = [{ id: 1, e: 13 }, { id: 2, e: 5 }, { id: 3, e: 8 }];
console.log("");
```

```text expect id=size
2,3
```

```js solution id=size
const st = [{ id: 1, e: 13 }, { id: 2, e: 5 }, { id: 3, e: 8 }];
console.log(st.filter(s => s.e <= 10).map(s => s.id).join(","));
```

## Interview check

**Q: What does INVEST stand for?**
> Independent, Negotiable, Valuable, Estimable, Small, Testable. The letters are a checklist for refinement. They pull against each other at times, and Small and Independent are usually the hardest; slicing vertically helps both.

**Q: Are user stories part of Scrum?**
> No. The Guide says Product Backlog items; stories are a popular practice from XP.

**Q: How do you handle technical work with no user value?**
> Frame the outcome: "so that deploys fall from 2 hours to 10 minutes", and let the PO order it. Slice it in with features where possible.

**Q: What is a spike?**
> Timeboxed research to reduce uncertainty, with output of an answer or estimate.

**Q: Can a story be independent if it has a dependency?**
> Sometimes not fully; the aim is to reduce them by slicing vertically or by mocking the dependency.
