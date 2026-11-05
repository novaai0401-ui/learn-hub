---
title: Union and intersection types
description: A | B means either, A & B means both; learn what members you may access and how unions of objects behave.
minutes: 11
objectives:
  - Read union and intersection types as sets of values
  - Know which members are accessible on a union without narrowing
  - Combine object types with intersections safely
---

## Explain it like I'm 10

A union type means "this value is one of these kinds". An intersection type means "this value is all of these at once". With a union, you can only use what every option has in common until you check which one you have.

Think of a mystery pet that is either a cat or a fish. You can safely say it eats. You cannot ask it to swim until you know it is the fish. An intersection is a pet that is both a pet and a show champion, so it has everything from both.

Example: id: string | number. id.toUpperCase() is an error because numbers do not have it. After checking typeof id === "string", it is allowed.

**Words to know**
- **Union (A | B)**: a value that is A or B.
- **Intersection (A & B)**: a value that is A and B at the same time.
- **Common members**: fields or methods shared by every member of a union.
- **Narrowing**: a check that tells TypeScript which member of the union you have.

## Unions are sets of possible values

`string | number` is the set of all strings **plus** all numbers. On an un-narrowed union you can only
use members that exist on **every** constituent.

```typescript run
function describe(v: string | number | string[]): string {
  // v.toUpperCase()  -> error TS2339: Property 'toUpperCase' does not exist on type 'string | number | string[]'
  // .toString() exists on all three, .length only on string and string[]
  return `${typeof v} -> ${v.toString()}`;
}

console.log(describe("hi"));
console.log(describe(42));
console.log(describe(["a", "b"]));
```

Unions **distribute** over operations like `keyof` and conditional types later in the track, and
TypeScript **collapses** literal unions: `"a" | string` is just `string`, `boolean` is `true | false`.

## Unions of object types

With object members, the union exposes only common properties. The runtime object is of course one
specific shape – narrowing (next lesson) recovers it.

```typescript run
type Cat = { name: string; meows: true };
type Dog = { name: string; barks: true };
type Pet = Cat | Dog;

const pets: Pet[] = [{ name: "Tom", meows: true }, { name: "Rex", barks: true }];

for (const p of pets) {
  // p.meows -> error TS2339 without narrowing
  console.log(p.name, "meows" in p ? "cat" : "dog");
}
```

## Intersections are "both"

`A & B` is the set of values that satisfy **both** types. For object types that means the merged
member list – the typical "mixin" tool.

```typescript run
type WithId = { id: number };
type WithTimestamps = { createdAt: string; updatedAt: string };
type Entity<T> = T & WithId & WithTimestamps;

type Post = Entity<{ title: string }>;

const post: Post = { id: 1, title: "Hello", createdAt: "2024-01-01", updatedAt: "2024-01-02" };
console.log(Object.keys(post).sort().join(","));

// Intersecting incompatible primitives gives never
type Impossible = string & number;   // never
const n: Impossible[] = [];
console.log(n.length);
```

> Interview trick: `(A | B) & C` distributes to `(A & C) | (B & C)`. Intersections of unions are how
> you "add a field to every variant" of a discriminated union.

## Exercise: normalise mixed input

`normalize(values)` accepts `(string | number | boolean)[]` and returns strings: numbers fixed to 1
decimal, booleans as `yes`/`no`, strings trimmed. Only use members valid on each narrowed type.

```typescript exercise id=normalize
function normalize(values: (string | number | boolean)[]): string[] {
  return values.map((v) => {
    // TODO: typeof-based handling
    return String(v);
  });
}

console.log(normalize(["  a ", 2, true, 3.14159, false]).join("|"));
```

```text expect id=normalize
a|2.0|yes|3.1|no
```

```typescript solution id=normalize
function normalize(values: (string | number | boolean)[]): string[] {
  return values.map((v) => {
    if (typeof v === "string") return v.trim();
    if (typeof v === "number") return v.toFixed(1);
    return v ? "yes" : "no";
  });
}

console.log(normalize(["  a ", 2, true, 3.14159, false]).join("|"));
```

## Exercise: add a field to every variant

Given the `Event` union, define `Tracked = Event & { ts: number }` and implement `track(e, ts)` that
returns the tracked event. Print the `kind` and `ts` of each, plus the variant-specific field.

```typescript exercise id=tracked
type Event = { kind: "click"; x: number } | { kind: "key"; code: string };
type Tracked = Event & { ts: number };

function track(e: Event, ts: number): Tracked {
  // TODO
  return e as Tracked;
}

const t1 = track({ kind: "click", x: 10 }, 100);
const t2 = track({ kind: "key", code: "Enter" }, 200);
console.log(`${t1.kind}@${t1.ts}`, t1.kind === "click" ? t1.x : "");
console.log(`${t2.kind}@${t2.ts}`, t2.kind === "key" ? t2.code : "");
```

```text expect id=tracked
click@100 10
key@200 Enter
```

```typescript solution id=tracked
type Event = { kind: "click"; x: number } | { kind: "key"; code: string };
type Tracked = Event & { ts: number };

function track(e: Event, ts: number): Tracked {
  return { ...e, ts };
}

const t1 = track({ kind: "click", x: 10 }, 100);
const t2 = track({ kind: "key", code: "Enter" }, 200);
console.log(`${t1.kind}@${t1.ts}`, t1.kind === "click" ? t1.x : "");
console.log(`${t2.kind}@${t2.ts}`, t2.kind === "key" ? t2.code : "");
```

## Interview check

**Q: Which properties can you access on `A | B` without narrowing?**
> Only those present on *both* A and B with compatible types. Everything else needs a narrowing check.

**Q: What is `string & number`? And `{a: string} & {b: number}`?**
> `never` – no value is both. The object intersection is `{a: string; b: number}` – a value needs both members.

**Q: What does `(A | B) & C` become?**
> It distributes: `(A & C) | (B & C)`. Useful for adding common fields to every variant of a union.

**Q: Why is `"a" | string` displayed as `string`?**
> Subtype reduction: a literal is a subtype of its primitive, so the union collapses. This is also why
> `boolean | true` is `boolean`.
