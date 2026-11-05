---
title: Variance intuition
description: Why Dog[] is assignable to Animal[] (and why that is unsound), why callbacks flip the direction, and the in/out annotations of TS 4.7.
minutes: 12
objectives:
  - Explain covariance, contravariance, bivariance and invariance with TypeScript examples
  - Predict assignability of arrays, readonly arrays and function types
  - Use `in`/`out` variance annotations on type parameters
---

## Explain it like I'm 10

Variance is about when a container of one type can be used where a container of a related type is expected. A box of dogs can be used where a box of animals is expected if you only read from it. But if someone could put a cat into your "box of animals", it was unsafe to hand over a box of dogs. With functions, the direction flips for inputs.

Think of a vet who treats any animal versus a vet who treats only dogs. If you need someone to treat your dog, the any-animal vet is fine. If you need someone for any animal, the dog-only vet is not.

Example: a function that accepts Animal can be used where one accepting Dog is needed, not the other way round.

Where the picture stops working: TypeScript lets arrays go the risky way (Dog[] as Animal[]) for convenience, which is technically unsound.

**Words to know**
- **Covariant**: subtype relation goes the same direction (outputs, reading).
- **Contravariant**: the relation flips (inputs, parameters).
- **Invariant**: must be exactly the same type.
- **Soundness**: the guarantee that type-correct code never has type errors at runtime.
- **in / out annotations**: markers declaring a type parameter's variance.

## The vocabulary

Given `Dog` is a subtype of `Animal`:

| Variance | `F<Dog>` vs `F<Animal>` | TypeScript examples |
|---|---|---|
| **Covariant** | `F<Dog>` assignable to `F<Animal>` | return types, `readonly T[]`, `Promise<T>`, properties (read) |
| **Contravariant** | `F<Animal>` assignable to `F<Dog>` | function *parameters* under `strictFunctionTypes` |
| **Bivariant** | both directions allowed | method parameters (method shorthand), `any` |
| **Invariant** | neither | `T` used both as input and output in the same signature |

```typescript run
type Animal = { name: string };
type Dog = Animal & { bark: () => string };

const dogs: Dog[] = [{ name: "Rex", bark: () => "woof" }];
const animals: Animal[] = dogs;          // allowed: arrays are treated covariantly...
animals.push({ name: "Tom" });           // ...which is UNSOUND: a cat sneaks into dogs

try {
  for (const d of dogs) console.log(d.bark());
} catch (e) {
  console.log("runtime crash:", (e as Error).constructor.name);
}
```

TypeScript accepts mutable array covariance deliberately (pragmatism over soundness – method
parameters are bivariant). `readonly Dog[]` → `readonly Animal[]` is fully sound because nothing
can be written.

## Functions flip the direction

```typescript run
type Animal = { name: string };
type Dog = Animal & { bark: () => string };

type Handler<T> = (value: T) => void;

const animalHandler: Handler<Animal> = (a) => console.log("animal", a.name);
const dogHandler: Handler<Dog> = (d) => console.log("dog", d.bark());

let needsDogHandler: Handler<Dog> = animalHandler;  // ok: anything that handles any Animal handles a Dog
needsDogHandler({ name: "Rex", bark: () => "woof" });

// let needsAnimalHandler: Handler<Animal> = dogHandler;
// error TS2322 under strictFunctionTypes: Animal has no bark

// Return position is covariant:
type Producer<T> = () => T;
const makeDog: Producer<Dog> = () => ({ name: "Rex", bark: () => "woof" });
const makeAnimal: Producer<Animal> = makeDog;   // ok
console.log(makeAnimal().name);
```

Rule of thumb: **outputs are covariant, inputs are contravariant**. A type parameter used in both
positions (like `T` in `{ get(): T; set(v: T): void }`) is invariant.

## Variance annotations (`in` / `out`, TS 4.7)

They document intent and speed up checking of large recursive types; they do not change the
underlying rules, but the compiler errors if your usage contradicts the annotation.

```typescript
interface Producer<out T> { produce(): T }          // covariant only
interface Consumer<in T> { consume(value: T): void } // contravariant only
interface State<in out T> { get(): T; set(v: T): void } // invariant
```

