---
title: Enums, literal types and as const
description: Three ways to model a fixed set of values, and why most teams now prefer unions and as const.
minutes: 12
objectives:
  - Use string, numeric and (conceptually) const enums
  - Model fixed value sets with literal unions
  - Use as const to derive types from runtime data
---

## Explain it like I'm 10

Often a value may only be one of a few fixed choices, like "small", "medium" or "large". TypeScript gives three ways to say that: list the exact allowed values as types, use an enum (a named set of options), or write the data once and let TypeScript read the choices from it.

Think of a drinks machine with three buttons. You cannot order a "huge" drink because there is no button for it.

Example: type Size = "small" | "medium" | "large". Writing size = "huge" is an error. With const sizes = ["small", "medium", "large"] as const, TypeScript treats those exact words as the allowed set.

**Words to know**
- **Literal type**: a type that is exactly one value, like "small" or 3.
- **Union**: a choice between several types, written with |.
- **Enum**: a TypeScript feature naming a set of constant values; it also creates real JavaScript code.
- **as const**: tells TypeScript to keep exact values and make them readonly.
- **Widening**: TypeScript turning "small" into the general type string unless told not to.

## Literal types

A literal type is a single value: `"GET"`, `200`, `true`. Unions of literals model closed sets:

```typescript run
type Method = "GET" | "POST" | "PUT" | "DELETE";

function isSafe(m: Method): boolean {
  return m === "GET";
}

console.log(isSafe("GET"), isSafe("POST"));
// isSafe("PATCH"); // error TS2345: '"PATCH"' is not assignable to parameter of type 'Method'
```

## Enums

`enum` is one of the few TypeScript features that **emits runtime code**: an object with
forward and (for numeric enums) reverse mappings.

```typescript run
enum Direction { Up, Down, Left, Right }          // numeric, 0-based
enum Status { Active = "active", Archived = "archived" } // string enum

console.log(Direction.Up, Direction[2]);          // 0  "Left" – reverse mapping
console.log(Status.Active, JSON.stringify(Status));

const d: Direction = Direction.Down;
console.log(d === 1);
```

Caveats interviewers raise:

* `const enum` is inlined and emits nothing, but breaks with `isolatedModules`/Babel/Sucrase unless
  `preserveConstEnums`. Most monorepos ban it.
* Numeric enums accepted arbitrary numbers before TS 5.0 and have reverse-mapping keys that pollute
  `Object.keys`.
* String enums are **nominal**: `"active"` is not assignable to `Status`; you must write `Status.Active`.

## `as const`: derive the type from the data

The modern replacement for most enums. One source of truth at runtime *and* in the type system.

```typescript run
const ROLES = ["admin", "editor", "viewer"] as const;
type Role = (typeof ROLES)[number];              // "admin" | "editor" | "viewer"

const PERMS = {
  admin: 3,
  editor: 2,
  viewer: 1,
} as const;
type PermLevel = (typeof PERMS)[keyof typeof PERMS]; // 3 | 2 | 1

function canEdit(role: Role): boolean {
  return PERMS[role] >= 2;
}

console.log(ROLES.includes("admin" as Role), canEdit("viewer"), canEdit("editor"));
```

`as const` makes every property `readonly`, keeps literal types, and turns array literals into
readonly tuples. It is purely a type-level assertion – nothing is emitted.

## Exercise: enum reverse mapping

Print each numeric enum member as `name=value`, iterating only the **names** (skip the reverse keys).

```typescript exercise id=enum-iter
enum Level { Debug = 10, Info = 20, Warn = 30 }

// TODO: iterate Object.keys(Level), keep only non-numeric keys, print `${name}=${value}`
for (const key of Object.keys(Level)) {
  console.log(key);
}
```

```text expect id=enum-iter
Debug=10
Info=20
Warn=30
```

```typescript solution id=enum-iter
enum Level { Debug = 10, Info = 20, Warn = 30 }

for (const key of Object.keys(Level)) {
  if (Number.isNaN(Number(key))) {
    console.log(`${key}=${Level[key as keyof typeof Level]}`);
  }
}
```

## Exercise: validate at the boundary with `as const`

Write `parseRole(input: string): Role | null` that returns the role when it is in `ROLES` and `null`
otherwise. The check must be a real runtime check (not a cast).

```typescript exercise id=parse-role
const ROLES = ["admin", "editor", "viewer"] as const;
type Role = (typeof ROLES)[number];

function parseRole(input: string): Role | null {
  // TODO
  return null;
}

console.log(parseRole("admin"));
console.log(parseRole("root"));
console.log(parseRole("viewer"));
```

```text expect id=parse-role
admin
null
viewer
```

```typescript solution id=parse-role
const ROLES = ["admin", "editor", "viewer"] as const;
type Role = (typeof ROLES)[number];

function parseRole(input: string): Role | null {
  return (ROLES as readonly string[]).includes(input) ? (input as Role) : null;
}

console.log(parseRole("admin"));
console.log(parseRole("root"));
console.log(parseRole("viewer"));
```

## Interview check

**Q: Enum vs union of string literals – which do you choose and why?**
> Unions (often derived via `as const`) by default: zero runtime cost, structural (plain strings
> flow in from JSON), tree-shakeable, work with every transpiler. Enums when you need a runtime
> object with reverse mapping or an opaque nominal set.

**Q: What does `const enum` do and when does it break?**
> Members are inlined at use sites and no object is emitted. Single-file transpilers (Babel, esbuild
> with `isolatedModules`, Sucrase) cannot see the enum definition in another file, so it fails.

**Q: What does `as const` change?**
> Literal types are preserved instead of widened, object properties become `readonly`, array literals
> become readonly tuples. Nothing changes at runtime.

**Q: Why is `"active"` not assignable to a string enum `Status`?**
> String enums are nominal in TypeScript – an intentional exception to structural typing so the
> enum can act as an opaque brand.
