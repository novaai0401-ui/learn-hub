---
title: Generic functions and constraints
description: Type parameters capture the relationship between inputs and outputs; constraints say what you may do with them.
minutes: 13
objectives:
  - Write generic functions and read how T is inferred from arguments
  - Constrain type parameters with extends and keyof
  - Avoid the "generic that should be a union" anti-pattern
---

## Explain it like I'm 10

A generic function has a type placeholder that is filled in each time you call it. This lets one function work with many types while still remembering which type went in, so it knows what comes out. A constraint limits the placeholder to types that have what you need.

Think of a photocopier. Put in a drawing, out comes a drawing; put in a letter, out comes a letter. The machine is the same, but it keeps track of what kind of paper went in.

Example: lastOf<T>(items: T[]): T | undefined. lastOf([1, 2, 3]) gives back a number; lastOf(["a"]) gives back a string. longest<T extends { length: number }> only accepts things with a length.

**Words to know**
- **Generic**: code with a type parameter filled in later.
- **Type parameter**: the placeholder, usually written T.
- **Constraint (extends)**: a rule that the type parameter must fit.
- **Inference**: TypeScript working out T from the arguments.
- **Type argument**: an explicit type you pass, like identity<number>(42).

## Why generics

Without a type parameter you either lose information (`unknown` in, `unknown` out) or lie (`any`).
A generic **links** the input type to the output type.

```typescript run
function identityAny(v: any) { return v; }
function identity<T>(v: T): T { return v; }

const a = identityAny("x");  // any – information lost
const b = identity("x");     // "x" (literal, inferred from the argument)
const c = identity<number>(42); // explicit type argument

console.log(typeof a, typeof b, c);

// T is inferred from usage; a generic array helper:
function lastOf<T>(items: readonly T[]): T | undefined {
  return items[items.length - 1];
}
console.log(lastOf([1, 2, 3]), lastOf(["a"]), lastOf([]) ?? "empty");
```

## Constraints with `extends`

Inside a generic you can only use members guaranteed by the constraint. `T extends { length: number }`
lets you read `.length`; `K extends keyof T` lets you index `T[K]` safely.

```typescript run
function longest<T extends { length: number }>(a: T, b: T): T {
  return a.length >= b.length ? a : b;
}
console.log(longest("abc", "de"), longest([1, 2], [1, 2, 3]).length);
// longest(1, 2);  // error TS2345: number has no 'length'

function prop<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key];
}
const user = { id: 7, name: "Ada", admin: true };
const name = prop(user, "name");   // string
const admin = prop(user, "admin"); // boolean
console.log(name, admin);
// prop(user, "email"); // error TS2345: '"email"' is not assignable to '"id" | "name" | "admin"'
```

## Inference gotchas

```typescript run
// 1. Multiple candidates widen to the common type – or fail
function pair<T>(a: T, b: T): [T, T] { return [a, b]; }
console.log(pair(1, 2));
// pair(1, "a"); // error: "a" is not assignable to number. Use pair<number | string>(1, "a") or two type params.

// 2. Inference from return position needs a contextual type
function make<T>(): T[] { return []; }
const nums: number[] = make();    // T = number from the annotation
console.log(nums.length);

// 3. A type parameter used once is usually a smell – a union or unknown would do
function logIt<T>(v: T): void { console.log(String(v)); }   // T adds nothing here
logIt(1);
```

## Exercise: typed `groupBy`

Implement `groupBy(items, key)` where `K extends keyof T` and `T[K]` must be a string. Return a
`Record<string, T[]>`. Print the groups' keys (sorted) and sizes.

```typescript exercise id=group-by
function groupBy<T, K extends keyof T>(items: T[], key: K): Record<string, T[]> {
  // TODO
  return {};
}

const people = [
  { name: "Ann", team: "web" },
  { name: "Bo", team: "api" },
  { name: "Cy", team: "web" },
];
const groups = groupBy(people, "team");
for (const k of Object.keys(groups).sort()) console.log(`${k}=${groups[k].length}`);
console.log(groups.web.map((p) => p.name).join("+"));
```

```text expect id=group-by
api=1
web=2
Ann+Cy
```

```typescript solution id=group-by
function groupBy<T, K extends keyof T>(items: T[], key: K): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const it of items) {
    const k = String(it[key]);
    (out[k] ??= []).push(it);
  }
  return out;
}

const people = [
  { name: "Ann", team: "web" },
  { name: "Bo", team: "api" },
  { name: "Cy", team: "web" },
];
const groups = groupBy(people, "team");
for (const k of Object.keys(groups).sort()) console.log(`${k}=${groups[k].length}`);
console.log(groups.web.map((p) => p.name).join("+"));
```

## Exercise: `pick` with inferred keys

Implement `pick(obj, ...keys)` returning `Pick<T, K>`. The result must contain only the requested
keys (verify with `Object.keys`).

```typescript exercise id=pick
function pick<T extends object, K extends keyof T>(obj: T, ...keys: K[]): Pick<T, K> {
  // TODO
  return obj;
}

const cfg = { host: "h", port: 1, debug: true, secret: "s" };
const pub = pick(cfg, "host", "port");
console.log(Object.keys(pub).join(","));
console.log(pub.host, pub.port);
console.log("secret" in pub);
```

```text expect id=pick
host,port
h 1
false
```

```typescript solution id=pick
function pick<T extends object, K extends keyof T>(obj: T, ...keys: K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const k of keys) out[k] = obj[k];
  return out;
}

const cfg = { host: "h", port: 1, debug: true, secret: "s" };
const pub = pick(cfg, "host", "port");
console.log(Object.keys(pub).join(","));
console.log(pub.host, pub.port);
console.log("secret" in pub);
```

## Interview check

**Q: What problem does a generic solve that a union does not?**
> It preserves the *relationship* between types: `identity<T>(v: T): T` returns exactly what came in,
> while `(v: string | number): string | number` loses which one.

**Q: What does `K extends keyof T` buy you?**
> `K` can only be a real key of `T`, and `T[K]` gives the precise property type – `prop(user, "name")`
> is `string`, not `string | number | boolean`.

**Q: Why is a type parameter that appears only once a smell?**
> It cannot relate anything; `logIt<T>(v: T)` is equivalent to `logIt(v: unknown)`. Generics earn
> their complexity only by linking two or more positions.

**Q: How does TypeScript infer `T` when there are several candidates?**
> It collects candidates from every argument and picks a common supertype if one exists (literal
> widening applies); otherwise it reports the mismatch on the first conflicting argument.
