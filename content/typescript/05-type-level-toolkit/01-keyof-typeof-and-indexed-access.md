---
title: keyof, typeof and indexed access
description: The three operators that let types describe other types and values - the foundation of every utility type.
minutes: 11
objectives:
  - Produce key unions with keyof and value types with T[K]
  - Lift runtime values into the type system with typeof
  - Combine them to type config objects, lookups and derived unions
---

## Explain it like I'm 10

These three tools let types talk about other types and values. keyof gives the list of field names of a type. Indexed access gets the type of one field. typeof, in a type position, copies the type of an existing value.

Think of a toy box with a label on each compartment. keyof reads all the labels. Indexed access asks "what kind of toy goes in the 'cars' compartment?". typeof looks at a real box and makes a matching empty label set.

Example: type User = { name: string; age: number }. keyof User is "name" | "age". User["age"] is number. If const settings = { dark: true }, then typeof settings is { dark: boolean }.

**Words to know**
- **keyof**: the union of a type's property names.
- **Indexed access type (T[K])**: the type of property K in T.
- **typeof (type position)**: the type of a value, used in a type.
- **Utility type**: a reusable type built from these tools, like Pick.

## `keyof` – the union of property names

```typescript run
type User = { id: number; name: string; admin: boolean };
type UserKey = keyof User;                  // "id" | "name" | "admin"

const keys: UserKey[] = ["id", "name", "admin"];
console.log(keys.join(","));

// keyof on index signatures gives string | number (numeric keys are coerced to strings in JS)
type Dict = { [k: string]: number };
type DictKey = keyof Dict;                  // string | number
// keyof any === string | number | symbol
```

> The browser does not type-check: all of these `type` lines are erased. Read them, then confirm
> them in an editor or with `npx tsc --noEmit`.

## Indexed access `T[K]`

```typescript run
type User = { id: number; name: string; roles: { name: string; level: number }[] };

type Id = User["id"];                   // number
type Role = User["roles"][number];      // { name: string; level: number } – index an array type with number
type NameOrId = User["name" | "id"];    // string | number – unions distribute
type AllValues = User[keyof User];      // number | string | Role[]

const roles: Role[] = [{ name: "admin", level: 3 }];
const u: User = { id: 1, name: "Ada", roles };
const v: AllValues = u.id;
console.log(v, roles[0].level);
```

`T[K]` requires `K` to be a valid key; `User["email"]` is an error, not `undefined`.

## `typeof` in type positions

Type-level `typeof` reads the type of a **value**. Combined with `as const` it is how you make one
runtime object the source of truth for a type.

```typescript run
const config = {
  env: "prod",
  retries: 3,
  endpoints: { users: "/users", orders: "/orders" },
} as const;

type Config = typeof config;
type Env = Config["env"];                           // "prod"
type Endpoint = keyof Config["endpoints"];          // "users" | "orders"
type Url = Config["endpoints"][Endpoint];           // "/users" | "/orders"

function url(name: Endpoint): Url {
  return config.endpoints[name];
}
console.log(url("users"), url("orders"));

// typeof on functions gives the full signature
function parse(s: string, radix = 10): number { return parseInt(s, radix); }
type Parse = typeof parse;      // (s: string, radix?: number) => number
const p: Parse = parse;
console.log(p("ff", 16));
```

## Putting them together: a safe `getPath`

```typescript run
function get<T, K1 extends keyof T, K2 extends keyof T[K1]>(obj: T, k1: K1, k2: K2): T[K1][K2] {
  return obj[k1][k2];
}

const settings = { theme: { mode: "dark", scale: 1.25 }, flags: { beta: true } };
console.log(get(settings, "theme", "mode"), get(settings, "flags", "beta"));
// get(settings, "theme", "beta"); // error TS2345: '"beta"' is not assignable to '"mode" | "scale"'
```

## Exercise: type-safe column selection

Implement `select(rows, columns)` where `columns` are `keyof T` and the result contains only those
columns. Print each row as `k=v` pairs joined by `;`.

```typescript exercise id=select
function select<T extends object, K extends keyof T>(rows: T[], columns: K[]): Pick<T, K>[] {
  // TODO
  return rows;
}

const rows = [
  { id: 1, name: "Ann", salary: 100 },
  { id: 2, name: "Bo", salary: 200 },
];
for (const r of select(rows, ["id", "name"])) {
  console.log(Object.entries(r).map(([k, v]) => `${k}=${v}`).join(";"));
}
```

```text expect id=select
id=1;name=Ann
id=2;name=Bo
```

```typescript solution id=select
function select<T extends object, K extends keyof T>(rows: T[], columns: K[]): Pick<T, K>[] {
  return rows.map((row) => {
    const out = {} as Pick<T, K>;
    for (const c of columns) out[c] = row[c];
    return out;
  });
}

const rows = [
  { id: 1, name: "Ann", salary: 100 },
  { id: 2, name: "Bo", salary: 200 },
];
for (const r of select(rows, ["id", "name"])) {
  console.log(Object.entries(r).map(([k, v]) => `${k}=${v}`).join(";"));
}
```

## Exercise: derive a union from an `as const` map

`STATUS` maps codes to labels. Derive `Code = keyof typeof STATUS` and `Label = (typeof STATUS)[Code]`,
then implement `labelFor(code: Code): Label` and `codeFor(label: Label): Code` (reverse lookup).

```typescript exercise id=status-map
const STATUS = { 200: "ok", 404: "not found", 500: "error" } as const;
type Code = keyof typeof STATUS;
type Label = (typeof STATUS)[Code];

function labelFor(code: Code): Label {
  // TODO
  return "ok";
}
function codeFor(label: Label): Code {
  // TODO: find the key whose value equals label
  return 200;
}

console.log(labelFor(404));
console.log(codeFor("error"));
console.log(typeof codeFor("ok"));
```

```text expect id=status-map
not found
500
number
```

```typescript solution id=status-map
const STATUS = { 200: "ok", 404: "not found", 500: "error" } as const;
type Code = keyof typeof STATUS;
type Label = (typeof STATUS)[Code];

function labelFor(code: Code): Label {
  return STATUS[code];
}
function codeFor(label: Label): Code {
  const entry = Object.entries(STATUS).find(([, v]) => v === label)!;
  return Number(entry[0]) as Code;
}

console.log(labelFor(404));
console.log(codeFor("error"));
console.log(typeof codeFor("ok"));
```

## Interview check

**Q: What is `keyof { [k: string]: number }`?**
> `string | number`, because JavaScript coerces numeric keys to strings so numeric indexing is allowed.
> `keyof any` is `string | number | symbol`.

**Q: How do you get the element type of an array type `T`?**
> `T[number]`. For a tuple `[string, number]`, `T[number]` is `string | number`; `T[0]` is `string`.

**Q: Why does `typeof config` need `as const` to be useful?**
> Without it, `env: "prod"` widens to `string` and arrays become `string[]`; `as const` keeps literals
> and readonly tuples so the derived unions are exact.

**Q: What is the difference between the JavaScript `typeof` and the TypeScript `typeof`?**
> Runtime `typeof x` returns one of eight strings. Type-level `typeof x` (only in type positions)
> yields the full static type of the value, including object shapes and function signatures.
