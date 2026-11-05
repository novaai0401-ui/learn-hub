---
title: Classicist versus mockist
description: Detroit and London schools, what a unit means in each, and a mature blend.
minutes: 10
objectives:
  - Contrast the two schools
  - See one feature tested both ways
  - Describe a pragmatic blend
---

## Explain it like I'm 10

There are two schools of thought about unit tests. Classicists, also called the Detroit school, test a small group of real objects together and only fake slow or outside things. Mockists, the London school, test one object at a time and replace all its helpers with mocks.

It is like testing a bicycle. A classicist tests the pedals, chain and wheel together and checks the bike moves. A mockist tests the pedals alone, checking they pulled on a pretend chain the right way. Both find bugs, but in different ways.

Tiny example: an order takes items from the inventory. You split the inventory's take method into check and then decrement. The classicist test still passes, because the stock still ends at the right number. The mockist test, which expected a call to take, breaks, even though the behaviour is fine. But when the inventory itself has a bug, mockist tests point straight at it, while classicist failures spread.

Words to know:
- Classicist or Detroit school: uses real collaborators where practical.
- Mockist or London school: isolates each object with mocks.
- Unit: the piece under test, defined differently by each school.
- Collaborator: another object the tested one uses.
- Isolation: separating the tested code from others.
- Blend: using each style where it fits best.

## Two definitions of isolation

| | Classicist (Detroit, Chicago) | Mockist (London) |
|---|---|---|
| Book | Beck, *TDD by Example* | Freeman and Pryce, *GOOS* |
| Unit | A behaviour, maybe several classes | One class |
| Isolation | Between *tests* | Between the class and collaborators |
| Doubles | Only for awkward dependencies | For all collaborators with behaviour |
| Verifies | State | Interactions |
| Direction | Often inside-out | Outside-in |

```typescript run
class Inventory { stock = 5; take(n: number) { if (n > this.stock) return false; this.stock -= n; return true; } }
class Order { constructor(private inv: Pick<Inventory, "take">) {} place(n: number) { return this.inv.take(n) ? "ok" : "rejected"; } }

// Classicist: real Inventory, assert on state.
const inv = new Inventory();
new Order(inv).place(3);
console.log("classicist stock:", inv.stock);

// Mockist: replace Inventory, assert on the conversation.
const calls: number[] = [];
const mockInv = { take: (n: number) => { calls.push(n); return true; } };
new Order(mockInv).place(3);
console.log("mockist calls:", calls);
```

Now rename `take` to `reserve`. Both need edits, but split `take` into `check` plus `decrement` and only the mockist test breaks, though behaviour is identical. On the other hand, if `Inventory` has a bug, the classicist's `Order` test also fails, which spreads failures but also exercises real wiring.

## What each school gets right

Mockist strengths: design pressure on roles and interfaces, fast and focused failure, discovering collaborators top-down. Classicist strengths: refactoring freedom, real integration, fewer false alarms.

A mature blend: classicist within a module; mocks or fakes at architectural boundaries (hexagonal ports); mocks for outbound commands. Ian Cooper's talk "TDD, Where Did It All Go Wrong" argues the same: test behaviour at the module's public API.

## Exercise: which test breaks

A refactor changes how `Order` reaches inventory but not results. Mark which style fails: print whether state-style and call-style checks pass.

```typescript exercise id=school
function refactored(inv: { check(n: number): boolean; decrement(n: number): void }, n: number) {
  if (!inv.check(n)) return "rejected";
  inv.decrement(n);
  return "ok";
}
let stock = 5;
const log: string[] = [];
const inv = {
  check: (n: number) => { log.push("check"); return n <= stock; },
  decrement: (n: number) => { log.push("decrement"); stock -= n; },
};
refactored(inv, 3);
console.log("TODO state check");
console.log("TODO call check");
```

```text expect id=school
state pass
calls fail
```

```typescript solution id=school
function refactored(inv: { check(n: number): boolean; decrement(n: number): void }, n: number) {
  if (!inv.check(n)) return "rejected";
  inv.decrement(n);
  return "ok";
}
let stock = 5;
const log: string[] = [];
const inv = {
  check: (n: number) => { log.push("check"); return n <= stock; },
  decrement: (n: number) => { log.push("decrement"); stock -= n; },
};
refactored(inv, 3);
console.log(stock === 2 ? "state pass" : "state fail");
console.log(log.join() === "take" ? "calls pass" : "calls fail");
```

## Interview check

**Q: Classicist versus mockist?**
> Classicists use real objects and assert state; isolation is between tests. Mockists replace collaborators and assert interactions.

**Q: Which do you follow?**
> Classicist inside a module, doubles at process boundaries. It gives design pressure at ports and refactoring freedom inside.

**Q: Main criticism of mockist style?**
> Tests couple to structure, so refactoring breaks them with no behaviour change.

**Q: Main criticism of classicist style?**
> One bug can fail many tests, and design feedback on interfaces is weaker.

**Q: Where does hexagonal architecture help?**
> Ports are natural seams: real domain objects inside, doubles for adapters at the edge.
