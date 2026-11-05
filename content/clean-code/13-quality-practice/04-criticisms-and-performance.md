---
title: Criticisms of dogmatic clean code
description: The performance debate, deep modules, data-oriented design, and when to break rules.
minutes: 12
objectives:
  - State the strongest criticisms fairly
  - Measure rather than assert performance
  - Give a balanced personal position
---

## Explain it like I'm 10

Clean-code advice is useful, but some people apply it as strict rules, and that has costs. Critics point out that splitting everything into tiny functions and layers of objects can make code harder to follow and sometimes slower. A good engineer knows when a rule helps and when it hurts.

Think of a rule "always cut food into small pieces". Great for toddlers. But cutting soup into small pieces makes no sense. Rules need judgment.

Tiny example: spreading a hot loop that runs 10 million times across many tiny virtual calls might make it a few times slower. Measuring tells you whether it matters; for a button click it almost never does.

Words to know:
- **Dogma**: following a rule without asking whether it fits.
- **Indirection**: one layer pointing to another, which adds reading hops.
- **Hot path**: code that runs extremely often, where speed matters.
- **Benchmark**: a measured test of how fast code runs.
- **Workable position**: use the rules for readability by default, and measure before optimizing.

## The criticisms

**Performance.** Casey Muratori's 2023 piece "Clean Code, Horrible Performance" compares a polymorphic shape hierarchy with a switch and a table, showing big cycle-count differences in a tight loop. The fair reading: in hot loops, indirection and scattered data cost real cycles. The fair reply: most business code spends its time in I/O, where nanoseconds do not matter. Both are true at different places.

**Over-decomposition.** John Ousterhout's *A Philosophy of Software Design* argues for **deep modules**: simple interface, much hidden behaviour. Tiny functions make shallow modules and spread the complexity over interfaces.

**Data-oriented design.** Mike Acton's and game programmers' view: the shape of data and cache access determine performance. Struct-of-arrays can beat array-of-objects by a lot.

**Cargo cult.** Dan Abramov's "Goodbye, Clean Code" tells of removing duplication and regretting it: the abstraction made later changes harder. Rules applied for status, not for readers, cost teams time.

**Age of examples.** Some book examples are themselves criticised as hard to follow, and advice predates modern type systems.

## Experiment

Compare dispatch styles. Timings vary by machine, so we print only the sums, and you should run the timing in your own browser.

```typescript run
class Sq { constructor(public s: number) {} area() { return this.s * this.s; } }
class Rc { constructor(public w: number, public h: number) {} area() { return this.w * this.h; } }
const objs = Array.from({ length: 1000 }, (_, i) => (i % 2 ? new Sq(2) : new Rc(2, 3)));
const virtualSum = objs.reduce((t, o) => t + o.area(), 0);

// Struct of arrays: flat numbers and a table
const w = new Float64Array(1000), h = new Float64Array(1000);
for (let i = 0; i < 1000; i++) { w[i] = 2; h[i] = i % 2 ? 2 : 3; }
let flatSum = 0;
for (let i = 0; i < 1000; i++) flatSum += w[i] * h[i];

console.log(virtualSum, flatSum);
```

## A workable position

1. Readability is the default.
2. Profile. Spend clever code only on measured hot paths.
3. Contain it: isolate the fast, ugly part behind a clean interface, with a comment saying why.
4. Design data early where performance is a known requirement; retrofit is costly.
5. Judge rules by outcome. A rule that makes this code harder to change is the wrong rule here.

Ordinary efficiency matters as well: an N+1 query or a quadratic loop is a design defect, not premature optimisation. Knuth's "premature optimisation" line was about small efficiencies, not licence to ignore performance.

## Exercise: quantify

Which is worth optimising? Print the larger saving in milliseconds per request between a 5 ns dispatch saved on 1000 calls and one 20 ms query removed.

```typescript exercise id=amdahl
const dispatchMs = 0; // TODO: 5ns * 1000 calls, in ms
const queryMs = 20;
console.log(dispatchMs, Math.max(dispatchMs, queryMs));
```

```text expect id=amdahl
0.005 20
```

```typescript solution id=amdahl
const dispatchMs = (5 * 1000) / 1_000_000;
const queryMs = 20;
console.log(dispatchMs, Math.max(dispatchMs, queryMs));
```

## Interview check

**Q: Does clean code hurt performance?**
> It can in tight loops. In I/O-heavy systems the effect is usually negligible. Measure, then isolate.

**Q: Deep versus shallow modules?**
> Deep hides lots behind a small interface; shallow gives little for what it asks you to learn.

**Q: Which clean-code rule do you disagree with?**
> For example, very small functions as a target; I prefer cohesion and locality, and comments that explain why.

**Q: What does Amdahl's law say here?**
> Improvement is limited by the share of time spent in the improved part.

**Q: How do you accept ugly fast code in review?**
> With benchmark evidence, a contained interface, and a comment recording why.
