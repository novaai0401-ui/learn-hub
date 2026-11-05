---
title: Mapped types and key remapping
description: Loop over keys to transform a type; add or strip modifiers; rename keys with `as`; the machinery behind Partial, Readonly and Getters.
minutes: 13
objectives:
  - Write homomorphic mapped types with +/- readonly and ?
  - Remap keys with `as` and template literals
  - Pair a mapped type with the runtime function that fulfils it
---

## Explain it like I'm 10

A mapped type builds a new type by going through each field of an existing type and changing it in the same way. You can make every field optional, every field read-only, remove those settings, or even rename the fields.

Think of a class photo where every kid gets the same hat. You do not draw each hat by hand; you say "for every kid, add a hat".

Example: from { name: string; age: number }, making all fields optional gives { name?: string; age?: number }. Renaming with as can produce { getName: () => string; getAge: () => number }.

**Words to know**
- **Mapped type**: { [K in Keys]: ... }, a type built by looping over keys.
- **Modifier**: readonly or ? on a property.
- **-readonly / -?**: removing those modifiers.
- **Key remapping (as)**: renaming keys while mapping.
- **Partial / Readonly**: built-in mapped types that add ? or readonly.

## The shape of a mapped type

```typescript
type Mapped<T> = { [K in keyof T]: Transform<T[K]> };
```

`[K in keyof T]` iterates every key; the value side can reference `K` and `T[K]`. When the keys come
from `keyof T` directly, the type is **homomorphic**: it preserves `readonly` and `?` modifiers.

```typescript run
type User = { id: number; name: string; email?: string };

type Stringified<T> = { [K in keyof T]: string };    // every value becomes string, ? preserved
type Nullable<T> = { [K in keyof T]: T[K] | null };

const s: Stringified<User> = { id: "1", name: "Ada" };          // email stays optional
const n: Nullable<User> = { id: 1, name: null, email: null };

console.log(JSON.stringify(s), JSON.stringify(n));

// The runtime counterpart – types describe, functions do:
function stringify<T extends object>(obj: T): Stringified<T> {
  const out = {} as Stringified<T>;
  for (const k of Object.keys(obj) as (keyof T)[]) out[k] = String(obj[k]);
  return out;
}
console.log(stringify({ a: 1, b: true }).b.toUpperCase());
```

## Modifiers: `readonly`, `?`, and their `-` forms

```typescript
type Partial<T>  = { [K in keyof T]?: T[K] };          // add ?
type Required<T> = { [K in keyof T]-?: T[K] };         // remove ?
type Readonly<T> = { readonly [K in keyof T]: T[K] };  // add readonly
type Mutable<T>  = { -readonly [K in keyof T]: T[K] }; // remove readonly (not built in)
```

```typescript run
type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const frozen = { a: 1, b: 2 } as const;       // readonly a: 1, readonly b: 2
const copy: Mutable<typeof frozen> = { ...frozen };
copy.a = 10;                                  // ok on the Mutable copy
console.log(copy.a, frozen.a);
```

## Key remapping with `as` (TS 4.1)

```typescript run
type Getters<T> = { [K in keyof T as `get${Capitalize<string & K>}`]: () => T[K] };
type OmitByType<T, U> = { [K in keyof T as T[K] extends U ? never : K]: T[K] };

type Point = { x: number; y: number; label: string };
type PointGetters = Getters<Point>;      // { getX: () => number; getY: () => number; getLabel: () => string }
type NoStrings = OmitByType<Point, string>; // { x: number; y: number }

function withGetters<T extends object>(obj: T): T & Getters<T> {
  const out = { ...obj } as T & Getters<T>;
  for (const k of Object.keys(obj)) {
    const getter = `get${k[0].toUpperCase()}${k.slice(1)}`;
    (out as Record<string, unknown>)[getter] = () => obj[k as keyof T];
  }
  return out;
}

const p = withGetters({ x: 1, y: 2, label: "origin" });
console.log(p.getX(), p.getLabel());
```

Mapping to `never` **drops** a key – that is how filtering mapped types work. Remapped types are
no longer homomorphic over `keyof T` unless you iterate `keyof T` and remap; modifiers are still
preserved in that case.

## Mapped types over unions

`{ [K in "a" | "b"]: number }` builds an object from a literal union – that is `Record`.

