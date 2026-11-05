---
title: The module pattern and dependency injection in TypeScript
description: From the IIFE module pattern to ES modules, then DI by hand, with typed tokens, and via React context, and when a container is worth it.
minutes: 15
objectives:
  - Explain the revealing module pattern and what ES modules replaced
  - Wire an app at a composition root with manual DI
  - Build a small typed DI container and compare it with React context
---

## Explain it like I'm 10

The module pattern keeps some code private and shares only what others need. Dependency injection means handing a piece of code the things it depends on, instead of it fetching them itself.

**Picture it:** a module is a shop with a counter: you buy through the counter, you do not wander into the stockroom. Dependency injection is a chef who is handed ingredients rather than running out to buy them; in a practice kitchen you can hand over plastic food for testing.

**Tiny example:** `makeGreeter({ clock, users })` is handed a clock and a user lookup instead of reading the real time and calling a global. In a test you pass a fake clock that says "9 o'clock", and it reliably says "Good morning, Ada". In React, a context can provide an API object to every component below it, and a test can provide a fake one.

A container that wires everything automatically is useful only when the app is big enough to need it.

**Words to know:**
- **Module pattern**: hiding private details and exposing a public part.
- **IIFE**: a function that runs immediately, once used to make private scope.
- **ES modules**: JavaScript's built-in `import` and `export`.
- **Dependency injection (DI)**: passing dependencies in from outside.
- **Token**: a typed key used to look up a dependency.
- **DI container**: a tool that creates and supplies dependencies automatically.

## The module pattern

Before ES modules (ES2015), JavaScript had no module scope. The **module pattern** used an IIFE and a
closure to create private state and return a public API; the **revealing module pattern** defines
everything privately and returns references.

```typescript run
const CounterModule = (function () {
  let count = 0;                           // private
  function increment() { count++; return count; }
  function reset() { count = 0; }
  return { increment, reset, get value() { return count; } };   // revealed API
})();
CounterModule.increment(); CounterModule.increment();
console.log(CounterModule.value, "count" in CounterModule);
```

ES modules give the same encapsulation natively: unexported bindings are private, the module is
evaluated once (a de facto singleton), imports are live read-only bindings, and the static structure
enables tree shaking. The cost of module-level state is the same as singleton's: it is shared and
hard to reset in tests.

## Dependency injection by hand

DI just means **receiving collaborators instead of constructing them**. Constructor injection is the
default; parameter injection suits single functions. Wire everything at one **composition root**.

```typescript run
interface HttpClient { get(url: string): Promise<unknown> }
interface Logger { info(msg: string): void }

class UserApi {
  constructor(private http: HttpClient, private log: Logger) {}
  async name(id: number) {
    const u = (await this.http.get(`/users/${id}`)) as { name: string };
    this.log.info(`fetched user ${id}`);
    return u.name;
  }
}

// composition root (main.ts / app bootstrap): the only place that knows concrete classes
const logs: string[] = [];
const fakeHttp: HttpClient = { get: async (url) => ({ name: url.endsWith("/1") ? "Ada" : "Bo" }) };
const memoryLogger: Logger = { info: (m) => logs.push(m) };
const userApi = new UserApi(fakeHttp, memoryLogger);

console.log(await userApi.name(1), await userApi.name(2), logs);
```

## A tiny typed container

