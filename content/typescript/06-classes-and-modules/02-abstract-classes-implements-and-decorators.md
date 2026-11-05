---
title: Abstract classes, implements and decorators
description: When to use abstract classes vs interfaces, what implements really checks, and how decorators are typed.
minutes: 13
objectives:
  - Write abstract classes with abstract members
  - Explain that implements checks shape but adds nothing
  - Read and type TC39 (TS 5) decorators vs legacy experimentalDecorators
---

## Explain it like I'm 10

An abstract class is a half-finished blueprint: it can share real code but leaves some methods for child classes to fill in, and you cannot create one directly. implements is a promise that a class has the shape of an interface; TypeScript checks it but copies nothing over. Decorators are labels you put on classes or methods to wrap or record extra behaviour.

Think of a colouring book. The abstract class is a page with some parts coloured and some left blank for you. implements is a teacher checking your page has every required part coloured. A decorator is a sticker that adds a sparkle to whatever you put it on.

Example: abstract class Shape has an abstract area(). Circle extends Shape and must write area(), or it will not compile.

**Words to know**
- **Abstract class**: a base class that cannot be instantiated and may have abstract members.
- **Abstract method**: a method with no body that subclasses must provide.
- **implements**: checks a class matches an interface without inheriting anything.
- **Decorator**: a function applied with @ that wraps or annotates a class or member.

## Abstract classes

An abstract class cannot be instantiated and may declare members that subclasses must implement.
Unlike an interface it can carry **shared implementation** and exists at runtime.

```typescript run
abstract class Repository<T extends { id: number }> {
  protected items = new Map<number, T>();
  abstract validate(item: T): string | null;

  save(item: T): string {
    const err = this.validate(item);
    if (err) return `rejected: ${err}`;
    this.items.set(item.id, item);
    return `saved ${item.id}`;
  }
}

type User = { id: number; email: string };
class UserRepo extends Repository<User> {
  validate(u: User) { return u.email.includes("@") ? null : "bad email"; }
}

const repo = new UserRepo();
console.log(repo.save({ id: 1, email: "a@b.c" }));
console.log(repo.save({ id: 2, email: "nope" }));
// new Repository();  // error TS2511: Cannot create an instance of an abstract class
```

## `implements` checks, it does not inherit

```typescript run
interface Serializable { serialize(): string }
interface Named { readonly name: string }

class Tag implements Serializable, Named {
  constructor(readonly name: string) {}
  serialize() { return `#${this.name}`; }
}

// implements gives NO contextual types to parameters:
interface Handler { handle(input: string): number }
class LenHandler implements Handler {
  handle(input: string) { return input.length; }   // must annotate `input` yourself
}

console.log(new Tag("ts").serialize(), new LenHandler().handle("hello"));
```

A class with the right shape is assignable to `Serializable` even without `implements` (structural
typing). `implements` only makes the class author's mistakes appear at the class, not at use sites.

| | interface | abstract class |
|---|---|---|
| Runtime existence | none | a real constructor |
| Shared code | no | yes |
| Multiple | `implements A, B` | `extends` only one |
| `instanceof` | impossible | works |

## Decorators (static code)

TS 5.0+ implements the **TC39 standard** decorators. A method decorator receives the method and a
context object and may return a replacement:

```typescript
function logged<This, Args extends unknown[], R>(
  target: (this: This, ...args: Args) => R,
  context: ClassMethodDecoratorContext<This, (this: This, ...args: Args) => R>,
) {
  const name = String(context.name);
  return function (this: This, ...args: Args): R {
    console.log(`-> ${name}`);
    return target.call(this, ...args);
  };
}