```typescript run
type Record2<K extends PropertyKey, V> = { [P in K]: V };
type Flags = Record2<"beta" | "darkMode", boolean>;

const flags: Flags = { beta: true, darkMode: false };
console.log(Object.entries(flags).filter(([, v]) => v).map(([k]) => k).join(","));
```

## Exercise: implement `mapValues` to match its mapped type

`MapValues<T, R>` keeps the keys and sets every value to `R`. Implement `mapValues(obj, fn)`.

```typescript exercise id=map-values
type MapValues<T, R> = { [K in keyof T]: R };

function mapValues<T extends object, R>(obj: T, fn: (value: T[keyof T], key: keyof T) => R): MapValues<T, R> {
  // TODO
  return {} as MapValues<T, R>;
}

const prices = { apple: 1.5, pear: 2.25 };
const cents = mapValues(prices, (v) => Math.round(v * 100));
const labels = mapValues(prices, (v, k) => `${String(k)}:${v}`);
console.log(cents.apple, cents.pear);
console.log(labels.pear);
console.log(Object.keys(cents).join(","));
```

```text expect id=map-values
150 225
pear:2.25
apple,pear
```

```typescript solution id=map-values
type MapValues<T, R> = { [K in keyof T]: R };

function mapValues<T extends object, R>(obj: T, fn: (value: T[keyof T], key: keyof T) => R): MapValues<T, R> {
  const out = {} as MapValues<T, R>;
  for (const k of Object.keys(obj) as (keyof T)[]) out[k] = fn(obj[k], k);
  return out;
}

const prices = { apple: 1.5, pear: 2.25 };
const cents = mapValues(prices, (v) => Math.round(v * 100));
const labels = mapValues(prices, (v, k) => `${String(k)}:${v}`);
console.log(cents.apple, cents.pear);
console.log(labels.pear);
console.log(Object.keys(cents).join(","));
```

## Exercise: event handler map with key remapping

`Handlers<T>` turns `{ click: MouseInfo; key: string }` into `{ onClick: (e: MouseInfo) => void; onKey: (e: string) => void }`.
Implement `bind(handlers, event, payload)` that looks up the `on*` handler for an event name and calls it.

```typescript exercise id=handlers
type Handlers<T> = { [K in keyof T as `on${Capitalize<string & K>}`]: (payload: T[K]) => void };

type Events = { click: { x: number; y: number }; key: string };

const handlers: Handlers<Events> = {
  onClick: (p) => console.log(`click at ${p.x},${p.y}`),
  onKey: (k) => console.log(`key ${k}`),
};

function bind<E extends object, K extends keyof E & string>(h: Handlers<E>, event: K, payload: E[K]): void {
  // TODO: compute the handler name, call it
}

bind<Events, "click">(handlers, "click", { x: 1, y: 2 });
bind<Events, "key">(handlers, "key", "Enter");
```

```text expect id=handlers
click at 1,2
key Enter
```

```typescript solution id=handlers
type Handlers<T> = { [K in keyof T as `on${Capitalize<string & K>}`]: (payload: T[K]) => void };

type Events = { click: { x: number; y: number }; key: string };

const handlers: Handlers<Events> = {
  onClick: (p) => console.log(`click at ${p.x},${p.y}`),
  onKey: (k) => console.log(`key ${k}`),
};

function bind<E extends object, K extends keyof E & string>(h: Handlers<E>, event: K, payload: E[K]): void {
  const name = `on${event[0].toUpperCase()}${event.slice(1)}` as keyof Handlers<E>;
  (h[name] as (p: E[K]) => void)(payload);
}

bind<Events, "click">(handlers, "click", { x: 1, y: 2 });
bind<Events, "key">(handlers, "key", "Enter");
```

## Interview check

**Q: What makes a mapped type homomorphic and why does it matter?**
> Iterating `keyof T` (directly or via a type parameter constrained to keys of `T`). Homomorphic mapped
> types copy `readonly` and `?` from the source, which is why `Partial<Readonly<T>>` stays readonly.

**Q: How do you remove a key in a mapped type?**
> Remap it to `never`: `[K in keyof T as Cond ? never : K]`. Keys mapped to `never` are dropped.

**Q: How does `Readonly` differ from `-readonly`?**
> `readonly [K in keyof T]` adds the modifier; `-readonly` strips it. Same for `?` and `-?`. Only
> mapped types can remove modifiers.

**Q: Is `Record<string, T>` a mapped type?**
> Yes: `{ [P in K]: T }` with `K = string`, which produces an index signature.
