---
title: Design patterns in JavaScript
description: Module, singleton, factory, observer/pub-sub, strategy and decorator, and where each shows up in front-end code.
minutes: 14
objectives:
  - Implement module, singleton and factory patterns idiomatically in JS
  - Implement observer and pub/sub and contrast them
  - Recognize strategy and decorator in everyday code
---

## Explain it like I'm 10

Design patterns are well-known shapes for solving common problems in code, with names so programmers can talk about them quickly. This lesson covers six: keeping parts private (module), having only one of something (singleton), a function that builds objects (factory), telling listeners when something happens (observer and pub/sub), swappable behaviour (strategy), and wrapping to add features (decorator).

Think of a school. There is only one head teacher (singleton). The canteen makes lunches to order (factory). The school bell tells every class at once (observer). A noticeboard lets anyone post and anyone read without knowing each other (pub/sub). PE can be football or swimming depending on the weather (strategy). A raincoat over your uniform adds a feature without changing the uniform (decorator).

Example: a chat app's message broker. Alice publishes to "news"; Bob and Cara, subscribed to "news", both receive it.

**Words to know**
- **Pattern**: a reusable, named solution shape.
- **Observer**: a subject keeps a list of listeners and calls them directly.
- **Pub/sub**: publishers and subscribers talk through a middle broker and do not know each other.
- **Strategy**: choose an algorithm at runtime from interchangeable options.
- **Decorator**: wrap something to add behaviour without changing it.

## Module pattern

Encapsulate private state in a closure and expose a public API. ESM modules are the modern form (module scope is private, a module is evaluated once).

```js run
const counterModule = (() => {
  let count = 0;                         // private
  const log = [];
  return {
    increment() { log.push(++count); return count; },
    history: () => [...log],
  };
})();
counterModule.increment(); counterModule.increment();
console.log(`${counterModule.history()} ${counterModule.count}`);
```

## Singleton

One shared instance. In JS, an ESM module that exports an instance already is one. A class-based version:

```js run
class Store {
  static #instance;
  static get() { return (Store.#instance ??= new Store()); }
  state = {};
}
console.log(Store.get() === Store.get());
```

> Singletons are global state in disguise: hard to test and reset. Prefer passing dependencies (or React context) and creating the instance once at the composition root.

## Factory

A function that returns objects, hiding which concrete type is created. No `new`, no `this` pitfalls; private state via closures.

```js run
function createNotifier(kind) {
  const base = { send(msg) { return `[${kind}] ${this.format(msg)}`; } };
  const variants = {
    email: { format: m => `Subject: ${m}` },
    sms: { format: m => m.slice(0, 10) },
  };
  if (!variants[kind]) throw new Error(`unknown ${kind}`);
  return Object.assign(Object.create(base), variants[kind]);
}
console.log(createNotifier("email").send("Welcome aboard"));
console.log(createNotifier("sms").send("Your code is 123456"));
```

## Observer vs pub/sub

