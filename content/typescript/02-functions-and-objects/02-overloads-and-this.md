---
title: Overloads and this
description: Multiple call signatures with one implementation, when to prefer unions or generics, and typing this.
minutes: 12
objectives:
  - Declare and implement function overloads
  - Choose between overloads, unions and conditional types
  - Type the this parameter and avoid losing it
---

## Explain it like I'm 10

Sometimes one function behaves differently depending on what you give it. Overloads let you write several "if you give me this, you get that" signatures, followed by one real body. TypeScript also lets you say what this must be inside a function.

Think of a ticket machine. Insert a coin and you get a single ticket; insert a card and you get a return ticket. The machine is one box, but the instruction sticker lists both ways to use it.

Example: parse(input: string): string[] and parse(input: number): number[]. Calling parse("a,b,c") is known to return a list of text, and parse(123) a list of numbers, so the caller never has to check which one came back. Often a union or a generic is simpler than overloads, and the lesson shows when.

**Words to know**
- **Overload**: one of several call signatures declared for the same function.
- **Implementation signature**: the single real function body, not visible to callers.
- **Call signature**: the inputs and output shape for one way of calling.
- **this parameter**: a fake first parameter that types what this must be; it is erased.
- **Generic**: a function with a type placeholder filled in at each call.

## Overloads

An overload list is a set of **public signatures** followed by one **implementation signature** that
is invisible to callers. The implementation must be compatible with every overload.

```typescript run
function parse(input: string): string[];
function parse(input: number): number[];
function parse(input: string | number): string[] | number[] {
  if (typeof input === "string") return input.split(",");
  return String(input).split("").map(Number);
}

const words = parse("a,b,c");   // string[] – no union to narrow at the call site
const digits = parse(123);      // number[]
console.log(words.join("|"));
console.log(digits.reduce((a, b) => a + b, 0));
```

Why not just `(input: string | number): string[] | number[]`? Because the caller would get back the
**union** and have to narrow again. Overloads let the return type depend on the argument type.

### When overloads are the wrong tool

* Only the *number* of arguments varies → use optional parameters.
* The return type is a pure function of the input type → a **generic with a conditional type** is
  often clearer and scales to more cases.
* Each overload has unrelated behaviour → write two functions.

```typescript run
// Conditional-type alternative to the overloads above
type Parsed<T> = T extends string ? string[] : number[];

function parse2<T extends string | number>(input: T): Parsed<T> {
  return (typeof input === "string" ? input.split(",") : String(input).split("").map(Number)) as Parsed<T>;
}

console.log(parse2("x,y").length, parse2(42).length);
```

Note the cast inside `parse2`: TypeScript cannot verify the implementation against an unresolved
conditional type. That is the trade-off; overloads keep the implementation checkable per branch.

## Typing `this`

A `this` parameter is a fake first parameter that only the type system sees. It documents what
`this` must be and lets the compiler reject detached calls.

```typescript run
// A class body is always strict-mode code, so a detached call gets `this === undefined`
// (in sloppy-mode code it would silently get globalThis instead and produce NaN).
class Counter {
  count = 0;
  increment(this: Counter): number { return ++this.count; }
}

const counter = new Counter();
console.log(counter.increment(), counter.increment());

const detached = counter.increment;
// detached();  // error TS2684: The 'this' context of type 'void' is not assignable to method's 'this' of type 'Counter'.
try {
  (detached as unknown as () => number)();
} catch (e) {
  console.log("detached call crashed:", (e as Error).constructor.name);
}

// Arrow functions capture lexical this; they cannot declare a this parameter.
const bound = counter.increment.bind(counter);
console.log(bound());
```

`noImplicitThis` (part of `strict`) errors when `this` is used in a function whose `this` type
cannot be inferred – the classic "`this` is `any`" trap in callbacks.

## Exercise: overloaded `toArray`

`toArray` takes either a single value or an array and always returns an array. Give it two overloads
so that `toArray("a")` is `string[]` and `toArray([1,2])` is `number[]`, and implement it once.

```typescript exercise id=to-array
// TODO: overloads
// function toArray<T>(value: T[]): T[];
// function toArray<T>(value: T): T[];
function toArray(value: unknown): unknown[] {
  // TODO: implement
  return [];
}

console.log(toArray("a").length);
console.log(toArray([1, 2, 3]).length);
console.log(toArray([]).length);
console.log(toArray({ k: 1 }).length);
```

```text expect id=to-array
1
3
0
1
```

```typescript solution id=to-array
function toArray<T>(value: T[]): T[];
function toArray<T>(value: T): T[];
function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value];
}

console.log(toArray("a").length);
console.log(toArray([1, 2, 3]).length);
console.log(toArray([]).length);
console.log(toArray({ k: 1 }).length);
```

## Exercise: `this`-typed event handler

`on(handler)` must call the handler with `this` bound to the emitter. Type the handler's `this` as
`Emitter` and invoke it with `handler.call(this)` so `this.name` is available inside.

```typescript exercise id=this-param
class Emitter {
  constructor(public name: string) {}
  handlers: Array<(this: Emitter) => void> = [];

  on(handler: (this: Emitter) => void) {
    this.handlers.push(handler);
  }

  fire() {
    for (const h of this.handlers) {
      // TODO: call h so that `this` inside h is the emitter
      h.call(undefined as unknown as Emitter);
    }
  }
}

const e = new Emitter("bus");
e.on(function () { console.log(`fired on ${this.name}`); });
e.on(function () { console.log(this.name.toUpperCase()); });
e.fire();
```

```text expect id=this-param
fired on bus
BUS
```

```typescript solution id=this-param
class Emitter {
  constructor(public name: string) {}
  handlers: Array<(this: Emitter) => void> = [];

  on(handler: (this: Emitter) => void) {
    this.handlers.push(handler);
  }

  fire() {
    for (const h of this.handlers) {
      h.call(this);
    }
  }
}

const e = new Emitter("bus");
e.on(function () { console.log(`fired on ${this.name}`); });
e.on(function () { console.log(this.name.toUpperCase()); });
e.fire();
```

## Interview check

**Q: Is the implementation signature of an overloaded function callable?**
> No. Only the overload signatures are visible to callers; the implementation signature must be
> general enough to accept all of them and is checked loosely against them.

**Q: Overloads vs a generic with conditional return type?**
> Overloads: each branch is type-checked against its own signature, great for a few fixed shapes.
> Conditional generic: scales, works in higher-order positions, but the implementation usually needs
> a cast because TS cannot resolve `Parsed<T>` for an unresolved `T`.

**Q: What does a `this` parameter compile to?**
> Nothing. It is erased; it exists only so the checker can verify the call-site receiver.

**Q: Why can an arrow function not have a `this` parameter?**
> Arrows capture `this` lexically from the enclosing scope and cannot be rebound with `call`/`bind`,
> so declaring a receiver type would be meaningless.
