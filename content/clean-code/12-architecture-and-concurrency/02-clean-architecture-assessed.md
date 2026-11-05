---
title: Clean architecture, honestly assessed
description: Rings, use cases, and when the layers do not pay.
minutes: 9
objectives:
  - Describe the layers and dependency rule
  - Compare with hexagonal
  - Judge when it is overkill
---

## Explain it like I'm 10

Clean architecture is a popular way of arranging code in rings: business rules in the middle, then use cases, then adapters, with frameworks and databases on the outside. It protects the core well, but it also adds files and layers, and for small or simple apps it can cost more than it saves.

Think of an onion. The heart is protected by layers. For a precious heart that is great. For a tiny snack, peeling six layers is a waste of time.

Tiny example: a 3-screen admin tool that just edits rows in a table might need 3 files. In full clean architecture it could need 15. For a complex banking rule that changes often, those layers earn their keep.

Words to know:
- **Ring / layer**: a level of code, with inner rings never knowing about outer ones.
- **Entity**: a core business object with its rules.
- **Use case**: one action the system does for a user, such as "place order".
- **Adapter**: code translating between the core and an outside tool.
- **Ceremony**: extra structure that adds work without adding value.

## The rings

Entities (business rules), use cases (application flows), interface adapters, frameworks and drivers. The single rule: **source dependencies point inward**. It shares its core with hexagonal (ports and adapters) and onion; see [Hexagonal architecture](/learn/design-principles/10-api-design-and-ddd/04-hexagonal-architecture-acl-and-events).

```typescript run
// entity
const canShip = (o: { paid: boolean }) => o.paid;
// use case, with a port
type Repo = { find(id: string): { paid: boolean } | undefined };
function shipOrder(repo: Repo, id: string): string {
  const order = repo.find(id);
  if (!order) return "404";
  return canShip(order) ? "shipped" : "402";
}
// adapter: transport mapping
const httpHandler = (repo: Repo) => (id: string) => {
  const r = shipOrder(repo, id);
  return { status: r === "shipped" ? 200 : Number(r) };
};
const repo: Repo = { find: (id) => (id === "a" ? { paid: true } : undefined) };
console.log(httpHandler(repo)("a").status, httpHandler(repo)("z").status);
```

## When it does not pay

A CRUD admin tool with four layers of mapping for the same fields has cost without benefit. Warning signs: mappers that copy fields unchanged, interfaces with exactly one implementation forever, and "pass-through" use cases. Vertical slices (organising by feature, with per-feature depth) are a popular alternative.

In a Next.js app, a Server Action or route handler is an adapter: keep it thin and put rules in plain functions.

## Exercise: move rule inward

The handler contains a pricing rule. Move it to `discountFor(total)`. The check confirms the handler calls it and keeps no comparison of its own.

```typescript exercise id=inward
function handler(req: { total: number }) {
  const d = req.total >= 100 ? 10 : 0; // TODO: use discountFor
  return { status: 200, body: req.total - d };
}
function discountFor(total: number): number { return -1; }
const handlerSource = handler.toString();
console.log(handler({ total: 100 }).body, handler({ total: 99 }).body, discountFor(100));
console.log(handlerSource.includes("discountFor("), handlerSource.includes(">="));
```

```text expect id=inward
90 99 10
true false
```

```typescript solution id=inward
const discountFor = (total: number) => (total >= 100 ? 10 : 0);
function handler(req: { total: number }) {
  return { status: 200, body: req.total - discountFor(req.total) };
}
const handlerSource = handler.toString();
console.log(handler({ total: 100 }).body, handler({ total: 99 }).body, discountFor(100));
console.log(handlerSource.includes("discountFor("), handlerSource.includes(">="));
```

## Interview check

**Q: State the dependency rule.**
> Source code dependencies point inward toward policy. Inner rings know nothing about outer ones.

**Q: Clean versus hexagonal?**
> Same core idea. Clean names more rings; hexagonal talks in ports and adapters.

**Q: When is it overkill?**
> Simple CRUD, or short-lived code, where layers only copy data.

**Q: What are vertical slices?**
> Organising by feature, each with just the structure it needs.

**Q: Is an ORM entity a domain entity?**
> It can be pragmatically. Split them when persistence concerns start distorting the domain.
