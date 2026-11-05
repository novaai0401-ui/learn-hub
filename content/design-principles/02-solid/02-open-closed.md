---
title: Open/Closed Principle
description: Open for extension, closed for modification; add behaviour by adding code, not by editing a growing switch.
minutes: 12
objectives:
  - State OCP and the Meyer versus Martin interpretations
  - Replace a type switch with polymorphism or a registry
  - Know when a switch on a closed union is actually fine
---

## Explain it like I'm 10

The Open/Closed Principle says you should be able to add new behaviour by adding new code, not by editing code that already works.

**Picture it:** a power strip. To use a new lamp, you plug it in. You do not open the strip and rewire it. The strip is closed to changes inside but open to new plugs.

**Tiny example:** a discount calculator with a growing chain of "if student, if senior, if Black Friday". Every new discount means editing and re-testing the same function. Instead, keep a list of discount rules, each its own small piece; adding "staff discount" means adding one new rule to the list.

A plain switch is still fine when the set of cases is small and stable.

**Words to know:**
- **Open for extension**: new behaviour can be added.
- **Closed for modification**: existing tested code does not need editing.
- **Registry**: a list or map where handlers are registered by name.
- **Handler**: a small piece of code that deals with one case.
- **Switch statement**: code that picks a branch by value; it grows with each new case.

## Definition

Bertrand Meyer (1988) phrased OCP as "software entities should be open for extension but closed for
modification", originally meaning extension by inheritance. Martin's modern reading: you add a new
behaviour by **adding a new module** that plugs into a stable abstraction, without editing (and
re-testing) existing code.

## Violation

```typescript run
type Shape = { kind: "circle"; r: number } | { kind: "square"; side: number };

function area(s: Shape): number {
  switch (s.kind) {
    case "circle": return Math.PI * s.r ** 2;
    case "square": return s.side ** 2;
  }
}
// Adding "triangle" means editing area(), perimeter(), draw(), serialize()... every switch.
console.log(area({ kind: "square", side: 3 }).toFixed(1));
```

## Refactor: a registry of handlers

```typescript run
interface ExportFormat { id: string; render(rows: string[][]): string }

class Exporter {
  private formats = new Map<string, ExportFormat>();
  register(f: ExportFormat) { this.formats.set(f.id, f); return this; }
  export(id: string, rows: string[][]) {
    const f = this.formats.get(id);
    if (!f) throw new Error(`unknown format ${id}`);
    return f.render(rows);
  }
}

const csv: ExportFormat = { id: "csv", render: (rows) => rows.map((r) => r.join(",")).join("\n") };
const tsv: ExportFormat = { id: "tsv", render: (rows) => rows.map((r) => r.join("\t")).join("\n") };

const ex = new Exporter().register(csv).register(tsv);
const rows = [["a", "b"], ["1", "2"]];
console.log(ex.export("csv", rows));

// Extension: a new file, zero edits to Exporter
const md: ExportFormat = {
  id: "md",
  render: (rows) => rows.map((r) => `| ${r.join(" | ")} |`).join("\n"),
};
ex.register(md);
console.log(ex.export("md", rows));
```

This is how webpack loaders, Babel plugins, ESLint rules and Express middleware work: a stable core
plus a plug-in point.

## When the switch is fine

The **expression problem**: OO makes adding *types* easy and adding *operations* hard; a switch on a
discriminated union makes adding *operations* easy and types hard. If the set of variants is closed
and stable (HTTP methods, a Redux action union you own), an exhaustive switch with a `never` check is
idiomatic TypeScript, and the compiler finds every switch to update:

```typescript
function assertNever(x: never): never { throw new Error("unexpected " + JSON.stringify(x)); }
// default: return assertNever(s);   // compile error when a new kind is added and not handled
```

OCP is a goal for the axes you **expect** to change. You cannot be closed against everything; pick
the axis from real change history.

## Exercise: discount rules without editing

`priceFor` must apply every registered rule in order. Register `bulk` (10% off when qty ≥ 10) and
`coupon` (subtract 5, never below 0). Then add `blackFriday` (halve the price) *only by registering
it*. Prices are rounded to 2 decimals at the end.

```typescript exercise id=ocp-rules
type Rule = (price: number, qty: number) => number;
const rules: Rule[] = [];
const register = (r: Rule) => rules.push(r);

function priceFor(unit: number, qty: number): number {
  let price = unit * qty;
  // TODO: apply each rule in order
  return Math.round(price * 100) / 100;
}

// TODO: register bulk and coupon
console.log(priceFor(10, 2));
console.log(priceFor(10, 10));
// TODO: register blackFriday
console.log(priceFor(10, 10));
```

```text expect id=ocp-rules
15
85
42.5
```

```typescript solution id=ocp-rules
type Rule = (price: number, qty: number) => number;
const rules: Rule[] = [];
const register = (r: Rule) => rules.push(r);

function priceFor(unit: number, qty: number): number {
  let price = unit * qty;
  for (const r of rules) price = r(price, qty);
  return Math.round(price * 100) / 100;
}

register((p, q) => (q >= 10 ? p * 0.9 : p));
register((p) => Math.max(0, p - 5));
console.log(priceFor(10, 2));
console.log(priceFor(10, 10));
register((p) => p / 2);
console.log(priceFor(10, 10));
```

## Interview check

**Q: What does "closed for modification" really mean?**
> Existing, tested code does not need to be edited to support a new variant; you add a new module
> that implements a stable abstraction and register or inject it.

**Q: Give a real-world example of OCP in front-end tooling.**
> Webpack loaders and plugins, Babel plugins and ESLint rules: the core is never edited, new behaviour
> arrives as a module that implements a known interface.

**Q: Is a switch statement always an OCP violation?**
> No. A switch over a closed, stable discriminated union with exhaustiveness checking is fine and makes
> adding operations easy. It is a smell when the same type switch is duplicated across many places
> and new variants arrive often.

**Q: What is the expression problem?**
> The tension that OO designs make new types easy and new operations hard, while functional
> (switch-based) designs make new operations easy and new types hard.

**Q: What is the cost of applying OCP everywhere?**
> Speculative abstraction: indirection, registries and interfaces for variants that never arrive,
> which harms readability. Apply it on axes where change has actually happened.
