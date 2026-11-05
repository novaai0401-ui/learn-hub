---
title: Observer and mediator
description: Observer broadcasts changes to subscribers without knowing them; mediator centralises many-to-many collaboration; both need careful lifecycle handling.
minutes: 15
objectives:
  - Build a typed event emitter with unsubscribe
  - Explain observer pitfalls (leaks, ordering, re-entrancy)
  - Use a mediator to remove many-to-many coupling
---

## Explain it like I'm 10

Observer lets something announce changes to anyone who signed up, without knowing who they are. Mediator puts one coordinator in the middle so many parts talk through it instead of all to each other.

**Picture it:** observer: a YouTube channel. You subscribe, and when a new video comes out you are told. The channel does not know you personally. Mediator: an air traffic controller. Planes do not radio each other; they all talk to the tower.

**Tiny example:** a "login" event with two subscribers: an audit log and a welcome message. If one of them throws an error, the other should still get told, so each call is protected. A checkout mediator is the tower: when the country changes, it updates the tax rate and resets shipping, so the fields never talk to each other directly. A listener that forgets to unsubscribe keeps the page alive in memory, a common leak.

**Words to know:**
- **Observer / subscriber**: something that wants to be told about changes.
- **Subject / publisher**: the thing that announces changes.
- **Subscribe / unsubscribe**: sign up / stop listening.
- **once**: a listener that removes itself after one call.
- **Error isolation**: one failing listener does not stop others.
- **Mediator**: a central object that coordinates many others.
- **Memory leak**: memory that is never freed because something still points to it.

## Observer

Intent: define a one-to-many dependency so that when the **subject** changes, all **observers** are
notified. Push model (send the data) or pull model (send a signal, observers read). Everywhere in
front-end work: DOM `addEventListener`, Node `EventEmitter`, RxJS, Redux `store.subscribe`,
`useSyncExternalStore`, MobX, signals.

```typescript run
type Events = { login: { user: string }; logout: { user: string; reason: string } };

class Emitter<E extends Record<string, unknown>> {
  private handlers: { [K in keyof E]?: Set<(p: E[K]) => void> } = {};
  on<K extends keyof E>(type: K, fn: (p: E[K]) => void): () => void {
    (this.handlers[type] ??= new Set()).add(fn);
    return () => this.handlers[type]!.delete(fn);          // return the unsubscribe
  }
  emit<K extends keyof E>(type: K, payload: E[K]) {
    for (const fn of [...(this.handlers[type] ?? [])]) fn(payload);   // copy: safe if a handler unsubscribes
  }
}

const bus = new Emitter<Events>();
const off = bus.on("login", ({ user }) => console.log("audit:", user));
bus.on("login", ({ user }) => console.log("welcome", user));
bus.on("logout", ({ user, reason }) => console.log(user, "left:", reason));
bus.emit("login", { user: "ada" });
off();
bus.emit("login", { user: "bo" });
bus.emit("logout", { user: "bo", reason: "timeout" });
```

### Pitfalls interviewers probe

| Pitfall | Symptom | Mitigation |
|---|---|---|
| **Lapsed listener** | Memory leak; handlers fire for unmounted components | Always return/call unsubscribe; `useEffect` cleanup; `AbortController` signal with `addEventListener` |
| Mutation during iteration | Skipped or doubled handlers | Iterate a copy |
| Re-entrancy | Handler emits, causing cascades or infinite loops | Queue events; guard |
| Ordering assumptions | Fragile hidden coupling | Do not depend on subscriber order |
| One handler throws | Others never run | Isolate each call (try/catch) or report asynchronously |
| Tearing in React 18 | UI shows mixed versions of an external store | `useSyncExternalStore` |

```typescript run
// React-style store subscription: the shape useSyncExternalStore expects
function createStore<S>(initial: S) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => state,
    subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); },
    set(next: S) { if (Object.is(next, state)) return; state = next; listeners.forEach((l) => l()); },
  };
}
const store = createStore({ count: 0 });
const unsub = store.subscribe(() => console.log("render with", store.getSnapshot().count));
store.set({ count: 1 });
store.set(store.getSnapshot());   // same reference: no notification
unsub();
store.set({ count: 2 });          // unsubscribed: silent
console.log("final", store.getSnapshot().count);
```

Observer vs **pub/sub**: in observer, subjects hold their observers directly (same process, often
synchronous). Pub/sub adds a broker/topic between them, so publishers and subscribers do not know
each other (Kafka, Redis pub/sub, a global event bus).

