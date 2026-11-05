---
title: "Declaration merging, module augmentation, triple-slash directives and decorator metadata for DI"
description: Which declarations merge, augmenting Express Request and global Window, namespaces today, /// reference directives, and how emitDecoratorMetadata plus reflect-metadata power dependency injection.
minutes: 15
objectives:
  - List which declarations merge (interfaces, namespaces with classes/functions/enums) and which do not
  - Augment a third-party module and the global scope correctly
  - Know when /// <reference types|path|lib> is still needed
  - Explain design:paramtypes and build a tiny DI container
---

## Explain it like I'm 10

Some TypeScript declarations with the same name join into one, which lets you add fields to existing types, even ones from libraries. That is how you add a user field to Express's request, or a new property to the browser's window. The lesson also covers old-style namespaces, special /// comments, and how decorators plus saved type info let frameworks hand objects their dependencies automatically.

Think of a shared class scrapbook. Each pupil adds a page with the same title, and the scrapbook combines them into one chapter.

Example: two interface Box declarations, one with width and one with height, become one Box with both. Dependency injection: a class asks for a Logger in its constructor, and the framework reads saved type info to create and pass one in.

**Words to know**
- **Declaration merging**: same-named declarations combining.
- **Module augmentation**: adding types to an existing module.
- **Namespace**: an older TypeScript way to group names.
- **Triple-slash directive**: a /// comment telling the compiler about dependencies.
- **emitDecoratorMetadata / reflect-metadata**: saving and reading parameter types at runtime.
- **Dependency injection (DI)**: a framework supplying a class with the objects it needs.

## Declaration merging

TypeScript merges several declarations with the same name into one entity:

| Merges | Result |
|---|---|
| interface + interface | members combined; later overloads of a method come **first** |
| namespace + namespace | exports combined |
| namespace + class / function / enum | adds static-like members to it |
| `type` alias + anything | **does not merge**: duplicate identifier error |
| class + class | error |

```typescript
interface Box { width: number }
interface Box { height: number }
const b: Box = { width: 1, height: 2 };        // both members required

function format(n: number) { return n.toFixed(format.digits); }
namespace format { export let digits = 2; }      // function + namespace: format.digits
```

Interface merging is why libraries use `interface` for extensible shapes (Express `Request`, styled-components `DefaultTheme`, Vue `ComponentCustomProperties`) and why "interface or type?" has a real answer: use `interface` when consumers must be able to extend it.

## Module augmentation

To add to a type from another module, write `declare module "name"` **inside a module** (a file with at least one `import` or `export`), otherwise you would be declaring a new ambient module instead of augmenting:

```typescript
// src/types/express.d.ts
import "express-serve-static-core";
declare module "express-serve-static-core" {
  interface Request { user?: { id: string; roles: string[] } }
}
```

