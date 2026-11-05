---
title: Function types and parameters
description: Typing parameters and returns, optional and default values, rest parameters, and callback contracts.
minutes: 12
objectives:
  - Write function type expressions and call signatures
  - Use optional, default and rest parameters correctly
  - Explain parameter bivariance pitfalls in callbacks
---

## Explain it like I'm 10

A function type describes what goes into a function and what comes out. You can say inputs are optional, give them defaults, or collect extras into a list. You can also describe a callback: a function you pass to another function.

Think of a vending machine label: "insert coins (number), choose a snack (text), get a snack out". Some buttons are optional, like "add a straw".

Example: greet(name: string, excited?: boolean): string. greet("Ana") is fine; excited is optional. greet(42) is an error.

Where the picture stops working: for callback methods, TypeScript is a bit lenient about parameter types (bivariance) for historical reasons, so some wrong callbacks slip past.

**Words to know**
- **Parameter type**: the type of a function input.
- **Return type**: the type of the function's output.
- **Optional parameter (?)**: an input that may be left out.
- **Default parameter**: an input with a fallback value.
- **Rest parameter**: ...args collecting remaining inputs into an array.
- **Callback**: a function passed to another function to be called later.
- **Bivariance**: allowing a parameter type to be either wider or narrower; looser than strictly safe.

## Three ways to type a function

```typescript run
// 1. Annotate the declaration
function add(a: number, b: number): number {
  return a + b;
}

// 2. Function type expression for a variable
const multiply: (a: number, b: number) => number = (a, b) => a * b; // params inferred contextually

// 3. Call signature inside an object type – lets you attach properties
type Formatter = {
  (value: number): string;
  currency: string;
};
const fmt: Formatter = Object.assign((v: number) => `${v.toFixed(2)} ${fmt.currency}`, { currency: "EUR" });

console.log(add(2, 3), multiply(4, 5), fmt(9.5));
```

**Contextual typing** is why callbacks rarely need annotations: `arr.map(x => ...)` already knows `x`.

## Optional, default and rest parameters

```typescript run
function greet(name: string, greeting = "Hello", punctuation?: string): string {
  // greeting: string (default gives it the type); punctuation: string | undefined
  return `${greeting}, ${name}${punctuation ?? "!"}`;
}

function sum(...nums: number[]): number {
  return nums.reduce((acc, n) => acc + n, 0);
}

// Rest with a tuple type gives named, fixed trailing parameters
function connect(host: string, ...opts: [port: number, secure: boolean]): string {
  const [port, secure] = opts;
  return `${secure ? "https" : "http"}://${host}:${port}`;
}

console.log(greet("Ada"));
console.log(greet("Ada", "Hi", "?"));
console.log(sum(1, 2, 3, 4));
console.log(connect("api.local", 8443, true));
```

Rules worth stating in an interview:

* Optional parameters must come after required ones (use `undefined` in a union otherwise).
* A parameter with a default is optional to callers but **not** `| undefined` inside the body.
* `...rest` must be last and typed as an array or tuple.

## Return types and `undefined` vs `void`

```typescript
function find(id: number): User | undefined { ... }   // may legitimately produce nothing
function log(msg: string): void { ... }               // produces nothing meaningful
```

Prefer explicit return types on exported functions: they prevent accidental widening, speed up
incremental checking, and make errors appear inside the function rather than at 40 call sites.

## Callback parameter bivariance

With `strictFunctionTypes`, function *parameters* are checked **contravariantly** – a callback that
accepts a narrower type cannot be passed where a wider one is expected. The check is relaxed
(bivariant) for **method** syntax, which is why `Array<T>` methods interoperate with subtypes.

```typescript run
type Animal = { name: string };
type Dog = Animal & { bark(): string };

const handleAnimal = (a: Animal) => `handled ${a.name}`;
const handleDog = (d: Dog) => d.bark();

let onEvent: (a: Animal) => string;
onEvent = handleAnimal;         // ok
// onEvent = handleDog;         // error TS2322 under strictFunctionTypes: Animal lacks bark()

// Runtime shows why: a Dog handler given a plain Animal would crash
const dog: Dog = { name: "Rex", bark: () => "woof" };
console.log(onEvent(dog));
try {
  (handleDog as unknown as (a: Animal) => string)({ name: "cat" });
} catch (e) {
  console.log("crashed:", (e as Error).constructor.name);
}
```

## Exercise: a flexible `pluck`

Implement `pluck(items, key, fallback?)` that returns the `key` of each item, substituting `fallback`
(default `"n/a"`) when the value is `undefined`.

```typescript exercise id=pluck
type Row = { id: number; name?: string };

function pluck(items: Row[], key: "id" | "name", fallback: string | number = "n/a"): (string | number)[] {
  // TODO
  return [];
}

const rows: Row[] = [{ id: 1, name: "a" }, { id: 2 }, { id: 3, name: "c" }];
console.log(pluck(rows, "name").join(","));
console.log(pluck(rows, "name", "-").join(","));
console.log(pluck(rows, "id").join(","));
```

```text expect id=pluck
a,n/a,c
a,-,c
1,2,3
```

```typescript solution id=pluck
type Row = { id: number; name?: string };

function pluck(items: Row[], key: "id" | "name", fallback: string | number = "n/a"): (string | number)[] {
  return items.map((r) => r[key] ?? fallback);
}

const rows: Row[] = [{ id: 1, name: "a" }, { id: 2 }, { id: 3, name: "c" }];
console.log(pluck(rows, "name").join(","));
console.log(pluck(rows, "name", "-").join(","));
console.log(pluck(rows, "id").join(","));
```

## Exercise: rest tuple parameters

Write `route(method, ...parts)` where `parts` is typed as the tuple `[path: string, version?: number]`.
Output `METHOD /vN/path`, defaulting version to 1.

```typescript exercise id=route
function route(method: "GET" | "POST", ...parts: [path: string, version?: number]): string {
  // TODO
  return "";
}

console.log(route("GET", "users"));
console.log(route("POST", "orders", 2));
```

```text expect id=route
GET /v1/users
POST /v2/orders
```

```typescript solution id=route
function route(method: "GET" | "POST", ...parts: [path: string, version?: number]): string {
  const [path, version = 1] = parts;
  return `${method} /v${version}/${path}`;
}

console.log(route("GET", "users"));
console.log(route("POST", "orders", 2));
```

## Interview check

**Q: How does TypeScript know the type of `x` in `[1,2].map(x => x * 2)`?**
> Contextual typing: the expected parameter type from `map`'s signature flows into the arrow
> function, so `x: number` without annotation.

**Q: What is the type of a parameter with a default value inside the function body?**
> The non-undefined type. `greeting = "Hello"` is `string` inside, optional for callers.

**Q: What does `strictFunctionTypes` change?**
> Function parameters are compared contravariantly for function-type properties and standalone
> functions, so you cannot pass a handler for a subtype where a handler for the supertype is expected.
> Methods declared with method syntax stay bivariant for compatibility.

**Q: Why annotate return types on exported functions?**
> Stable public contract, prevents accidental type widening or leaking of implementation types,
> faster incremental type checking, and errors are reported at the definition rather than at callers.
