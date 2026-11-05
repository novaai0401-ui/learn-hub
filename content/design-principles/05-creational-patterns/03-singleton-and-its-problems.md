---
title: Singleton and why it is often an anti-pattern
description: One instance with a global access point; how to implement it, why it hurts testing and coupling, and what to do instead.
minutes: 13
objectives:
  - Implement singleton in TypeScript and recognise the ES-module singleton
  - List the concrete problems singletons cause
  - Replace a singleton with a single instance injected from the composition root
---

## Explain it like I'm 10

A singleton is a class that allows only one instance and lets anyone grab it from anywhere. It sounds tidy, but it often causes trouble.

**Picture it:** a school with one shared whiteboard that anyone can scribble on from anywhere. It is handy, but when a sum is wrong, nobody knows who wrote it, and in tests you cannot give each pupil a fresh board.

**Tiny example:** a cache singleton. Test A puts "user 1" in it. Test B, run afterwards, finds "user 1" already there and passes or fails depending on order. The fix is to create one cache at app start and pass it to whoever needs it, so tests can pass their own.

**Words to know:**
- **Singleton**: one instance plus a global way to reach it.
- **Global state**: data any code can read and change.
- **Hidden dependency**: code using something it never asked for in its parameters.
- **Test isolation**: each test runs without being affected by others.
- **Composition root**: the one place at app start where objects are created and wired together.
- **Single instance**: having just one object, without global access.

## The pattern

GoF intent: ensure a class has **only one instance** and provide a **global point of access** to it.
The two halves are separable, and the second is the problem.

```typescript run
class Config {
  private static instance: Config | undefined;
  private values = new Map<string, string>();
  private constructor() {}                        // blocks `new Config()` at compile time
  static get(): Config { return (Config.instance ??= new Config()); }
  set(k: string, v: string) { this.values.set(k, v); }
  read(k: string) { return this.values.get(k); }
}

Config.get().set("api", "https://prod");
console.log(Config.get() === Config.get(), Config.get().read("api"));

// The everyday JS singleton: an ES module is evaluated once per module graph,
// so a module-level instance is shared by every importer.
//   export const store = configureStore({ reducer });
```

Caveats on "only one": an ES module singleton is one per **bundle/realm**. Two copies of a package in
`node_modules`, micro-frontends each bundling the library, Jest's module registry reset per test file,
and Next.js dev hot reload can all produce multiple instances. Module Federation's `shared:
{ react: { singleton: true } }` exists precisely to force one React across remotes. In Java, the
classic thread-safe options are an `enum` singleton or the holder-class idiom; double-checked locking
needs `volatile`.

```java
public enum Registry { INSTANCE; public void register(String k) { /* ... */ } }
```

## Why it is often an anti-pattern

1. **Hidden dependencies**: `OrderService` calls `Config.get()` internally; its constructor lies
   about what it needs.
2. **Global mutable state**: tests leak into each other; order-dependent failures.
3. **Hard to substitute**: you cannot pass a fake without module mocking tricks.
4. **Violates SRP**: the class manages its own lifecycle *and* its job.
5. **Concurrency and lifetime**: lazy init races (Java), per-request data accidentally shared across
   users on a Node/SSR server, a classic Next.js data-leak bug.

```typescript run
// Shared mutable singleton on a server: request B sees request A's user.
const requestContext = { user: "" };           // module-level "singleton"
async function handle(user: string, delay: number) {
  requestContext.user = user;
  await new Promise((r) => setTimeout(r, delay));
  return `rendered for ${requestContext.user} (expected ${user})`;
}
const results = await Promise.all([handle("alice", 20), handle("bob", 5)]);
console.log(results.join("\n"));
// Fix in Node: pass context explicitly, or use AsyncLocalStorage per request.
```

## The fix: single instance, not singleton access

Keep "one instance" as a **lifetime decision made at the composition root**, and inject it. DI
containers call this a *singleton scope* (Spring beans are singleton-scoped by default; Angular
`providedIn: 'root'`), which has none of the global-access problems.

```typescript run
interface Clock { now(): number }
class ReportService {
  constructor(private clock: Clock) {}           // dependency is explicit
  stamp() { return `report@${this.clock.now()}`; }
}
// composition root: one instance shared by whoever needs it
const systemClock: Clock = { now: () => 1700000000 };
const a = new ReportService(systemClock), b = new ReportService(systemClock);
console.log(a.stamp(), b.stamp());
// test: inject a different instance, no global reset needed
console.log(new ReportService({ now: () => 0 }).stamp());
```

Legitimate singletons are usually **stateless or immutable** (a logger facade, a pure configuration
object loaded once) or genuinely process-wide resources (a DB connection pool), and even then inject
them.

## Exercise: de-singleton the cache

`PriceService` reaches for a global `Cache.instance`. Refactor so it receives a cache through the
constructor; show two services with separate caches do not interfere, and two sharing one do.

```typescript exercise id=desingleton
class Cache {
  static instance = new Cache();
  private m = new Map<string, number>();
  get(k: string) { return this.m.get(k); }
  set(k: string, v: number) { this.m.set(k, v); }
}

class PriceService {
  // TODO: receive the cache via the constructor instead
  price(sku: string) {
    const hit = Cache.instance.get(sku);
    if (hit !== undefined) return `cached ${hit}`;
    Cache.instance.set(sku, 10);
    return "computed 10";
  }
}

const shared = new Cache();
const s1 = new (PriceService as any)(shared), s2 = new (PriceService as any)(shared), s3 = new (PriceService as any)(new Cache());
console.log(s1.price("A"));
console.log(s2.price("A"));
console.log(s3.price("A"));
```

```text expect id=desingleton
computed 10
cached 10
computed 10
```

```typescript solution id=desingleton
class Cache {
  private m = new Map<string, number>();
  get(k: string) { return this.m.get(k); }
  set(k: string, v: number) { this.m.set(k, v); }
}

class PriceService {
  constructor(private cache: Cache) {}
  price(sku: string) {
    const hit = this.cache.get(sku);
    if (hit !== undefined) return `cached ${hit}`;
    this.cache.set(sku, 10);
    return "computed 10";
  }
}

const shared = new Cache();
const s1 = new PriceService(shared), s2 = new PriceService(shared), s3 = new PriceService(new Cache());
console.log(s1.price("A"));
console.log(s2.price("A"));
console.log(s3.price("A"));
```

## Interview check

**Q: Why is singleton called an anti-pattern?**
> The global access point hides dependencies, introduces global mutable state that leaks between
> tests and requests, makes substitution hard, and mixes lifecycle management with behaviour.

**Q: What should you use instead?**
> Create one instance at the composition root and inject it (singleton *scope* in a DI container).
> You keep one instance without global access.

**Q: Is an ES module export a singleton?**
> Effectively, per module instance: modules are evaluated once per module graph. Duplicate package
> copies, separate micro-frontend bundles, test module registries and hot reload can create more than
> one.

**Q: What is the SSR risk of module-level state?**
> A Node server handles many users in one process; module-level mutable state (a store, a request
> context) is shared across concurrent requests and can leak one user's data to another. Create
> per-request instances or use `AsyncLocalStorage`.

**Q: How do you implement a thread-safe singleton in Java?**
> An `enum` with one constant (serialisation- and reflection-safe), or the initialization-on-demand
> holder idiom. Double-checked locking requires the field to be `volatile` (Java 5+ memory model).
