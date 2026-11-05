---
title: The limits of KISS and YAGNI
description: Simple versus easy, what YAGNI does not excuse, and reversibility as the real test.
minutes: 9
objectives:
  - Distinguish simple from easy
  - Apply YAGNI without skipping quality
  - Use reversibility to decide what to design up front
---

## Explain it like I'm 10

KISS says "keep it simple" and YAGNI says "you aren't gonna need it": do not build things for imagined futures. Both are good advice, but both have limits. Simple is not the same as easy or familiar, and some decisions are so expensive to undo later that thinking ahead is worth it.

Think of packing for a trip. Bringing a snow suit "just in case" to a beach holiday is YAGNI. But forgetting your passport because "maybe I won't need it" is a mistake you cannot fix at the airport.

Tiny example: adding a plugin system for 1 report type is speculation; delete it. But choosing a database ID format is hard to change after a million rows exist, so spend 10 minutes thinking now.

Words to know:
- **KISS**: prefer the least complicated thing that works.
- **YAGNI**: do not add features until they are really needed.
- **Speculative generality**: hooks and options added for futures that never arrive.
- **Reversibility**: how cheap a decision is to undo; cheap ones can wait, expensive ones deserve thought.
- **Simple versus easy**: simple means few tangled parts; easy means familiar to you.

## Simple is not easy

Rich Hickey separates **simple** (one concern, not interleaved) from **easy** (familiar, near at hand). A global variable is easy and not simple. KISS read as "use what is
familiar" produces tangled code. Also, simplicity has a floor: if the problem has essential complexity, a "simple" version that ignores it just moves failure to production. A
retry without backoff is simple and takes a system down.

## YAGNI's limits

YAGNI is about **presumptive features**: do not build for needs that may never come, because you pay to build, to carry, and to fix wrong guesses. It does **not** excuse:

- skipping tests, error handling, or security
- ignoring known near-term requirements
- leaving code hard to change (YAGNI assumes that later change is cheap, which depends on clean code)

## Reversibility

Bezos's one-way and two-way doors fit well: cheap-to-reverse decisions deserve YAGNI; expensive ones deserve up-front thought.

| Decision | Reversibility | Attitude |
|---|---|---|
| Internal helper signature | high | YAGNI |
| Public API shape | low | design now |
| Database identifiers, money format | low | design now |
| Multi-region readiness | medium | leave seams only |

```typescript run
type Decision = { name: string; reversalCostDays: number; likelihood: number; buildNowDays: number };
const shouldBuildNow = (d: Decision) => d.reversalCostDays * d.likelihood > d.buildNowDays;
const ds: Decision[] = [
  { name: "plugin system", reversalCostDays: 5, likelihood: 0.1, buildNowDays: 10 },
  { name: "tenant id on rows", reversalCostDays: 90, likelihood: 0.5, buildNowDays: 2 },
];
console.log(ds.map((d) => `${d.name}: ${shouldBuildNow(d) ? "now" : "later"}`).join("\n"));
```

## Exercise: strip speculation

Remove the unused abstraction. `greet` is the only real need, so there should be no factory or registry.

```typescript exercise id=specgen
interface GreeterStrategy { greet(n: string): string }
class EnglishGreeter implements GreeterStrategy { greet(n: string) { return `Hello ${n}`; } }
class GreeterFactory { static registry: Record<string, GreeterStrategy> = { en: new EnglishGreeter() }; static get(l: string) { return this.registry[l]; } }
const greet = (name: string) => GreeterFactory.get("en").greet(name); // TODO: one line, no classes
console.log(greet("Asha"), typeof GreeterFactory);
```

```text expect id=specgen
Hello Asha undefined
```

```typescript solution id=specgen
const greet = (name: string) => `Hello ${name}`;
console.log(greet("Asha"), typeof GreeterFactory);
```

## Interview check

**Q: Simple versus easy?**
> Simple means not intertwined, an objective property. Easy means familiar, relative to the person.

**Q: Does YAGNI mean no design?**
> No. It defers presumptive features but relies on code staying easy to change.

**Q: Give a place where YAGNI is the wrong call.**
> Public APIs, data formats, and security, where retrofit cost is high.

**Q: What is the cost of a feature you do not need?**
> Building, carrying, and the delay to what you do need, plus often being wrong.

**Q: How do you leave room without building it?**
> Keep a seam: a small interface or module boundary, without any speculative implementation.
