---
title: any, unknown, never and void
description: The top and bottom of the type lattice, and why unknown is the safe any.
minutes: 12
objectives:
  - Explain any vs unknown and when each is acceptable
  - Use never for exhaustiveness and impossible states
  - Distinguish void from undefined in return positions
---

## Explain it like I'm 10

Four special types. any means "stop checking this", which is risky. unknown means "this could be anything, so prove what it is before using it", which is safe. never means "this can never happen". void means "this function does not give back anything useful".

Think of parcels. any is a parcel you open and use without looking, hoping it is fine. unknown is a parcel you must scan first before opening. never is a parcel that cannot exist. void is a delivery person who brings nothing back.

Example: data: unknown from a server. data.name is an error until you check that data is an object with a name.

**Words to know**
- **Top type**: a type every value fits into (unknown). any also accepts everything, but it sits outside the picture because it switches checking off.
- **Bottom type (never)**: a type no value fits into.
- **Narrowing**: checking a value so TypeScript knows a more exact type.
- **any**: turns off type checking for that value.
- **void**: the return type for functions whose result should be ignored.
- **Type lattice**: the picture of types arranged from widest to narrowest.

## The type lattice

Think of assignability as a lattice. `unknown` is the **top** (everything is assignable to it),
`never` is the **bottom** (assignable to everything, nothing assignable to it). `any` sits outside:
it is both, and it turns the checker off.

```text
          unknown            <- top: accepts everything, allows nothing until narrowed
     /    |      |     \
 string number object ...
     \    |      |     /
           never             <- bottom: no values; subtype of everything
```

## `any` disables checking; `unknown` demands narrowing

```typescript run
function lengthOfAny(v: any) {
  return v.length;             // compiles; may blow up at runtime
}

function lengthOfUnknown(v: unknown): number {
  // v.length  -> error TS18046: 'v' is of type 'unknown'
  if (typeof v === "string" || Array.isArray(v)) return v.length;
  return 0;
}

console.log(lengthOfUnknown("abc"), lengthOfUnknown([1, 2]), lengthOfUnknown(42));

try {
  console.log(lengthOfAny(42));           // undefined, no error, silent bug
  console.log(lengthOfAny(null));
} catch (e) {
  console.log("crashed:", (e as Error).constructor.name);
}
```

`any` is **contagious**: `const x = anyValue.foo.bar` is `any` all the way down. `noImplicitAny`
only catches *implicit* any (unannotated parameters); explicit `any` still needs lint rules
(`@typescript-eslint/no-explicit-any`).

## `never`

`never` is the type of expressions that never produce a value: a function that always throws,
an infinite loop, or a variable after all cases have been narrowed away.

```typescript run
function fail(message: string): never {
  throw new Error(message);
}

type Shape = { kind: "circle"; r: number } | { kind: "square"; s: number };

function area(s: Shape): number {
  switch (s.kind) {
    case "circle": return Math.round(Math.PI * s.r * s.r);
    case "square": return s.s * s.s;
    default: {
      const unreachable: never = s;    // if a new kind is added, this line fails to compile
      return fail(`unhandled ${JSON.stringify(unreachable)}`);
    }
  }
}

console.log(area({ kind: "circle", r: 2 }), area({ kind: "square", s: 3 }));
try {
  area({ kind: "triangle" } as unknown as Shape);  // runtime data can lie
} catch (e) {
  console.log((e as Error).message);
}
```

The `never` assignment is your **exhaustiveness check**. Adding `"triangle"` to `Shape` makes `s`
in the default branch be `{kind:"triangle"}`, which is not assignable to `never` – a compile error
that points to every switch you forgot.

## `void` vs `undefined`

`void` as a return type means "the caller must not rely on the value". A function type returning
`void` can be implemented by a function returning anything – that is why `forEach` callbacks can
return a value without error.

