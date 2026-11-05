---
title: Generic interfaces, classes and defaults
description: Parameterise data structures and APIs, give type parameters defaults, and build a typed event emitter.
minutes: 13
objectives:
  - Define generic interfaces, type aliases and classes
  - Use default type parameters for ergonomic APIs
  - Type a key-to-payload event map with generics
---

## Explain it like I'm 10

Not just functions can have type placeholders: interfaces, type aliases and classes can too. That lets you build one container or API shape and reuse it for many types. A placeholder can also have a default type used when you do not give one.

Think of a set of labelled storage boxes: "Box of ___". You make one design, then print "Box of crayons" or "Box of marbles".

Example: class Stack<T> holds items of type T; new Stack<number>() only accepts numbers. A typed event emitter with an event map knows "login" sends a user while "logout" sends nothing.

**Words to know**
- **Generic interface / class**: a shape or class with type parameters.
- **Type parameter default**: a fallback type, like <T = string>.
- **Event map**: a type mapping event names to their payload types.
- **Partial inference**: letting TypeScript guess some type arguments while you write others. It cannot: once you write one, you must write every one that has no default.

## Generic types and classes

```typescript run
interface Result<T, E = Error> {       // E defaults to Error
  ok: boolean;
  value?: T;
  error?: E;
}

class Stack<T> {
  private items: T[] = [];
  push(item: T): this { this.items.push(item); return this; }
  pop(): T | undefined { return this.items.pop(); }
  peek(): T | undefined { return this.items[this.items.length - 1]; }
  get size(): number { return this.items.length; }
}

const s = new Stack<number>().push(1).push(2);
console.log(s.pop(), s.size);

const r: Result<string> = { ok: true, value: "done" };  // E = Error by default
const r2: Result<number, string> = { ok: false, error: "bad input" };
console.log(r.value, r2.error);
```

Generic classes **cannot** have static members that use the class type parameter – statics are
shared across all instantiations.

## Typed event maps

A classic interview build: an emitter where the payload type depends on the event name.

```typescript run
type Events = {
  login: { userId: number };
  logout: undefined;
  error: { code: number; message: string };
};

class Emitter<E extends Record<string, unknown>> {
  private handlers: { [K in keyof E]?: Array<(payload: E[K]) => void> } = {};

  on<K extends keyof E>(event: K, handler: (payload: E[K]) => void): void {
    (this.handlers[event] ??= []).push(handler);
  }
  emit<K extends keyof E>(event: K, payload: E[K]): void {
    for (const h of this.handlers[event] ?? []) h(payload);
  }
}

const bus = new Emitter<Events>();
bus.on("login", (p) => console.log(`login ${p.userId}`));      // p: { userId: number }
bus.on("error", (p) => console.log(`error ${p.code}: ${p.message}`));
bus.emit("login", { userId: 42 });
bus.emit("error", { code: 500, message: "boom" });
// bus.emit("login", { id: 1 });  // error TS2353: 'id' does not exist in type '{ userId: number }'
```

## Defaults and partial inference

Type parameters can default (`<T = string>`) but **cannot be partially inferred**: if you supply one
type argument explicitly you must supply all that have no default. The workaround is currying or a
second generic function.

```typescript run
function createStore<S, A extends { type: string } = { type: string }>(reducer: (s: S, a: A) => S, initial: S) {
  let state = initial;
  return {
    dispatch(a: A) { state = reducer(state, a); },
    get state() { return state; },
  };
}

const store = createStore((s: number, a: { type: "inc" | "dec" }) => (a.type === "inc" ? s + 1 : s - 1), 0);
store.dispatch({ type: "inc" });
store.dispatch({ type: "inc" });
store.dispatch({ type: "dec" });
console.log(store.state);
```

## Exercise: a generic LRU-ish cache

Implement `Cache<K, V>` with `get`, `set` and a `max` size: when exceeded, evict the oldest inserted
key (use `Map` insertion order). Default `V` to `string`.

```typescript exercise id=cache
class Cache<K, V = string> {
  private map = new Map<K, V>();
  constructor(private max: number) {}

  set(key: K, value: V): void {
    // TODO: insert, evict oldest when size > max
  }
  get(key: K): V | undefined {
    return this.map.get(key);
  }
  keys(): K[] { return [...this.map.keys()]; }
}

const c = new Cache<string>(2);
c.set("a", "1");
c.set("b", "2");
c.set("c", "3");
console.log(c.keys().join(","));
console.log(c.get("a") ?? "evicted", c.get("c"));

const n = new Cache<number, number>(1);
n.set(1, 10); n.set(2, 20);
console.log(n.keys().join(","), n.get(2));
```

