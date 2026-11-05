---
title: "Generic inference pitfalls, NoInfer, branded types and typed builders"
description: How TypeScript picks inference candidates, blocking an inference site with NoInfer, const type parameters, nominal-style branded types, and fluent builders that accumulate state in a generic.
minutes: 15
objectives:
  - Predict which argument TypeScript infers a type parameter from, and block a site with NoInfer<T>
  - Use const type parameters to keep literal types
  - Create branded (nominal) types with smart constructors
  - Write a fluent builder whose type tracks which fields have been set
---

## Explain it like I'm 10

When TypeScript fills in a generic placeholder, it looks at every place the placeholder appears and picks a type from them. Sometimes you want one place to not count; NoInfer says "do not learn from here". Branded types stop look-alike types from mixing. Typed builders let a chain of calls keep track of what has been set so far.

Think of a teacher guessing a class's favourite fruit from votes. NoInfer is telling one student "your answer does not count, just check it matches". A builder is a sandwich order card that ticks each step, so the "done" button only works once bread and filling are ticked.

Example: createFSM(["idle", "loading"], "done") quietly adds "done" to the allowed states, because both arguments count as votes. Wrap the second parameter in NoInfer and "done" becomes an error instead.

**Words to know**
- **Inference site**: a place where TypeScript can learn a type parameter.
- **Candidate**: a possible type collected from an inference site.
- **NoInfer**: a utility that blocks inference from a position.
- **const type parameter**: asks TypeScript to infer exact literal types.
- **Branded type**: a type with a hidden marker so it is not interchangeable.
- **Fluent builder**: an object whose methods return it, allowing chained calls.

> Reminder: this track's runtime strips types without checking them. Type errors are shown in static snippets with comments; runnable cells check behavior with `console.log`.

## Inference sites and candidates

For `function f<T>(a: T, b: T)`, both `a` and `b` are **inference sites**. TypeScript collects a candidate from each and picks a best common type, or reports an error:

```typescript
function pick<T>(a: T, b: T): T { return a; }
pick(1, 2);            // T = number (literals widened, no const context)
pick("a", 1);          // error: Argument of type 'number' is not assignable to 'string'
                       // (first candidate wins when no common supertype is found)
```

The common pitfall is a parameter that should be **checked against** `T`, not **contribute to** `T`:

```typescript
function createFSM<S extends string>(states: S[], initial: S) { /* ... */ }
createFSM(["idle", "loading"], "done");   // NO error: S inferred as "idle" | "loading" | "done"
```

### NoInfer<T> (TS 5.4)

`NoInfer<T>` evaluates to `T` but marks that position as not an inference site:

```typescript
function createFSM<S extends string>(states: S[], initial: NoInfer<S>) { /* ... */ }
createFSM(["idle", "loading"], "done");
//                              ~~~~~~ error: '"done"' is not assignable to '"idle" | "loading"'
```

Before 5.4 the trick was a second type parameter: `<S extends string, I extends S>(states: S[], initial: I)`, or `initial: S & {}`, which lowers inference priority.

### const type parameters (TS 5.0)

```typescript
function routes<const T extends readonly string[]>(paths: T): T { return paths; }
const r = routes(["/", "/users"]);   // readonly ["/", "/users"] instead of string[]
```

Without `const`, callers had to write `as const` at every call site.

Other inference rules worth knowing: inference is **left to right** across arguments for context-sensitive functions (so put the data before the callback: `map(items, x => ...)`); the contextual type of the call (`const n: number[] = make()`) is also an inference source, but a lower-priority one than the arguments; and explicitly passing one type argument disables inference for all the others (no partial inference, a long-requested feature).

```typescript run
function createFSM<S extends string>(states: S[], initial: S) {
  let current: S = initial;
  if (!states.includes(initial)) throw new Error(`invalid initial state: ${initial}`);
  return {
    get state() { return current; },
    go(next: S) { if (!states.includes(next)) throw new Error(`invalid: ${next}`); current = next; return this; },
  };
}
// The type system would accept "done" here without NoInfer; the runtime guard catches it.
try { createFSM(["idle", "loading"], "done" as any); } catch (e) { console.log((e as Error).message); }
console.log(createFSM(["idle", "loading"], "idle").go("loading").state);
```

