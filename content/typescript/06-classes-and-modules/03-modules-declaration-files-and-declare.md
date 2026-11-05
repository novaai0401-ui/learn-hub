---
title: Modules, declaration files and declare
description: import type, module vs script files, .d.ts files, declare, ambient modules, global augmentation and module augmentation.
minutes: 13
objectives:
  - Use import type and export type to keep imports erasable
  - Write .d.ts declarations for untyped JS and globals
  - Augment third-party modules and the global scope
---

## Explain it like I'm 10

A file with import or export is a module, with its own private space. A file without them is a script whose names are shared globally. Sometimes code exists but TypeScript cannot see its types, like a plain JavaScript library; declaration files and the declare keyword describe those types without providing code.

Think of a museum audio guide. The paintings are already on the wall (the JavaScript). The guide (the declaration file) only describes them; it does not paint anything.

Example: a library "confetti" has no types. A file confetti.d.ts saying declare module "confetti" with a function shape lets you import it safely.

**Words to know**
- **Module file**: a file with import or export, having its own scope.
- **Script file**: a file whose top-level names are global.
- **import type**: an import used only for types, erased from output.
- **declare**: states something exists without providing code.
- **Declaration file (.d.ts)**: a types-only file.
- **Ambient module / global augmentation**: declaring types for a module or adding to global types.

## Module or script?

A file with any top-level `import`/`export` is a **module** with its own scope. Without one it is a
**script** whose declarations leak into the global scope (a classic source of "Cannot redeclare
block-scoped variable"). `export {}` turns a file into a module.

```typescript
// types.ts
export interface User { id: number; name: string }
export type Role = "admin" | "user";

// service.ts
import type { User, Role } from "./types";        // erased entirely
import { type Role as R, createUser } from "./api"; // inline: only Role is erased
```

With `verbatimModuleSyntax` (recommended), imports **without** `type` are kept verbatim, so a type-only
import must be marked or it becomes a runtime import of nothing.

## `declare`: types without implementation

`declare` says "this exists at runtime, trust me". It never emits code.

```typescript run
declare const __APP_VERSION__: string | undefined;     // e.g. injected by a bundler define
declare function legacyTrack(event: string): void;      // provided by a <script> tag

// Guard before use: a declare can lie
const version = typeof __APP_VERSION__ === "undefined" ? "dev" : __APP_VERSION__;
console.log(version);
```

## Declaration files (`.d.ts`)

```typescript
// legacy-math.d.ts  — types for an untyped legacy-math.js
export declare function clamp(n: number, min: number, max: number): number;
export declare const PRECISION: number;

// shims.d.ts — ambient module for non-code imports
declare module "*.svg" {
  const url: string;
  export default url;
}
declare module "untyped-lib";        // shorthand: everything is any

// global.d.ts — augment the global scope from inside a module file
export {};
declare global {
  interface Window { analytics?: { track(e: string): void } }
}

// Module augmentation: add a field to Express's Request
import "express";
declare module "express-serve-static-core" {
  interface Request { userId?: string }
}
```

Augmentation works because **interfaces merge**: two `interface Request` declarations in the same
module scope combine. Type aliases do not merge, which is why libraries expose interfaces for
extension.

Lookup order for `import x from "lib"`: the package's `types`/`exports` field, its bundled `.d.ts`,
then `@types/lib`. `skipLibCheck: true` skips checking all `.d.ts` files (fast, hides conflicts in
dependencies).

## Exercise: declaration merging at runtime

Interfaces merge; the runtime object must satisfy the merged shape. Add the `Plugin` declaration that
adds `version: string`, then build `plugin` so the log prints as expected.

```typescript exercise id=merged-plugin
interface Plugin { name: string }
// TODO: interface Plugin { version: string }

const plugin: Plugin = { name: "auth" } as Plugin; // TODO: real object, no cast
console.log(`${plugin.name}@${plugin.version}`);
```

```text expect id=merged-plugin
auth@1.2.0
```

```typescript solution id=merged-plugin
interface Plugin { name: string }
interface Plugin { version: string }

const plugin: Plugin = { name: "auth", version: "1.2.0" };
console.log(`${plugin.name}@${plugin.version}`);
```

## Exercise: guarding an ambient global

`declare const FEATURE_FLAGS` may be missing at runtime. Implement `flag(name)` returning `false`
when the global is undefined or the flag is absent.

```typescript exercise id=ambient-flags
declare const FEATURE_FLAGS: Record<string, boolean> | undefined;

function flag(name: string): boolean {
  // TODO: must not throw ReferenceError when FEATURE_FLAGS was never defined
  return FEATURE_FLAGS![name];
}

console.log(flag("newCheckout"));
(globalThis as any).FEATURE_FLAGS = { newCheckout: true };
console.log(flag("newCheckout"), flag("other"));
```

```text expect id=ambient-flags
false
true false
```

```typescript solution id=ambient-flags
declare const FEATURE_FLAGS: Record<string, boolean> | undefined;

function flag(name: string): boolean {
  if (typeof FEATURE_FLAGS === "undefined") return false;
  return FEATURE_FLAGS[name] ?? false;
}

console.log(flag("newCheckout"));
(globalThis as any).FEATURE_FLAGS = { newCheckout: true };
console.log(flag("newCheckout"), flag("other"));
```

## Interview check

**Q: What does `declare` do?**
> Declares a value or type that exists elsewhere at runtime; it emits nothing. If the runtime value is
> missing, you get a runtime error the compiler cannot catch.

**Q: How do you add a property to Express's `Request`?**
> Module augmentation: in a module file, `declare module "express-serve-static-core" { interface Request
> { userId?: string } }`. It relies on interface declaration merging.

**Q: Why `import type`?**
> It guarantees the import is erased, avoiding side-effect imports and circular runtime dependencies,
> and is required for type-only imports under `verbatimModuleSyntax`/`isolatedModules`.

**Q: Why avoid `namespace` and `const enum` in modern code?**
> Namespaces predate ES modules and emit IIFEs; `const enum` inlining breaks under per-file transpilers
> (Babel, SWC, esbuild) with `isolatedModules`. Use modules and `as const` objects instead.

**Q: What does `skipLibCheck` trade off?**
> Faster builds and fewer errors from conflicting `@types`, at the cost of not detecting broken
> declaration files, including your own emitted `.d.ts`.
