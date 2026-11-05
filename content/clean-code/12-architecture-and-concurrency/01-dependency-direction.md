---
title: Dependency direction
description: Pointing dependencies at stable policy, and checking it mechanically.
minutes: 10
objectives:
  - Explain stability and direction
  - Invert a dependency
  - Write an import rule checker
---

## Explain it like I'm 10

In a program, parts depend on other parts. The rule is that dependencies should point toward the stable, important core, the business rules, and never from the core out to details like databases or screens. Then changing a detail does not shake the core.

Think of a power socket. Your lamp depends on the socket's standard shape, not on which power station made the electricity. You can swap power companies and the lamp still works.

Tiny example: the `Invoice` rule says total equals items plus tax. If it imports the database library directly, switching databases means rewriting the rule. If it depends on a small `InvoiceStore` interface, only one adapter changes.

Words to know:
- **Dependency**: code that uses or imports other code.
- **Stable core**: the rules that change least and matter most.
- **Dependency inversion**: the core defines an interface and the outer details implement it.
- **Layer**: a group of code at one level, such as domain, application, or infrastructure.
- **Layer rule checker**: a tool that fails the build when a dependency points the wrong way.

DIP itself is in [ISP and DIP](/learn/design-principles/02-solid/04-interface-segregation-and-dependency-inversion). Here: applying it across a codebase.

## The principle

**Depend toward what changes less.** Business rules change for business reasons; frameworks and databases change for technical reasons. If domain code imports the ORM, an ORM upgrade touches business rules. Reverse it: domain defines the interface it needs, infrastructure implements it.

```typescript run
// domain: owns the interface
interface OrderStore { save(id: string): void }
const placeOrder = (store: OrderStore, id: string) => { store.save(id); return `placed ${id}`; };

// infrastructure: depends on domain, not the other way round
class MemoryOrderStore implements OrderStore {
  rows: string[] = [];
  save(id: string) { this.rows.push(id); }
}

// composition root: the only place that knows both
const store = new MemoryOrderStore();
console.log(placeOrder(store, "o1"), store.rows.length);
```

Cycles are the worst form: two modules that can only change together. Tools: dependency-cruiser and eslint-plugin-boundaries in JS, ArchUnit in Java, import-linter in Python.

## Exercise: layer rule checker

Allowed: `ui` to `app`, `app` to `domain`, `infra` to `domain`. Print each forbidden edge as `a->b`.

```typescript exercise id=layers
const edges = [["ui", "app"], ["domain", "infra"], ["app", "domain"], ["ui", "infra"], ["infra", "domain"]];
const allowed: Record<string, string[]> = { ui: ["app"], app: ["domain"], infra: ["domain"], domain: [] };
function violations(es: string[][]): string[] {
  return []; // TODO
}
console.log(violations(edges).join(" "));
```

```text expect id=layers
domain->infra ui->infra
```

```typescript solution id=layers
const edges = [["ui", "app"], ["domain", "infra"], ["app", "domain"], ["ui", "infra"], ["infra", "domain"]];
const allowed: Record<string, string[]> = { ui: ["app"], app: ["domain"], infra: ["domain"], domain: [] };
function violations(es: string[][]): string[] {
  return es.filter(([from, to]) => !allowed[from].includes(to)).map(([from, to]) => `${from}->${to}`);
}
console.log(violations(edges).join(" "));
```

## Interview check

**Q: Which way should dependencies point?**
> Toward stable, high-level policy, away from volatile details.

**Q: Who owns the interface?**
> The consumer: the domain defines what it needs.

**Q: What is a composition root?**
> The one place where implementations are chosen and wired.

**Q: How do you stop architecture decay?**
> Automated import rules in CI.

**Q: How do you break a cycle?**
> Extract the shared concept to a third module, or invert one edge with an interface.