```text expect id=cache
b,c
evicted 3
2 20
```

```typescript solution id=cache
class Cache<K, V = string> {
  private map = new Map<K, V>();
  constructor(private max: number) {}

  set(key: K, value: V): void {
    this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.max) {
      const oldest = this.map.keys().next().value as K;
      this.map.delete(oldest);
    }
  }
  get(key: K): V | undefined {
    return this.map.get(key);
  }
  keys(): K[] { return [...this.map.keys()]; }
}

const c = new Cache<string>(2);
c.set("a", "1");
c.set("b", "2");
c.set("c", "3");
console.log(c.keys().join(","));
console.log(c.get("a") ?? "evicted", c.get("c"));

const n = new Cache<number, number>(1);
n.set(1, 10); n.set(2, 20);
console.log(n.keys().join(","), n.get(2));
```

## Exercise: typed `once` on the emitter

Add `once(event, handler)` to the emitter: the handler runs for the first emission only. Print how
many times each handler fired.

```typescript exercise id=once
type Events = { tick: number; done: string };

class Emitter<E extends Record<string, unknown>> {
  private handlers: { [K in keyof E]?: Array<(p: E[K]) => void> } = {};
  on<K extends keyof E>(event: K, handler: (p: E[K]) => void): void {
    (this.handlers[event] ??= []).push(handler);
  }
  off<K extends keyof E>(event: K, handler: (p: E[K]) => void): void {
    this.handlers[event] = (this.handlers[event] ?? []).filter((h) => h !== handler);
  }
  emit<K extends keyof E>(event: K, payload: E[K]): void {
    for (const h of [...(this.handlers[event] ?? [])]) h(payload);
  }
  once<K extends keyof E>(event: K, handler: (p: E[K]) => void): void {
    // TODO: wrap handler, call off() after first run
    this.on(event, handler);
  }
}

const bus = new Emitter<Events>();
let always = 0, single = 0;
bus.on("tick", (n) => { always += n; });
bus.once("tick", (n) => { single += n; });
bus.emit("tick", 1);
bus.emit("tick", 2);
bus.emit("tick", 3);
console.log(always, single);
```

```text expect id=once
6 1
```

```typescript solution id=once
type Events = { tick: number; done: string };

class Emitter<E extends Record<string, unknown>> {
  private handlers: { [K in keyof E]?: Array<(p: E[K]) => void> } = {};
  on<K extends keyof E>(event: K, handler: (p: E[K]) => void): void {
    (this.handlers[event] ??= []).push(handler);
  }
  off<K extends keyof E>(event: K, handler: (p: E[K]) => void): void {
    this.handlers[event] = (this.handlers[event] ?? []).filter((h) => h !== handler);
  }
  emit<K extends keyof E>(event: K, payload: E[K]): void {
    for (const h of [...(this.handlers[event] ?? [])]) h(payload);
  }
  once<K extends keyof E>(event: K, handler: (p: E[K]) => void): void {
    const wrapper = (p: E[K]) => {
      this.off(event, wrapper);
      handler(p);
    };
    this.on(event, wrapper);
  }
}

const bus = new Emitter<Events>();
let always = 0, single = 0;
bus.on("tick", (n) => { always += n; });
bus.once("tick", (n) => { single += n; });
bus.emit("tick", 1);
bus.emit("tick", 2);
bus.emit("tick", 3);
console.log(always, single);
```

## Interview check

**Q: Why can a generic class not have `static value: T`?**
> Static members belong to the constructor, which is shared by `Stack<number>` and `Stack<string>`;
> there is no single `T` to refer to.

**Q: How do you make the payload type depend on the event name?**
> An event-map type `E` plus `on<K extends keyof E>(event: K, handler: (p: E[K]) => void)`; the
> indexed access `E[K]` resolves per call.

**Q: Can you provide only some type arguments explicitly?**
> No partial inference: once you write `<A>` every parameter without a default must be given. Use
> defaults or split into curried functions (`createApi<T>()(impl)`).

**Q: Where would you place the type parameter – on the class or on the method?**
> On the class when the type is fixed for the instance's lifetime (`Stack<T>`); on the method when
> it varies per call (`on<K>`). Putting a per-call parameter on the class forces one type for all calls.