```typescript run
type Callback = () => void;
const cb: Callback = () => 42;         // allowed: return value is ignored by contract
const r = cb();                        // r: void
console.log(r);

function log(msg: string): void { console.log(msg); }
log("side effects only");
```

## Exercise: narrow `unknown` from a JSON boundary

`parseAge(raw)` receives an unknown value from `JSON.parse`. Return the age as a number when `raw` is
an object with a numeric `age` property, otherwise return `-1`. No casts to `any`.

```typescript exercise id=parse-age
function parseAge(raw: unknown): number {
  // TODO: typeof raw === "object" && raw !== null && "age" in raw && typeof raw.age === "number"
  return -1;
}

console.log(parseAge(JSON.parse('{"age": 31}')));
console.log(parseAge(JSON.parse('{"age": "31"}')));
console.log(parseAge(JSON.parse('null')));
console.log(parseAge(JSON.parse('[1]')));
```

```text expect id=parse-age
31
-1
-1
-1
```

```typescript solution id=parse-age
function parseAge(raw: unknown): number {
  if (typeof raw === "object" && raw !== null && "age" in raw && typeof (raw as { age: unknown }).age === "number") {
    return (raw as { age: number }).age;
  }
  return -1;
}

console.log(parseAge(JSON.parse('{"age": 31}')));
console.log(parseAge(JSON.parse('{"age": "31"}')));
console.log(parseAge(JSON.parse('null')));
console.log(parseAge(JSON.parse('[1]')));
```

## Exercise: exhaustive `never` guard

Add the missing `"yearly"` case and make the `default` branch assign to `never` and throw with the
message `unhandled: <value>`. The last call uses bad runtime data and must be caught.

```typescript exercise id=exhaustive
type Plan = "monthly" | "yearly" | "lifetime";

function price(p: Plan): number {
  switch (p) {
    case "monthly": return 10;
    case "lifetime": return 300;
    // TODO: add yearly (100) and an exhaustive default that throws `unhandled: ${p}`
  }
  return 0;
}

for (const p of ["monthly", "yearly", "lifetime", "weekly"]) {
  try {
    console.log(price(p as Plan));
  } catch (e) {
    console.log((e as Error).message);
  }
}
```

```text expect id=exhaustive
10
100
300
unhandled: weekly
```

```typescript solution id=exhaustive
type Plan = "monthly" | "yearly" | "lifetime";

function price(p: Plan): number {
  switch (p) {
    case "monthly": return 10;
    case "yearly": return 100;
    case "lifetime": return 300;
    default: {
      const x: never = p;
      throw new Error(`unhandled: ${x}`);
    }
  }
}

for (const p of ["monthly", "yearly", "lifetime", "weekly"]) {
  try {
    console.log(price(p as Plan));
  } catch (e) {
    console.log((e as Error).message);
  }
}
```

## Interview check

**Q: `any` vs `unknown`?**
> Both accept any value. `any` also lets you do anything with it (checker off, contagious).
> `unknown` lets you do nothing until you narrow with `typeof`, `instanceof`, `in`, or a guard.
> Default to `unknown` for untrusted input (`catch (e)`, `JSON.parse`, third-party events).

**Q: Give two real uses of `never`.**
> Exhaustiveness checks in `switch`/if-else chains (`const x: never = value`), and the return type
> of functions that always throw (`assertNever`, `fail`). It is also what unions collapse to when
> you `Exclude` every member, and the identity element in distributive conditional types.

**Q: Why can `() => number` be assigned to `() => void`?**
> `void` return in a function *type* means the result is ignored, so any return value is tolerated.
> This lets `array.forEach(x => list.push(x))` compile even though `push` returns a number.

**Q: Is `unknown` the same as `{}`?**
> No. `{}` means "any non-nullish value"; `null` and `undefined` are not assignable to it.
> `unknown` includes them. Since TS 4.8, `{}` is how `NonNullable<unknown>` is represented.