* **Observer**: the subject keeps a list of observers and notifies them directly (`addEventListener`, RxJS `Subject`, a Redux store's `subscribe`).
* **Pub/sub**: publishers and subscribers know only a **broker** and topic names, not each other (message bus, `postMessage` channels).

```js run
class Subject {
  #observers = new Set();
  subscribe(fn) { this.#observers.add(fn); return () => this.#observers.delete(fn); }
  notify(data) { this.#observers.forEach(fn => fn(data)); }
}
const price = new Subject();
const unsub = price.subscribe(p => console.log(`A sees ${p}`));
price.subscribe(p => console.log(`B sees ${p}`));
price.notify(10);
unsub();
price.notify(11);
```

## Strategy and decorator

* **Strategy**: swap an algorithm via an object/map of functions instead of `if/else` chains (sort comparators, validation rules, pricing).
* **Decorator**: wrap a function or object to add behaviour without changing it (`memoize`, `debounce`, `withAuth(Component)` HOCs, logging wrappers).

```js run
const shipping = { standard: w => 5 + w, express: w => 15 + 2 * w, pickup: () => 0 };
const cost = (method, weight) => (shipping[method] ?? shipping.standard)(weight);
console.log(`${cost("express", 2)} ${cost("unknown", 2)}`);

const withLogging = fn => (...args) => { const r = fn(...args); console.log(`${fn.name}(${args}) = ${r}`); return r; };
const add = (a, b) => a + b;
withLogging(add)(2, 3);
```

## Exercise: pub/sub broker

Implement `createBroker()` with `subscribe(topic, fn)` returning an unsubscribe function, and `publish(topic, data)` returning how many subscribers were notified. Subscribers to `"*"` receive every topic as `fn(data, topic)`.

```js exercise id=pubsub-broker
function createBroker() {
  // TODO
  return { subscribe() { return () => {}; }, publish() { return 0; } };
}
const bus = createBroker();
const off = bus.subscribe("login", u => console.log(`welcome ${u}`));
bus.subscribe("*", (d, t) => console.log(`audit ${t}:${d}`));
console.log(bus.publish("login", "ada"));
off();
console.log(bus.publish("login", "bob"));
console.log(bus.publish("logout", "ada"));
```

```text expect id=pubsub-broker
welcome ada
audit login:ada
2
audit login:bob
1
audit logout:ada
1
```

```js solution id=pubsub-broker
function createBroker() {
  const topics = new Map();
  return {
    subscribe(topic, fn) {
      if (!topics.has(topic)) topics.set(topic, new Set());
      topics.get(topic).add(fn);
      return () => topics.get(topic).delete(fn);
    },
    publish(topic, data) {
      let n = 0;
      for (const fn of topics.get(topic) ?? []) { fn(data, topic); n++; }
      if (topic !== "*") for (const fn of topics.get("*") ?? []) { fn(data, topic); n++; }
      return n;
    },
  };
}
const bus = createBroker();
const off = bus.subscribe("login", u => console.log(`welcome ${u}`));
bus.subscribe("*", (d, t) => console.log(`audit ${t}:${d}`));
console.log(bus.publish("login", "ada"));
off();
console.log(bus.publish("login", "bob"));
console.log(bus.publish("logout", "ada"));
```

## Exercise: lazy singleton factory

Write `singleton(factory)` returning a getter that calls `factory` only on first use and returns the same instance afterwards, plus a `reset()` method on the getter (for tests).

```js exercise id=lazy-singleton
function singleton(factory) {
  // TODO
  const get = () => factory();
  get.reset = () => {};
  return get;
}
let created = 0;
const getDb = singleton(() => ({ id: ++created }));
console.log(`${getDb().id} ${getDb().id} ${getDb() === getDb()}`);
getDb.reset();
console.log(`${getDb().id} ${created}`);
```

```text expect id=lazy-singleton
1 1 true
2 2
```

```js solution id=lazy-singleton
function singleton(factory) {
  let instance, created = false;
  const get = () => {
    if (!created) { instance = factory(); created = true; }
    return instance;
  };
  get.reset = () => { instance = undefined; created = false; };
  return get;
}
let created = 0;
const getDb = singleton(() => ({ id: ++created }));
console.log(`${getDb().id} ${getDb().id} ${getDb() === getDb()}`);
getDb.reset();
console.log(`${getDb().id} ${created}`);
```

## Interview check

**Q: Observer vs pub/sub?**
> In observer, observers register directly with the subject, which calls them. In pub/sub, both sides talk to an intermediary broker via topics, so they are fully decoupled (and possibly across processes).

**Q: How do you implement a singleton in JS, and should you?**
> Export an instance from an ES module, or a class with a static lazily-created instance. Use sparingly: it is global mutable state that complicates tests and SSR (shared across requests on the server!).

**Q: Factory function vs class?**
> Factories need no `new`, can return different types, get real privacy from closures and avoid `this` binding bugs. Classes share methods on the prototype (less memory per instance), support `instanceof` and `#private`.

**Q: Where do you see the decorator pattern in React?**
> Higher-order components (`withRouter`, `connect`), and hooks wrapping behaviour; at function level, `memo`, `debounce`, `throttle` wrappers.