## Mediator

When many components talk to many others, connections grow as n². A mediator becomes the hub;
colleagues know only the mediator. Examples: a form controller coordinating fields, an air-traffic
tower, a chat room, a Redux store/saga orchestrating cross-feature reactions, a micro-frontend shell.

```typescript run
class CheckoutMediator {
  state = { country: "US", shipping: "", taxRate: 0.07, payEnabled: false };   // consistent with the US rule below
  notify(sender: string, value: string) {
    if (sender === "country") {
      this.state.country = value;
      this.state.taxRate = value === "DE" ? 0.19 : 0.07;
      this.state.shipping = "";                         // country change resets shipping choice
    }
    if (sender === "shipping") this.state.shipping = value;
    this.state.payEnabled = this.state.shipping !== "";
    return { ...this.state };
  }
}
const m = new CheckoutMediator();
console.log(m.notify("shipping", "express"));
console.log(m.notify("country", "DE"));
```

Risk: the mediator grows into a god object. Keep one per use case.

## Exercise: once and error isolation

Extend the emitter: add `once(type, fn)` (auto-unsubscribes after the first call) and make `emit`
continue calling the remaining handlers when one throws, collecting messages in `errors`.

```typescript exercise id=emitter-once
class Emitter {
  private handlers = new Map<string, Set<(p: unknown) => void>>();
  errors: string[] = [];
  on(t: string, fn: (p: unknown) => void) {
    if (!this.handlers.has(t)) this.handlers.set(t, new Set());
    this.handlers.get(t)!.add(fn);
    return () => this.handlers.get(t)!.delete(fn);
  }
  once(t: string, fn: (p: unknown) => void) {
    return this.on(t, fn); // TODO: only once
  }
  emit(t: string, p: unknown) {
    for (const fn of [...(this.handlers.get(t) ?? [])]) fn(p); // TODO: isolate failures
  }
}

const e = new Emitter();
e.once("ping", (p) => console.log("once got", p));
e.on("ping", () => { throw new Error("boom"); });
e.on("ping", (p) => console.log("always got", p));
e.emit("ping", 1);
e.emit("ping", 2);
console.log(e.errors);
```

```text expect id=emitter-once
once got 1
always got 1
always got 2
[
  "boom",
  "boom"
]
```

```typescript solution id=emitter-once
class Emitter {
  private handlers = new Map<string, Set<(p: unknown) => void>>();
  errors: string[] = [];
  on(t: string, fn: (p: unknown) => void) {
    if (!this.handlers.has(t)) this.handlers.set(t, new Set());
    this.handlers.get(t)!.add(fn);
    return () => this.handlers.get(t)!.delete(fn);
  }
  once(t: string, fn: (p: unknown) => void) {
    const off = this.on(t, (p) => { off(); fn(p); });
    return off;
  }
  emit(t: string, p: unknown) {
    for (const fn of [...(this.handlers.get(t) ?? [])]) {
      try { fn(p); } catch (err) { this.errors.push((err as Error).message); }
    }
  }
}

const e = new Emitter();
e.once("ping", (p) => console.log("once got", p));
e.on("ping", () => { throw new Error("boom"); });
e.on("ping", (p) => console.log("always got", p));
e.emit("ping", 1);
e.emit("ping", 2);
console.log(e.errors);
```

## Interview check

**Q: What is the most common bug with the observer pattern?**
> The lapsed listener: subscriptions never removed, keeping objects alive and firing handlers for
> unmounted components. Always return and call an unsubscribe (or use an `AbortSignal`).

**Q: Observer vs pub/sub?**
> Observer: subjects know and call their observers directly, usually in process and synchronously.
> Pub/sub: a broker or topic decouples publishers from subscribers entirely, often across processes.

**Q: Why should emit iterate over a copy of the listener set?**
> Handlers may unsubscribe or subscribe during dispatch; mutating the collection while iterating can
> skip or repeat handlers.

**Q: What is `useSyncExternalStore` for?**
> Subscribing React 18+ components to an external observable store (`subscribe`, `getSnapshot`) without
> tearing under concurrent rendering.

**Q: Mediator vs observer?**
> Observer broadcasts one-to-many without the subject knowing what observers do. Mediator encapsulates
> how a set of colleagues interact, holding the coordination logic itself; it often uses observer
> internally.
