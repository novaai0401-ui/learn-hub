---
title: Type predicates and assertion functions
description: Write your own guards (x is T), assertion functions (asserts x is T), and know why they are trusted blindly.
minutes: 12
objectives:
  - Write user-defined type guards and use them with filter
  - Write assertion functions that narrow after a throw
  - Explain the risk of a wrong guard and the inferred guards of TS 5.5
---

## Explain it like I'm 10

You can write your own checking functions that teach TypeScript something. A type predicate returns true or false and, if true, TypeScript treats the value as a certain type. An assertion function throws if the check fails, so after calling it TypeScript treats the value as that type.

Think of a bouncer at a party. A predicate bouncer says "yes, this one is on the list" or "no". An assertion bouncer throws out anyone not on the list, so everyone still inside is on it.

Example: isUser(v: unknown): v is User. After if (isUser(v)), you can read v.name, and list.filter(isUser) gives back a list of users. assertIsString(input) throws on non-text, so the next line can call input.toUpperCase().

Where the picture stops working: TypeScript trusts your function completely. If your check is wrong, TypeScript will believe it anyway.

**Words to know**
- **Type predicate (x is T)**: a return type meaning "if true, x is T".
- **User-defined type guard**: a function with a type predicate.
- **Assertion function (asserts x is T)**: a function that throws unless x is T.
- **Trusted blindly**: TypeScript does not verify the body matches the claim.

## User-defined type guards

A function whose return type is `param is Type` tells the compiler: *when this returns `true`,
treat the argument as `Type`*. The body is **not verified** – a wrong guard is a lie the compiler believes.

```typescript run
type User = { id: number; name: string };

function isUser(v: unknown): v is User {
  return typeof v === "object" && v !== null
    && typeof (v as User).id === "number"
    && typeof (v as User).name === "string";
}

const payload: unknown[] = [{ id: 1, name: "Ada" }, { id: "2", name: "x" }, "junk", { id: 3, name: "Bob" }];

const users = payload.filter(isUser);    // User[] – filter has an overload for predicates
console.log(users.map((u) => u.name).join(","));

// Classic trap: an inline arrow without an annotation is NOT a guard (before TS 5.5)
const alsoUsers = payload.filter((v) => isUser(v));   // TS 5.5+ infers the predicate; earlier: unknown[]
console.log(alsoUsers.length);
```

### `isDefined` – the guard you write in every project

```typescript run
function isDefined<T>(v: T | null | undefined): v is T {
  return v !== null && v !== undefined;
}

const maybe: (string | undefined | null)[] = ["a", undefined, "b", null];
const sure: string[] = maybe.filter(isDefined);
console.log(sure.join(""));
// Without the guard: maybe.filter(Boolean) stays (string | undefined | null)[]
```

## Assertion functions

`asserts cond` and `asserts x is T` narrow in the code **after** the call, because the function
throws otherwise. Perfect for invariants and for validating at the boundary.

```typescript run
function assert(condition: unknown, msg = "Assertion failed"): asserts condition {
  if (!condition) throw new Error(msg);
}

function assertIsString(v: unknown): asserts v is string {
  if (typeof v !== "string") throw new TypeError(`expected string, got ${typeof v}`);
}

function shout(input: unknown): string {
  assertIsString(input);
  return input.toUpperCase();           // input: string from here on
}

console.log(shout("quiet"));
try { shout(7); } catch (e) { console.log((e as Error).message); }

const config: { port?: number } = { port: 8080 };
assert(config.port, "port required");
console.log(config.port + 1);           // narrowed to number
```

> Assertion functions must be declared with an explicit type annotation or as function declarations;
> `const assert = (c: unknown): asserts c => {...}` requires the variable to have an explicit type.

## Exercise: validate records from a boundary

Implement `isProduct` as a type predicate (`id` number, `price` number ≥ 0, `name` non-empty string).
Filter the raw list and print `name:price` for the valid ones.

```typescript exercise id=is-product
type Product = { id: number; name: string; price: number };

function isProduct(v: unknown): v is Product {
  // TODO
  return false;
}

const raw: unknown[] = [
  { id: 1, name: "pen", price: 2 },
  { id: 2, name: "", price: 5 },
  { id: 3, name: "book", price: -1 },
  { id: "4", name: "cup", price: 3 },
  { id: 5, name: "lamp", price: 20 },
  null,
];

for (const p of raw.filter(isProduct)) console.log(`${p.name}:${p.price}`);
```

```text expect id=is-product
pen:2
lamp:20
```

```typescript solution id=is-product
type Product = { id: number; name: string; price: number };

function isProduct(v: unknown): v is Product {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.id === "number"
    && typeof o.name === "string" && o.name.length > 0
    && typeof o.price === "number" && o.price >= 0;
}

const raw: unknown[] = [
  { id: 1, name: "pen", price: 2 },
  { id: 2, name: "", price: 5 },
  { id: 3, name: "book", price: -1 },
  { id: "4", name: "cup", price: 3 },
  { id: 5, name: "lamp", price: 20 },
  null,
];

for (const p of raw.filter(isProduct)) console.log(`${p.name}:${p.price}`);
```

## Exercise: assertion function for env config

Write `assertEnv(env): asserts env is Required<Env>` that throws `missing: KEY1,KEY2` listing every
missing key (sorted). After the call, access the keys without `?`.

```typescript exercise id=assert-env
type Env = { DB_URL?: string; PORT?: string; SECRET?: string };

function assertEnv(env: Env): asserts env is Required<Env> {
  // TODO
}

const good: Env = { DB_URL: "pg://x", PORT: "80", SECRET: "s" };
const bad: Env = { PORT: "80" };

assertEnv(good);
console.log(good.DB_URL.length, good.PORT, good.SECRET);
try { assertEnv(bad); } catch (e) { console.log((e as Error).message); }
```

```text expect id=assert-env
6 80 s
missing: DB_URL,SECRET
```

```typescript solution id=assert-env
type Env = { DB_URL?: string; PORT?: string; SECRET?: string };

function assertEnv(env: Env): asserts env is Required<Env> {
  const keys: (keyof Env)[] = ["DB_URL", "PORT", "SECRET"];
  const missing = keys.filter((k) => env[k] === undefined).sort();
  if (missing.length) throw new Error(`missing: ${missing.join(",")}`);
}

const good: Env = { DB_URL: "pg://x", PORT: "80", SECRET: "s" };
const bad: Env = { PORT: "80" };

assertEnv(good);
console.log(good.DB_URL.length, good.PORT, good.SECRET);
try { assertEnv(bad); } catch (e) { console.log((e as Error).message); }
```

## Interview check

**Q: Does TypeScript check that a type predicate's body is correct?**
> No. `v is T` is trusted. A guard that returns `true` for the wrong shape silently poisons every
> downstream type. Keep guards small, test them, or generate them from a schema library.

**Q: `filter(Boolean)` vs `filter(isDefined)`?**
> `Boolean` has no predicate signature, so the element type is unchanged. A generic `isDefined`
> guard removes `null | undefined` from the result type. (And `Boolean` also removes `0` and `""`.)

**Q: How does an assertion function differ from a predicate?**
> A predicate returns a boolean and narrows inside the `if`. An assertion function returns `void` and
> narrows all subsequent code, because the compiler assumes it throws when the condition is false.

**Q: What changed in TS 5.5 about guards?**
> Inferred type predicates: a function like `x => typeof x === "string"` whose body is a pure
> narrowing expression is automatically typed `x is string`, so `.filter(x => x !== undefined)` narrows.