## Exercise: readonly makes covariance safe

Write `names(list: readonly Animal[])` so that `Dog[]` and `Cat[]` can both be passed without copying.
Then show that the function cannot have mutated the input by printing the dog list's length.

```typescript exercise id=readonly-cov
type Animal = { name: string };
type Dog = Animal & { bark: () => string };
type Cat = Animal & { meow: () => string };

// TODO: accept any readonly list of animals
function names(list: Animal[]): string {
  return list.map((a) => a.name).join(",");
}

const dogs: Dog[] = [{ name: "Rex", bark: () => "woof" }, { name: "Fido", bark: () => "arf" }];
const cats: readonly Cat[] = [{ name: "Tom", meow: () => "meow" }];

console.log(names(dogs));
console.log(names(cats));   // readonly Cat[] is NOT assignable to mutable Animal[] – fix the signature
console.log(dogs.length);
```

```text expect id=readonly-cov
Rex,Fido
Tom
2
```

```typescript solution id=readonly-cov
type Animal = { name: string };
type Dog = Animal & { bark: () => string };
type Cat = Animal & { meow: () => string };

function names(list: readonly Animal[]): string {
  return list.map((a) => a.name).join(",");
}

const dogs: Dog[] = [{ name: "Rex", bark: () => "woof" }, { name: "Fido", bark: () => "arf" }];
const cats: readonly Cat[] = [{ name: "Tom", meow: () => "meow" }];

console.log(names(dogs));
console.log(names(cats));
console.log(dogs.length);
```

## Exercise: a contravariant validator registry

`register(validator: (v: Dog) => boolean)` should accept a validator written for `Animal` (wider input).
Implement `validateAll(dogs)` that runs every validator and prints the count of dogs passing all.

```typescript exercise id=contra
type Animal = { name: string };
type Dog = Animal & { age: number };

const validators: Array<(d: Dog) => boolean> = [];
function register(v: (d: Dog) => boolean) { validators.push(v); }

const hasName = (a: Animal) => a.name.length > 0;   // Animal validator – usable for Dogs
const isAdult = (d: Dog) => d.age >= 2;

register(hasName);
register(isAdult);

function validateAll(dogs: Dog[]): number {
  // TODO: count dogs for which every validator returns true
  return 0;
}

console.log(validateAll([{ name: "Rex", age: 3 }, { name: "", age: 5 }, { name: "Pup", age: 1 }]));
```

```text expect id=contra
1
```

```typescript solution id=contra
type Animal = { name: string };
type Dog = Animal & { age: number };

const validators: Array<(d: Dog) => boolean> = [];
function register(v: (d: Dog) => boolean) { validators.push(v); }

const hasName = (a: Animal) => a.name.length > 0;
const isAdult = (d: Dog) => d.age >= 2;

register(hasName);
register(isAdult);

function validateAll(dogs: Dog[]): number {
  return dogs.filter((d) => validators.every((v) => v(d))).length;
}

console.log(validateAll([{ name: "Rex", age: 3 }, { name: "", age: 5 }, { name: "Pup", age: 1 }]));
```

## Interview check

**Q: Is `Dog[]` assignable to `Animal[]`? Is it sound?**
> Assignable yes; sound no – you can push a non-Dog through the `Animal[]` alias. TypeScript accepts
> it for ergonomics (method parameters are bivariant). `readonly Dog[]` to `readonly Animal[]` is sound.

**Q: Why can a `(a: Animal) => void` be used where `(d: Dog) => void` is expected but not vice versa?**
> Parameters are contravariant: the callee will be given a Dog, and a function that handles any
> Animal handles a Dog. A Dog-only handler would read `bark` on a plain Animal.

**Q: What does `strictFunctionTypes` NOT cover?**
> Parameters declared with *method* syntax (`on(cb: ...): void` inside an interface) stay bivariant so
> that `Array<Dog>` remains assignable to `Array<Animal>`.

**Q: What are `in`/`out` annotations for?**
> Explicit variance on type parameters (TS 4.7). They let the checker short-circuit comparisons on
> deep recursive types and error if the parameter is used in a position contradicting the annotation.
