---
title: tsconfig for real projects
description: target vs lib, module and moduleResolution, isolatedModules and verbatimModuleSyntax, paths, project references and who actually emits your code.
minutes: 13
objectives:
  - Choose target, lib, module and moduleResolution for bundlers and Node
  - Explain isolatedModules, verbatimModuleSyntax and why per-file transpilers need them
  - Structure monorepos with project references and path aliases
---

## Explain it like I'm 10

tsconfig.json is the settings file for TypeScript. It says which JavaScript version to output, which built-in features exist in your environment, how imports are found, and whether TypeScript or another tool actually writes the final files. Big projects can be split into smaller linked projects.

Think of a recipe card's top section: "for a gas oven, serves 4, uses metric". Change those and the same recipe is made differently.

Example: an older target rewrites newer syntax like ?. and ?? into older code that old browsers understand. lib tells TypeScript that something like Array.includes exists; it adds no code. Often a bundler, not TypeScript, emits the files.

**Words to know**
- **target**: the JavaScript version syntax is compiled down to.
- **lib**: which built-in API types are assumed to exist.
- **module / moduleResolution**: the output module format and how imports are located.
- **isolatedModules / verbatimModuleSyntax**: rules so each file can be compiled alone safely.
- **paths**: import aliases.
- **Project references**: linking smaller TypeScript projects that build separately.

## Who compiles your code?

In most front-end stacks `tsc` only **type-checks** (`noEmit`); esbuild, SWC, Babel or Sucrase
(this app) strip types file-by-file. That single fact explains most modern tsconfig flags.

```json
{
  "compilerOptions": {
    "target": "ES2022",              // syntax level emitted (downlevels ?. ?? class fields, etc.)
    "lib": ["ES2023", "DOM", "DOM.Iterable"], // which globals exist for type checking
    "module": "ESNext",
    "moduleResolution": "Bundler",   // Vite/webpack/Next: no file extensions needed, honours exports
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true,
    "isolatedModules": true,         // error on code a per-file transpiler cannot handle
    "verbatimModuleSyntax": true,    // imports kept as written; type-only must say `type`
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "paths": { "@/*": ["./src/*"] }  // type-check only: the bundler needs the same alias
  },
  "include": ["src"]
}
```

For a Node library or server: `"module": "NodeNext"`, `"moduleResolution": "NodeNext"`, real
`.js` extensions in relative imports, and `"type": "module"` in package.json decides ESM vs CJS.

> **TypeScript 6.0 (March 2026) changed the defaults**, as the last JavaScript-based release before
> the Go-native 7.0: `strict` is on by default, `module` defaults to `esnext`, `target` to the latest
> stable ES version, and `types` defaults to `[]` (list `"types": ["node"]` yourself or Node globals
> like `process` vanish). It deprecates `target: es5`, `moduleResolution: node`/`node10` and
> `classic`, `baseUrl`, `outFile`, AMD/UMD/System modules and `esModuleInterop: false`; these error
> unless you set `"ignoreDeprecations": "6.0"`, and 7.0 drops them. Interviewers on older codebases
> still meet 5.x configs, so know both, and spell options out explicitly rather than relying on defaults.

| Flag | Mistake it prevents |
|---|---|
| `target` too high | syntax that old browsers cannot parse (bundlers usually handle this instead) |
| `lib` without `DOM` | using `document` in a Node-only project – compile error, good |
| `isolatedModules` | re-exporting a type without `export type`, `const enum` across files |
| `paths` | **does not** rewrite imports in emitted JS; mirror it in Vite/webpack/tsconfig-paths |

## Project references (monorepos)

```json
// tsconfig.json at the root
{ "files": [], "references": [{ "path": "packages/shared" }, { "path": "packages/web" }] }
// packages/shared/tsconfig.json
{ "compilerOptions": { "composite": true, "declaration": true, "outDir": "dist" } }
```

`tsc -b` builds in dependency order and only rebuilds what changed (`.tsbuildinfo`). `composite`
requires `declaration` and explicit `include`.

## Runnable: target matters only for syntax, lib only for types

```typescript run
// `lib` would make `Object.groupBy` a compile error under ES2022 lib, but if the runtime has it, it runs.
const hasGroupBy = typeof (Object as any).groupBy === "function";
const at = [10, 20, 30].at(-1);        // ES2022 lib; runtime support is what really counts
console.log(typeof hasGroupBy, at);
```

Types never polyfill. If `lib` claims an API the runtime lacks, you get a runtime `TypeError`.

## Exercise: resolve a path alias

Bundlers implement `paths`. Write `resolveAlias(spec, paths)` supporting one trailing `*` wildcard:
`"@/*": ["./src/*"]` maps `@/utils/date` to `./src/utils/date`. Exact keys (no `*`) map directly;
unmatched specifiers are returned unchanged.

```typescript exercise id=resolve-alias
type Paths = Record<string, string[]>;

function resolveAlias(spec: string, paths: Paths): string {
  // TODO
  return spec;
}

const paths: Paths = { "@/*": ["./src/*"], "~config": ["./config/index.ts"], "@ui/*": ["./packages/ui/src/*"] };
console.log(["@/utils/date", "~config", "@ui/button", "react"].map((s) => resolveAlias(s, paths)).join("\n"));
```

```text expect id=resolve-alias
./src/utils/date
./config/index.ts
./packages/ui/src/button
react
```

```typescript solution id=resolve-alias
type Paths = Record<string, string[]>;

function resolveAlias(spec: string, paths: Paths): string {
  for (const [pattern, [target]] of Object.entries(paths)) {
    if (pattern.endsWith("*")) {
      const prefix = pattern.slice(0, -1);
      if (spec.startsWith(prefix)) return target.replace("*", spec.slice(prefix.length));
    } else if (spec === pattern) {
      return target;
    }
  }
  return spec;
}

const paths: Paths = { "@/*": ["./src/*"], "~config": ["./config/index.ts"], "@ui/*": ["./packages/ui/src/*"] };
console.log(["@/utils/date", "~config", "@ui/button", "react"].map((s) => resolveAlias(s, paths)).join("\n"));
```

## Interview check

**Q: `target` vs `lib`?**
> `target` controls emitted syntax (and the default `lib`). `lib` controls which built-in APIs are
> declared for type checking. Neither polyfills anything.

**Q: Why does Vite/Next require `isolatedModules`?**
> They transpile each file alone with esbuild/SWC, without type information. Constructs that need
> cross-file type knowledge (re-exporting types without `type`, `const enum` from another file) cannot
> be compiled correctly, so the flag turns them into errors.

**Q: Does `paths` work at runtime?**
> No. It only affects type resolution; the bundler or `tsconfig-paths`/Node subpath imports must
> implement the same mapping.

**Q: `moduleResolution: Bundler` vs `NodeNext`?**
> `Bundler` matches Vite/webpack (extensionless imports, `exports` conditions). `NodeNext` matches Node's
> real ESM/CJS rules, requiring `.js` extensions in ESM. Libraries should be checked with `NodeNext`.

**Q: What are project references for?**
> Splitting a large codebase into separately built, cached projects (`composite`, `tsc -b`) so editors
> and CI only rebuild what changed, and enforcing package boundaries.