(Express's `Request` is declared in `express-serve-static-core`, which is why augmenting `"express"` sometimes appears to do nothing.)

Global augmentation from a module:

```typescript
export {};
declare global {
  interface Window { __APP_CONFIG__: { apiUrl: string } }
  var __DEV__: boolean;                // `var`, not let/const, to create a globalThis property
}
```

Augmentation can only add or overload members; it cannot replace a property's existing type.

## Namespaces today

`namespace X { ... }` (formerly "internal modules") compiles to an IIFE that populates an object. In modern code, ES modules replace them. They survive in three places: `.d.ts` files describing global libraries (`declare namespace google.maps`), function/class + namespace merging for attached members, and grouping types (`namespace API { export type User = ... }`). With `isolatedModules` or `verbatimModuleSyntax`, non-`declare` namespaces are restricted, and Babel/Sucrase/esbuild support only some forms, another reason to avoid them in app code.

## Triple-slash directives

Single-line comments at the very top of a file, before any code:

| Directive | Purpose | Still needed? |
|---|---|---|
| `/// <reference types="vite/client" />` | pull in an `@types`-style package's globals | yes: in `.d.ts` files and when `compilerOptions.types` restricts auto-inclusion (e.g. `vite-env.d.ts`) |
| `/// <reference path="./globals.d.ts" />` | include another file | rarely: prefer `include` in tsconfig; used in hand-written `.d.ts` bundles |
| `/// <reference lib="dom" />` | add a built-in lib | for a single file (e.g. a worker needing `webworker`) when tsconfig `lib` differs |
| `/// <amd-module />` | AMD naming | legacy |

Rule of thumb: in application code use tsconfig (`include`, `types`, `lib`); in declaration files you publish, use `/// <reference types>` so consumers get the dependency, never `path` to files outside your package.

## Decorator metadata and dependency injection

Angular, NestJS, TypeORM and InversifyJS read **constructor parameter types at runtime** to inject dependencies. Types are erased, so how?

With `experimentalDecorators` and `emitDecoratorMetadata`, the compiler emits, for any decorated class, calls like:

```typescript
// what tsc emits for: @Injectable() class UserService { constructor(private repo: UserRepo, private log: Logger) {} }
UserService = __decorate([
  Injectable(),
  __metadata("design:paramtypes", [UserRepo, Logger]),
], UserService);
```

`reflect-metadata` polyfills `Reflect.defineMetadata` / `Reflect.getMetadata`, and the container calls `Reflect.getMetadata("design:paramtypes", UserService)` to get `[UserRepo, Logger]`, then resolves each recursively. Caveats:

* Only works for **classes**: interfaces and type aliases emit `Object`, which is why Angular uses `InjectionToken` and Nest uses `@Inject("TOKEN")`.
* `import type` of a class used as a parameter type breaks it (nothing to reference at runtime).
* esbuild, SWC (unless configured) and Sucrase do not emit `design:*` metadata.
* TC39 standard decorators (TS 5.0 without `experimentalDecorators`) do **not** support parameter decorators or `emitDecoratorMetadata`; they have a separate `context.metadata` object (`Symbol.metadata`, TS 5.2).

Since this runtime does not emit metadata, the exercise registers `paramtypes` explicitly, exactly what the compiler would have emitted.

```typescript run
const metadata = new WeakMap<object, Map<string, unknown>>();
const Reflect2 = {
  defineMetadata(key: string, value: unknown, target: object) {
    if (!metadata.has(target)) metadata.set(target, new Map());
    metadata.get(target)!.set(key, value);
  },
  getMetadata(key: string, target: object) { return metadata.get(target)?.get(key); },
};
class Logger {}
class UserService { constructor(public log: Logger) {} }
Reflect2.defineMetadata("design:paramtypes", [Logger], UserService);   // what tsc would emit
const deps = Reflect2.getMetadata("design:paramtypes", UserService) as Function[];
console.log(deps.map(d => d.name).join(","));
```

```typescript exercise id=tiny-di
// Build a Container:
// - register(Class, deps) stores the constructor param types (simulating design:paramtypes)
// - registerValue(token, value) binds a string token (for interfaces, like InjectionToken)
// - resolve(tokenOrClass) builds the instance, resolving deps recursively, as a singleton
// - a cycle throws Error("circular dependency: A -> B -> A")
type Token = Function | string;
class Container {
  private deps = new Map<Token, Token[]>();
  private instances = new Map<Token, unknown>();
  register(cls: Function, deps: Token[] = []) { this.deps.set(cls, deps); return this; }
  registerValue(token: string, value: unknown) { this.instances.set(token, value); return this; }
  resolve<T>(token: Token): T {
    // TODO
    return undefined as T;
  }
}

class Config { constructor(public url: string) {} }
class Http { constructor(public config: { url: string }) {} get(p: string) { return `GET ${this.config.url}${p}`; } }
class UserRepo { constructor(public http: Http) {} find(id: number) { return this.http.get(`/users/${id}`); } }
class UserService { constructor(public repo: UserRepo, public http: Http) {} }

const c = new Container()
  .registerValue("CONFIG", { url: "https://api.example" })
  .register(Http, ["CONFIG"])
  .register(UserRepo, [Http])
  .register(UserService, [UserRepo, Http]);
const svc = c.resolve<UserService>(UserService);
console.log(svc.repo.find(7));
console.log(`singleton http: ${svc.http === svc.repo.http}`);

class A { constructor(_b: unknown) {} }
class B { constructor(_a: unknown) {} }
c.register(A, [B]).register(B, [A]);
try { c.resolve(A); } catch (e) { console.log((e as Error).message); }
```

```text expect id=tiny-di
GET https://api.example/users/7
singleton http: true
circular dependency: A -> B -> A
```

```typescript solution id=tiny-di
type Token = Function | string;
class Container {
  private deps = new Map<Token, Token[]>();
  private instances = new Map<Token, unknown>();
  register(cls: Function, deps: Token[] = []) { this.deps.set(cls, deps); return this; }
  registerValue(token: string, value: unknown) { this.instances.set(token, value); return this; }
  resolve<T>(token: Token, stack: Token[] = []): T {
    if (this.instances.has(token)) return this.instances.get(token) as T;
    const name = (t: Token) => (typeof t === "string" ? t : t.name);
    if (stack.includes(token)) throw new Error(`circular dependency: ${[...stack, token].map(name).join(" -> ")}`);
    if (typeof token === "string" || !this.deps.has(token)) throw new Error(`no provider for ${name(token)}`);
    const args = this.deps.get(token)!.map(d => this.resolve(d, [...stack, token]));
    const instance = new (token as new (...a: unknown[]) => unknown)(...args);
    this.instances.set(token, instance);
    return instance as T;
  }
}

class Config { constructor(public url: string) {} }
class Http { constructor(public config: { url: string }) {} get(p: string) { return `GET ${this.config.url}${p}`; } }
class UserRepo { constructor(public http: Http) {} find(id: number) { return this.http.get(`/users/${id}`); } }
class UserService { constructor(public repo: UserRepo, public http: Http) {} }

const c = new Container()
  .registerValue("CONFIG", { url: "https://api.example" })
  .register(Http, ["CONFIG"])
  .register(UserRepo, [Http])
  .register(UserService, [UserRepo, Http]);
const svc = c.resolve<UserService>(UserService);
console.log(svc.repo.find(7));
console.log(`singleton http: ${svc.http === svc.repo.http}`);

class A { constructor(_b: unknown) {} }
class B { constructor(_a: unknown) {} }
c.register(A, [B]).register(B, [A]);
try { c.resolve(A); } catch (e) { console.log((e as Error).message); }
```

## Interview check

**Q: What merges and what doesn't?**
> Interfaces merge with interfaces; namespaces merge with namespaces, classes, functions and enums. Type aliases never merge, and two classes cannot merge. That is the practical reason to expose `interface`s for anything consumers must extend.

**Q: How do you add `user` to Express's `Request`?**
> In a module file, `declare module "express-serve-static-core" { interface Request { user?: User } }` (interface merging via module augmentation), and make sure the file is included by tsconfig. Without an import/export it would declare a new ambient module instead.

**Q: When is `/// <reference types="..." />` still the right tool?**
> In `.d.ts` files that depend on another package's global types, and when `compilerOptions.types` limits auto-included `@types` (Vite's `vite/client`). Prefer tsconfig in application code; `/// <reference lib>` for one-off per-file libs such as a worker.

**Q: How does NestJS/Angular know what to inject when types are erased?**
> `emitDecoratorMetadata` makes the compiler emit `design:paramtypes` with the constructor parameter classes for decorated classes; `reflect-metadata` stores it and the injector reads it. Interfaces emit `Object`, so tokens are needed, and toolchains that do not emit metadata (esbuild, Sucrase) break it.

**Q: Do TC39 standard decorators support this?**
> No. Standard decorators (TS 5.0) have no parameter decorators and no `emitDecoratorMetadata`; they expose `context.metadata` instead. Nest and Angular still rely on `experimentalDecorators`.
