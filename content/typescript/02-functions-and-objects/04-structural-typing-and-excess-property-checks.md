---
title: Structural typing and excess property checks
description: Why TypeScript compares shapes not names, where freshness checks apply, and how to brand nominal types.
minutes: 12
objectives:
  - Explain structural assignability with concrete examples
  - Predict when excess property checking fires and when it does not
  - Build branded (nominal) types for IDs and units
---

## Explain it like I'm 10

TypeScript decides whether two types fit together by looking at their shape, not their name. If something has all the fields you need, it fits, even if it has extra ones and was called something else. One exception: when you write an object literal directly, TypeScript warns about unexpected extra fields, because that is usually a typo.

Think of a key and a lock. The lock does not care what the key is called, only whether it has the right bumps.

Example: a function wants { x: number }. Passing a variable holding { x: 1, y: 2 } is fine. Writing the literal { x: 1, yy: 2 } directly gets an "excess property" warning.

Where the picture stops working: sometimes you want names to matter, like not mixing a UserId with an OrderId; "branding" adds a fake extra field to make them differ.

**Words to know**
- **Structural typing**: compatibility based on shape.
- **Nominal typing**: compatibility based on declared names.
- **Excess property check**: an error for unknown fields in a fresh object literal.
- **Freshness**: whether an object literal was written right there.
- **Branded type**: a type with a hidden marker so look-alike types do not mix.

## Shapes, not names

TypeScript is **structurally typed**: a value is assignable to a type if it has *at least* the
required members with compatible types. Names are irrelevant.

```typescript run
interface Point2D { x: number; y: number }
interface Vector { x: number; y: number }
class Pixel { constructor(public x: number, public y: number, public alpha = 1) {} }

const v: Vector = { x: 1, y: 2 };
const p: Point2D = v;              // ok: same shape
const q: Point2D = new Pixel(3, 4); // ok: Pixel has x and y (plus extra alpha)

console.log(p.x + p.y, q.x + q.y, (q as Pixel).alpha);
```

This is a feature for interop with plain JSON, and a trap when two shapes happen to coincide
(`UserId` and `OrderId` both being `string`).

## Excess property checks

Object **literals** assigned directly to a typed location are checked for *extra* properties. This
"freshness" check catches typos in options objects; it disappears once the literal passes through
a variable.

```typescript run
interface Options { retries: number; timeoutMs?: number }

// const o1: Options = { retries: 3, timeout: 1000 };
// error TS2561: Object literal may only specify known properties, but 'timeout' does not exist in type 'Options'.
//               Did you mean to write 'timeoutMs'?

const draft = { retries: 3, timeout: 1000 };  // fresh literal widened to its own type
const o2: Options = draft;                     // ok: not a literal anymore, structural check only

console.log(o2.retries, o2.timeoutMs ?? "default", (o2 as typeof draft).timeout);
```

Interview follow-ups: the check also applies to function arguments that are object literals, and
**not** to spreads of unknown shape, class instances, or values returned from functions.

## Branded / nominal types

When structure is not enough (two IDs are both strings), add a phantom property that only exists in
the type. Nothing is emitted; a cast or a factory is the only way to create one.

```typescript run
type Brand<T, B extends string> = T & { readonly __brand: B };
type UserId = Brand<string, "UserId">;
type OrderId = Brand<string, "OrderId">;

const userId = (s: string) => s as UserId;
const orderId = (s: string) => s as OrderId;

function loadUser(id: UserId) { return `user:${id}`; }

const u = userId("u1");
const o = orderId("o9");
console.log(loadUser(u));
// loadUser(o);  // error TS2345: Type '"OrderId"' is not assignable to type '"UserId"'
console.log(typeof u, JSON.stringify({ u, o }));  // runtime: plain strings, no brand property
```

Variants: `unique symbol` keys for the brand to avoid collisions, and `declare const brand: unique
symbol` so the property can never be constructed accidentally.

## Exercise: structural compatibility at runtime

Write `isPointLike(v: unknown): v is { x: number; y: number }` using structural checks. Then filter a
mixed list and print the sum of coordinates for each point-like value (including the class instance).

```typescript exercise id=point-like
class Pixel { constructor(public x: number, public y: number, public alpha = 1) {} }

function isPointLike(v: unknown): v is { x: number; y: number } {
  // TODO: object, non-null, numeric x and y
  return false;
}

const inputs: unknown[] = [{ x: 1, y: 2 }, new Pixel(3, 4), { x: "1", y: 2 }, null, "x", { x: 5, y: 5, z: 1 }];
for (const v of inputs.filter(isPointLike)) console.log(v.x + v.y);
```

```text expect id=point-like
3
7
10
```

```typescript solution id=point-like
class Pixel { constructor(public x: number, public y: number, public alpha = 1) {} }

function isPointLike(v: unknown): v is { x: number; y: number } {
  return typeof v === "object" && v !== null
    && typeof (v as { x: unknown }).x === "number"
    && typeof (v as { y: unknown }).y === "number";
}

const inputs: unknown[] = [{ x: 1, y: 2 }, new Pixel(3, 4), { x: "1", y: 2 }, null, "x", { x: 5, y: 5, z: 1 }];
for (const v of inputs.filter(isPointLike)) console.log(v.x + v.y);
```

## Exercise: branded money

Create `Cents` as a branded `number`, a `cents(n)` factory that **rounds** to an integer, and
`format(c: Cents)` that prints `$12.34`. Adding two `Cents` should go through `addCents` so the result
stays branded.

```typescript exercise id=branded-cents
type Cents = number & { readonly __brand: "Cents" };

function cents(n: number): Cents {
  // TODO: round and brand
  return n as Cents;
}
function addCents(a: Cents, b: Cents): Cents {
  // TODO
  return a;
}
function format(c: Cents): string {
  // TODO: dollars with 2 decimals
  return "";
}

console.log(format(cents(1234)));
console.log(format(addCents(cents(199.6), cents(1))));
console.log(format(cents(5)));
```

```text expect id=branded-cents
$12.34
$2.01
$0.05
```

```typescript solution id=branded-cents
type Cents = number & { readonly __brand: "Cents" };

function cents(n: number): Cents {
  return Math.round(n) as Cents;
}
function addCents(a: Cents, b: Cents): Cents {
  return (a + b) as Cents;
}
function format(c: Cents): string {
  return `$${(c / 100).toFixed(2)}`;
}

console.log(format(cents(1234)));
console.log(format(addCents(cents(199.6), cents(1))));
console.log(format(cents(5)));
```

## Interview check

**Q: Why does `const o: Options = { retries: 3, timeout: 1 }` error but assigning the same object via a variable does not?**
> Excess property checking applies only to *fresh* object literals. Once stored in a variable the
> object has its own inferred type and only ordinary structural assignability is checked.

**Q: Is TypeScript nominal anywhere?**
> String/numeric enums, classes with `private`/`protected` members (two classes with a private field
> of the same name are incompatible), and `unique symbol`. Everything else is structural.

**Q: How do you make `UserId` and `OrderId` incompatible when both are strings?**
> Brand them: `string & { __brand: "UserId" }`. Create only via a factory/validator. Zero runtime cost.

**Q: Can a class instance be assigned to an interface it does not `implements`?**
> Yes, if the shape matches. `implements` only adds a compile-time check at the class declaration;
> assignability is always structural.