## Branded types

TypeScript is structural: `type UserId = string` and `type OrderId = string` are interchangeable, so a `UserId` can be passed where an `OrderId` is expected. A **brand** adds a phantom property that only exists in the type system:

```typescript
declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

type UserId = Brand<string, "UserId">;
type OrderId = Brand<string, "OrderId">;
type Cents = Brand<number, "Cents">;

function getOrder(id: OrderId) { /* ... */ }
const u = "u_1" as UserId;
getOrder(u);            // error: UserId is not assignable to OrderId
getOrder("o_1");        // error: plain string is not assignable either
```

The only way to obtain a branded value is a **smart constructor** that validates and then casts. That moves validation to the boundary and makes "already validated" visible in signatures (`Email`, `NonEmptyString`, `PositiveInt`, `Sanitized<Html>`). Brands cost nothing at runtime: the value is still a plain string or number.

```typescript exercise id=branded
type Brand<T, B extends string> = T & { readonly __brand: B };
type Email = Brand<string, "Email">;
type Cents = Brand<number, "Cents">;

// TODO: implement smart constructors that validate and brand, or return null.
// - toEmail: trims and lowercases; valid if it matches /^[^@\s]+@[^@\s]+\.[^@\s]+$/
// - toCents: accepts a dollar amount, valid if finite and >= 0, rounds to integer cents
function toEmail(raw: string): Email | null {
  return raw as Email;
}
function toCents(dollars: number): Cents | null {
  return dollars as Cents;
}
function addCents(a: Cents, b: Cents): Cents { return (a + b) as Cents; }

console.log(toEmail("  Ada@Example.COM "));
console.log(toEmail("not-an-email"));
const a = toCents(19.99), b = toCents(0.015);
console.log(a, b, toCents(-1), toCents(Infinity));
if (a !== null && b !== null) console.log(addCents(a, b));
```

```text expect id=branded
ada@example.com
null
1999 2 null null
2001
```

```typescript solution id=branded
type Brand<T, B extends string> = T & { readonly __brand: B };
type Email = Brand<string, "Email">;
type Cents = Brand<number, "Cents">;

function toEmail(raw: string): Email | null {
  const v = raw.trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? (v as Email) : null;
}
function toCents(dollars: number): Cents | null {
  if (!Number.isFinite(dollars) || dollars < 0) return null;
  return Math.round(dollars * 100) as Cents;
}
function addCents(a: Cents, b: Cents): Cents { return (a + b) as Cents; }

console.log(toEmail("  Ada@Example.COM "));
console.log(toEmail("not-an-email"));
const a = toCents(19.99), b = toCents(0.015);
console.log(a, b, toCents(-1), toCents(Infinity));
if (a !== null && b !== null) console.log(addCents(a, b));
```

## Typed builders: accumulating state in a generic

A fluent builder can record which keys have been set in a type parameter, so `build()` is only callable once required fields are present:

```typescript
type Req = { url: string; method: "GET" | "POST" };

class RequestBuilder<Set extends Partial<Req> = {}> {
  private constructor(private readonly data: Set) {}
  static create() { return new RequestBuilder({}); }

  url<U extends string>(url: U) {
    return new RequestBuilder({ ...this.data, url });             // RequestBuilder<Set & { url: U }>
  }
  method<M extends Req["method"]>(method: M) {
    return new RequestBuilder({ ...this.data, method });
  }
  build(this: RequestBuilder<Req>): Req { return this.data as Req; }   // `this` parameter gates the call
}

RequestBuilder.create().url("/a").build();
//                               ~~~~~ error: 'method' is missing
RequestBuilder.create().url("/a").method("POST").build();   // OK
```

