---
title: Outside-in versus inside-out
description: The double loop, walking skeletons, and one feature driven both ways.
minutes: 12
objectives:
  - Describe the double loop
  - Compare directions on one feature
  - Choose a direction
---

## Explain it like I'm 10

There are two directions for TDD. Inside-out starts with small pieces and builds up. Outside-in starts from a test of the whole feature as a user sees it, then works inward, writing smaller tests for each piece it needs. That outer test plus inner tests is the double loop.

It is like building a house. Inside-out: make bricks, then walls, then rooms, and hope it becomes the house you wanted. Outside-in: first draw the finished house and agree it with the owner, then build each part it needs. A walking skeleton is a bare frame of every room, so everything is connected from day one.

Tiny example: the outer acceptance test "a user can add a book to the cart" fails. Inner tests drive the cart class, then the price lookup. When they pass, the acceptance test goes green.

Words to know:
- Inside-out: building from the smallest parts upward.
- Outside-in: starting from the user-facing behaviour.
- Double loop: an outer acceptance test and inner unit tests.
- Acceptance test: a test of the feature as the user needs it.
- Walking skeleton: the thinnest version connecting every layer end to end.
- Classicist and mockist: test styles that often match inside-out and outside-in.

## Inside-out

Begin with the core domain (price calculation), grow outward to services and controllers. Good when the domain is the risk. Danger: building objects nobody ends up needing (speculation) and a late integration surprise.

## Outside-in and the double loop

*GOOS* starts with a failing **acceptance test** for a feature (outer loop), then TDDs inward with mocks for collaborators you wish existed (inner loop). When the outer test passes, the feature is done. Before that, a **walking skeleton**: the thinnest end-to-end slice, deployed, so that pipeline and architecture are proven first.

```typescript run
// Outer loop: acceptance test of the use case, using a fake repository.
type Order = { id: number; total: number };
interface Orders { save(o: Order): void; all(): Order[] }
const memOrders = (): Orders => { const l: Order[] = []; return { save: (o) => { l.push(o); }, all: () => l }; };
interface Pricer { total(items: number[]): number }

// Inner loop 1: the handler, driven with a stub Pricer that does not exist yet.
const place = (p: Pricer, r: Orders) => (items: number[]) => {
  const order = { id: r.all().length + 1, total: p.total(items) };
  r.save(order);
  return order;
};
console.log("with stub pricer:", place({ total: () => 42 }, memOrders())([1]));

// Inner loop 2: real Pricer, discovered from the role the handler needed.
const realPricer: Pricer = { total: (xs) => xs.reduce((a, b) => a + b, 0) };
const repo = memOrders();
const accepted = place(realPricer, repo)([10, 20]);
console.log(accepted.total === 30 && repo.all().length === 1 ? "acceptance GREEN" : "acceptance RED");
```

The stub defined the `Pricer` role from the consumer's perspective before it existed. That is the design benefit: interfaces shaped by need.

## Choosing

| Situation | Direction |
|---|---|
| Unclear UI and API, requirements-driven | Outside-in |
| Rich algorithmic domain | Inside-out |
| Unknown integration | Walking skeleton first, then either |
| Most real features | Start outside for the slice, inside-out for the rules |

## Exercise: acceptance goes green

Implement `discount` so the outer loop passes: 10% off at 100 or more.

```typescript exercise id=outer
const discount = { apply: (t: number) => t }; // TODO
const checkout = (items: number[]) => discount.apply(items.reduce((a, b) => a + b, 0));
console.log(checkout([50, 60]));
console.log(checkout([10]));
```

```text expect id=outer
99
10
```

```typescript solution id=outer
const discount = { apply: (t: number) => (t >= 100 ? t * 0.9 : t) };
const checkout = (items: number[]) => discount.apply(items.reduce((a, b) => a + b, 0));
console.log(checkout([50, 60]));
console.log(checkout([10]));
```

## Interview check

**Q: What is the double loop?**
> An outer failing acceptance test drives many inner unit-level TDD cycles until it passes.

**Q: What is a walking skeleton?**
> The thinnest end-to-end implementation, deployable, that proves the architecture and pipeline early.

**Q: Risk of inside-out?**
> Speculative code, and interface mismatch at integration.

**Q: Risk of outside-in?**
> Many mocks tied to structure. Replace some with sociable tests after the design settles.

**Q: How does outside-in relate to BDD?**
> The outer acceptance test is often a Gherkin scenario, which makes the double loop into BDD plus TDD.