class Api {
  @logged
  fetchUser(id: number) { return { id }; }
}
```

Legacy decorators (`"experimentalDecorators": true`, used by Angular, NestJS, TypeORM) have a
different signature `(target, propertyKey, descriptor)` and work with `emitDecoratorMetadata`.
The two systems are **not** compatible; a library tells you which one it needs.

The runtime of a decorator is just a higher-order function, so here is the same idea without the `@`:

```typescript run
function logged<Args extends unknown[], R>(name: string, fn: (...args: Args) => R) {
  return (...args: Args): R => {
    console.log(`-> ${name}(${args.join(", ")})`);
    return fn(...args);
  };
}
const add = logged("add", (a: number, b: number) => a + b);
console.log(add(2, 3));
```

## Exercise: abstract shapes and exhaustive area

Implement `Circle` (area rounded to 2 decimals using `Math.PI`) and `Rect`, both extending `Shape`.
`total` sums areas.

```typescript exercise id=abstract-shapes
abstract class Shape {
  abstract readonly kind: string;
  abstract area(): number;
  label(): string { return `${this.kind}:${this.area()}`; }
}

// TODO: class Circle extends Shape (constructor(r)), class Rect extends Shape (constructor(w, h))

const shapes: Shape[] = [];  // TODO: [new Circle(1), new Rect(2, 3)]
console.log(shapes.map((s) => s.label()).join(" "));
```

```text expect id=abstract-shapes
circle:3.14 rect:6
```

```typescript solution id=abstract-shapes
abstract class Shape {
  abstract readonly kind: string;
  abstract area(): number;
  label(): string { return `${this.kind}:${this.area()}`; }
}

class Circle extends Shape {
  readonly kind = "circle";
  constructor(private r: number) { super(); }
  area() { return Math.round(Math.PI * this.r * this.r * 100) / 100; }
}

class Rect extends Shape {
  readonly kind = "rect";
  constructor(private w: number, private h: number) { super(); }
  area() { return this.w * this.h; }
}

const shapes: Shape[] = [new Circle(1), new Rect(2, 3)];
console.log(shapes.map((s) => s.label()).join(" "));
```

## Exercise: a typed memoize wrapper

Write `memoize(fn)` preserving the parameter and return types (`Args extends unknown[]`), caching by
`JSON.stringify(args)`. It counts real calls in `calls`.

```typescript exercise id=memoize-wrapper
let calls = 0;
function memoize<Args extends unknown[], R>(fn: (...args: Args) => R): (...args: Args) => R {
  // TODO: cache results
  return fn;
}

const slowSquare = memoize((n: number) => { calls++; return n * n; });
console.log(slowSquare(4), slowSquare(4), slowSquare(5), calls);
```

```text expect id=memoize-wrapper
16 16 25 2
```

```typescript solution id=memoize-wrapper
let calls = 0;
function memoize<Args extends unknown[], R>(fn: (...args: Args) => R): (...args: Args) => R {
  const cache = new Map<string, R>();
  return (...args: Args): R => {
    const key = JSON.stringify(args);
    if (!cache.has(key)) cache.set(key, fn(...args));
    return cache.get(key) as R;
  };
}

const slowSquare = memoize((n: number) => { calls++; return n * n; });
console.log(slowSquare(4), slowSquare(4), slowSquare(5), calls);
```

## Interview check

**Q: Abstract class or interface?**
> Interface for a pure contract (zero runtime cost, multiple implementation). Abstract class when
> subclasses should share code or you need `instanceof`.

**Q: Does `implements` change the class type?**
> No. It is a check only; method parameters are not contextually typed from the interface, and the
> class is still structurally compared everywhere else.

**Q: Standard vs legacy decorators?**
> Standard (TS 5+, no flag) get `(value, context)` and cannot decorate parameters or emit metadata.
> Legacy (`experimentalDecorators`) get `(target, key, descriptor)` and support parameter decorators
> and `emitDecoratorMetadata`, which DI frameworks like NestJS rely on.

**Q: Can an abstract class have a constructor?**
> Yes; subclasses call it with `super()`. You just cannot `new` the abstract class directly. A type
> like `abstract new () => T` describes such constructors.