Two techniques are doing the work: each step returns a **new** builder type (`Set & { key: V }`), and `build` declares a `this` parameter so it is only callable on a builder whose state satisfies `Req`. The same idea powers typed query builders (Kysely, Drizzle) and tRPC procedure chains.

Overloads vs generics for API design: use **generics** when the output type is a function of the input type (`get<K extends keyof T>(k: K): T[K]`); use **overloads** when there are a few unrelated call shapes (`createElement("div")` vs `createElement(Component)`). Prefer union parameters over overloads when the return type does not change.

```typescript exercise id=typed-builder
type Req = { url: string; method: "GET" | "POST"; headers: Record<string, string> };

// TODO: make the builder immutable (each step returns a NEW builder) and make build()
// throw Error("missing: <comma-separated keys>") listing required keys (url, method) not set.
// headers is optional and defaults to {}. header(k, v) adds one header.
class RequestBuilder {
  constructor(private data: Partial<Req> = {}) {}
  url(url: string) { this.data.url = url; return this; }
  method(method: Req["method"]) { this.data.method = method; return this; }
  header(k: string, v: string) { this.data.headers = { ...this.data.headers, [k]: v }; return this; }
  build(): Req { return this.data as Req; }
}

const base = new RequestBuilder().url("/users");
const get = base.method("GET");
const post = base.method("POST").header("content-type", "json");
console.log(JSON.stringify(get.build()));
console.log(JSON.stringify(post.build()));
try { new RequestBuilder().header("a", "b").build(); } catch (e) { console.log((e as Error).message); }
```

```text expect id=typed-builder
{"url":"/users","method":"GET","headers":{}}
{"url":"/users","method":"POST","headers":{"content-type":"json"}}
missing: url, method
```

```typescript solution id=typed-builder
type Req = { url: string; method: "GET" | "POST"; headers: Record<string, string> };

class RequestBuilder {
  constructor(private readonly data: Partial<Req> = {}) {}
  private with(patch: Partial<Req>) { return new RequestBuilder({ ...this.data, ...patch }); }
  url(url: string) { return this.with({ url }); }
  method(method: Req["method"]) { return this.with({ method }); }
  header(k: string, v: string) { return this.with({ headers: { ...this.data.headers, [k]: v } }); }
  build(): Req {
    const missing = (["url", "method"] as const).filter(k => this.data[k] === undefined);
    if (missing.length) throw new Error(`missing: ${missing.join(", ")}`);
    return { url: this.data.url!, method: this.data.method!, headers: this.data.headers ?? {} };
  }
}

const base = new RequestBuilder().url("/users");
const get = base.method("GET");
const post = base.method("POST").header("content-type", "json");
console.log(JSON.stringify(get.build()));
console.log(JSON.stringify(post.build()));
try { new RequestBuilder().header("a", "b").build(); } catch (e) { console.log((e as Error).message); }
```

## Interview check

**Q: A generic `createFSM(states, initial)` accepts an initial state not in `states`. Why, and how do you fix it?**
> Both parameters are inference sites, so the bad literal widens `S` to include it. Wrap the second in `NoInfer<S>` (TS 5.4+), or use a second parameter `I extends S`.

**Q: What do const type parameters do?**
> `<const T>` infers the argument as if written with `as const`: literal types and readonly tuples instead of widened `string[]`. It only affects literals written at the call site.

**Q: How do you get nominal typing in a structural type system?**
> Branded types: intersect with a phantom property (`T & { readonly [brand]: "UserId" }`), produce values only through validating smart constructors, and accept the brand in signatures. Zero runtime cost. Private class fields (`#x`) also make classes effectively nominal.

**Q: How would you make `build()` uncallable until required fields are set?**
> Track set keys in a generic (each method returns `Builder<S & { key: V }>`) and give `build` a `this: Builder<Required>` parameter, or make `build` exist only on a conditional type. Runtime validation is still needed for untyped callers.

**Q: Overloads or generics?**
> Generics when the result is derived from the input type; overloads for a handful of distinct signatures with different return types; a union parameter when the return type is the same. Overloads are resolved top to bottom and the implementation signature is not callable.