Containers (InversifyJS, tsyringe, NestJS, Angular's injector) map **tokens** to providers and manage
lifetimes. Interfaces vanish at runtime, so TS containers need a runtime token: a class, a string, a
`Symbol`, or (Angular) an `InjectionToken<T>`. Decorator-based containers rely on
`emitDecoratorMetadata` and `reflect-metadata`, which esbuild/SWC/Sucrase-style "type-stripping"
builds do not emit.

```typescript run
class Token<T> { constructor(readonly name: string) {} }   // T is a phantom type for safety
type Provider<T> = { factory: (c: Container) => T; scope: "singleton" | "transient" };

class Container {
  private providers = new Map<Token<any>, Provider<any>>();
  private instances = new Map<Token<any>, unknown>();
  register<T>(t: Token<T>, factory: (c: Container) => T, scope: Provider<T>["scope"] = "singleton") {
    this.providers.set(t, { factory, scope }); return this;
  }
  resolve<T>(t: Token<T>, path: string[] = []): T {
    if (path.includes(t.name)) throw new Error(`cycle: ${[...path, t.name].join(" -> ")}`);
    const p = this.providers.get(t);
    if (!p) throw new Error(`no provider for ${t.name}`);
    if (p.scope === "singleton" && this.instances.has(t)) return this.instances.get(t) as T;
    const child = Object.create(this) as Container;               // carry the resolution path
    child.resolve = (tt, pp = [...path, t.name]) => this.resolve(tt, pp);
    const v = p.factory(child);
    if (p.scope === "singleton") this.instances.set(t, v);
    return v;
  }
}

const CLOCK = new Token<{ now(): number }>("Clock");
const ID = new Token<() => string>("IdGen");
const SVC = new Token<{ create(): string }>("OrderService");

let seq = 0;
const c = new Container()
  .register(CLOCK, () => ({ now: () => 42 }))
  .register(ID, () => () => `id-${++seq}`, "transient")
  .register(SVC, (k) => { const clock = k.resolve(CLOCK), id = k.resolve(ID); return { create: () => `${id()}@${clock.now()}` }; });

console.log(c.resolve(SVC).create(), c.resolve(SVC) === c.resolve(SVC));
const A = new Token<unknown>("A"), B = new Token<unknown>("B");
c.register(A, (k) => k.resolve(B)).register(B, (k) => k.resolve(A));
try { c.resolve(A); } catch (e) { console.log((e as Error).message); }
```

## DI in React

React **context is dependency injection** for the component tree: a provider supplies an
implementation, consumers depend on the interface, and tests or Storybook wrap the tree with fakes.

```tsx
const ApiContext = createContext<Api | null>(null);
export const useApi = () => { const api = useContext(ApiContext); if (!api) throw new Error("ApiProvider missing"); return api; };

// app root
<ApiContext.Provider value={realApi}><App /></ApiContext.Provider>
// test
render(<ApiContext.Provider value={fakeApi}><OrderPage /></ApiContext.Provider>);
```

Keep provider `value`s stable (`useMemo`), because every consumer re-renders when the value's
identity changes. Props are DI too; context is for dependencies needed deep in the tree.

**Container or not?** Manual wiring scales further than people expect and is explicit and type-safe.
A container earns its keep with many services, scoped lifetimes (per request in NestJS), or a
framework that already has one (Angular, Nest, Spring).

## Exercise: function-level DI

`greetUser` calls `Date` and a global `fetchName`. Refactor to `makeGreeter({ clock, users })`
returning `greet(id)`. Morning is hour < 12. Use the provided fakes.

```typescript exercise id=greeter-di
type Deps = { clock: { hour(): number }; users: { name(id: number): string } };

function makeGreeter(deps: Deps) {
  return (id: number): string => ""; // TODO
}

const morning = makeGreeter({ clock: { hour: () => 9 }, users: { name: (id) => (id === 1 ? "Ada" : "Bo") } });
const evening = makeGreeter({ clock: { hour: () => 19 }, users: { name: () => "Cy" } });
console.log(morning(1));
console.log(morning(2));
console.log(evening(3));
```

```text expect id=greeter-di
Good morning, Ada
Good morning, Bo
Good evening, Cy
```

```typescript solution id=greeter-di
type Deps = { clock: { hour(): number }; users: { name(id: number): string } };

function makeGreeter({ clock, users }: Deps) {
  return (id: number): string => `Good ${clock.hour() < 12 ? "morning" : "evening"}, ${users.name(id)}`;
}

const morning = makeGreeter({ clock: { hour: () => 9 }, users: { name: (id) => (id === 1 ? "Ada" : "Bo") } });
const evening = makeGreeter({ clock: { hour: () => 19 }, users: { name: () => "Cy" } });
console.log(morning(1));
console.log(morning(2));
console.log(evening(3));
```

## Interview check

**Q: What is the revealing module pattern and what replaced it?**
> An IIFE whose closure holds private state and returns an object exposing chosen functions. ES modules
> replaced it with native module scope, explicit exports and static analysis for tree shaking.

**Q: Why do TypeScript DI containers need tokens?**
> Interfaces are erased at runtime, so there is nothing to look up. Containers use classes, strings,
> symbols or typed token objects, or decorator metadata emitted by `tsc` with `emitDecoratorMetadata`.

**Q: Is React context a DI mechanism?**
> Yes: providers supply implementations and consumers depend on the contract, which lets tests and
> Storybook inject fakes. Watch value identity, since a new value re-renders all consumers.

**Q: Service locator vs dependency injection?**
> A service locator is pulled from inside a class (`Locator.get(Api)`), hiding the dependency; DI pushes
> dependencies in through the constructor or parameters, so they are visible in the signature. Locator
> is widely considered an anti-pattern for application code.

**Q: When do you need a DI container rather than manual wiring?**
> Many services, multiple lifetimes (singleton, request, transient), plugin discovery, or a framework
> built on one. Otherwise a hand-written composition root is clearer and fully type-checked.
