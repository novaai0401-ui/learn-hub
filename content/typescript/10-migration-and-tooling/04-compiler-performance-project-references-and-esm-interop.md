---
title: "Compiler performance, project references and ESM/CJS interop"
description: Making tsc fast on large codebases (incremental, project references, skipLibCheck, diagnosing slow types), the type constructs that blow up checking time, and module resolution with node16/nodenext, bundler, exports conditions and the dual-package hazard.
minutes: 16
objectives:
  - Speed up builds with incremental, tsBuildInfo, project references and tsc -b
  - Diagnose slow type checking with --extendedDiagnostics and --generateTrace
  - Write types that check fast (interfaces over intersections, bounded recursion, explicit return types, variance annotations)
  - Explain esModuleInterop, node16/nodenext vs bundler resolution, exports conditions and the dual-package hazard
---

## Explain it like I'm 10

On very large codebases the TypeScript checker can become slow. You can speed it up by saving work between runs, splitting code into linked projects, skipping checks on library types, and avoiding type tricks that are expensive to compute. Separately, Node supports two module systems, and settings decide how TypeScript finds files and which version of a package is used.

Think of a library that reshelves every book each morning. Saving work means only reshelving books that moved. Project references mean each floor has its own librarian.

Example: incremental saves a build info file, so the next check only redoes the files you changed and the files that depend on them. A package can ship separate ESM and CommonJS files, and loading both by accident creates two copies of its state.

**Words to know**
- **incremental**: reuse saved results from the previous compile.
- **skipLibCheck**: skip checking .d.ts files from libraries.
- **Project references**: separate projects built in order with saved outputs.
- **node16 / nodenext / bundler**: module resolution modes matching Node or bundlers.
- **exports conditions**: package.json rules choosing files for import vs require.
- **Dual-package hazard**: the same package loaded twice, once as ESM and once as CJS.

## Making tsc fast

| Lever | Effect |
|---|---|
| `"incremental": true` | writes `.tsbuildinfo` with file hashes and signatures; unchanged files and their dependents are skipped next run |
| `"skipLibCheck": true` | skips checking `.d.ts` files (yours and `node_modules`). Almost always on; the cost is missing conflicts between `@types` versions |
| `"isolatedModules": true` | forbids constructs a per-file transpiler (esbuild/SWC/Babel) cannot handle; lets you transpile with a fast tool and run `tsc --noEmit` only for checking |
| narrow `include` / `types` | fewer files and fewer auto-included `@types` globals |
| project references | split the program into separately built, cached projects |

### Project references

```jsonc
// packages/app/tsconfig.json
{
  "compilerOptions": { "composite": true, "outDir": "dist" },
  "references": [{ "path": "../ui" }, { "path": "../api-client" }]
}
```

* A referenced project needs `"composite": true` (forces `declaration`, `incremental`, and that all files are matched by `include`).
* `tsc -b` (build mode) builds references in dependency order, and skips any project whose inputs are unchanged; importing code type-checks against the referenced project's **emitted `.d.ts`**, which is much cheaper than re-checking its source.
* Editors load each project separately, which keeps memory down in monorepos. Combine with workspace tools (Nx, Turborepo) for caching across CI runs.
* Pitfall: references enforce boundaries; a cycle between projects is an error, which is often a feature.

### Diagnosing slow checks

```text
tsc --noEmit --extendedDiagnostics     # Files, Lines, Types, Instantiations, Check time, Memory used
tsc --noEmit --generateTrace ./trace   # open trace.json in chrome://tracing or Perfetto
npx @typescript/analyze-trace ./trace  # lists hot spots: files and expressions that took longest
tsc --listFilesOnly | wc -l            # why are 9,000 files in my program?
```

A healthy app shows instantiation counts in the low millions. An `Instantiations` count in the tens of millions, or one file taking seconds in the trace, points to an expensive type.

## Types that are slow, and faster alternatives

* **Intersections of object types** are re-normalized at each use; `interface B extends A, C {}` is cached by name and checks faster with better error messages. The TS team's performance wiki recommends interfaces over intersections for composition.
* **Big unions**: assignability against a union of N members is O(N), and comparing two unions can be O(N*M). Unions over a few hundred members (generated from template literals, for example) hurt. A discriminant property lets the checker jump straight to one member.
* **Deep recursive conditional types** (`DeepPartial` on huge models, string parsers): bounded by the 100-level instantiation depth (1000 for tail-recursive conditionals) and a 5M instantiation-count cap per expression. Add a depth counter, stop at primitives, and prefer tail recursion via accumulators.
* **Missing return-type annotations** on exported functions force inference and make `.d.ts` emit inline huge types; annotate public APIs. (`isolatedDeclarations` in TS 5.5 makes this mandatory so declaration files can be emitted per file in parallel.)
* **Variance measurement**: for each generic type the checker infers whether `T` is co/contra/invariant by structurally comparing marker instantiations, which can be expensive or imprecise for complex recursive types. Explicit `in`/`out` annotations (TS 4.7) skip the measurement and document intent; they are checked against the structure, so they cannot be used to lie.

```typescript run
// A depth-limited deep type plus the runtime equivalent: the counter caps recursion in both worlds.
type Prev = [never, 0, 1, 2, 3, 4];
type DeepKeys<T, D extends number = 4> = [D] extends [never] ? never :
  T extends object ? { [K in keyof T & string]: K | `${K}.${DeepKeys<T[K], Prev[D]>}` }[keyof T & string] : never;

function deepKeys(obj: unknown, depth = 4, prefix = ""): string[] {
  if (depth < 0 || typeof obj !== "object" || obj === null) return [];
  return Object.entries(obj).flatMap(([k, v]) => [prefix + k, ...deepKeys(v, depth - 1, `${prefix}${k}.`)]);
}
const cfg = { server: { port: 80, tls: { cert: "x" } }, debug: true };
const keys: DeepKeys<typeof cfg>[] = deepKeys(cfg) as DeepKeys<typeof cfg>[];
console.log(keys.join(" "));
```

```typescript exercise id=project-graph
// Simulate `tsc -b`: given projects with references and a set of changed projects,
// print the build order (dependencies first, ties broken alphabetically) and mark each
// project "build" if it or any project it (transitively) references changed, else "skip".
// A reference cycle throws Error("cycle: x -> y -> x").
type Graph = Record<string, string[]>;
function buildPlan(graph: Graph, changed: Set<string>): string[] {
  // TODO
  return Object.keys(graph);
}

const graph: Graph = {
  app: ["ui", "api-client"],
  "api-client": ["shared"],
  ui: ["shared"],
  shared: [],
  docs: ["ui"],
};
console.log(buildPlan(graph, new Set(["shared"])).join("\n"));
console.log("--");
console.log(buildPlan(graph, new Set(["api-client"])).join("\n"));
console.log("--");
try { buildPlan({ x: ["y"], y: ["x"] }, new Set()); } catch (e) { console.log((e as Error).message); }
```

```text expect id=project-graph
shared: build
api-client: build
ui: build
app: build
docs: build
--
shared: skip
api-client: build
ui: skip
app: build
docs: skip
--
cycle: x -> y -> x
```

```typescript solution id=project-graph
type Graph = Record<string, string[]>;
function buildPlan(graph: Graph, changed: Set<string>): string[] {
  const order: string[] = [];
  const done = new Set<string>();
  const dirty = new Map<string, boolean>();
  const visit = (p: string, stack: string[]) => {
    if (stack.includes(p)) throw new Error(`cycle: ${[...stack, p].join(" -> ")}`);
    if (done.has(p)) return;
    const refs = [...graph[p]].sort();
    for (const r of refs) visit(r, [...stack, p]);
    dirty.set(p, changed.has(p) || refs.some(r => dirty.get(r)));
    done.add(p);
    order.push(p);
  };
  for (const p of Object.keys(graph).sort()) visit(p, []);
  return order.map(p => `${p}: ${dirty.get(p) ? "build" : "skip"}`);
}

const graph: Graph = {
  app: ["ui", "api-client"],
  "api-client": ["shared"],
  ui: ["shared"],
  shared: [],
  docs: ["ui"],
};
console.log(buildPlan(graph, new Set(["shared"])).join("\n"));
console.log("--");
console.log(buildPlan(graph, new Set(["api-client"])).join("\n"));
console.log("--");
try { buildPlan({ x: ["y"], y: ["x"] }, new Set()); } catch (e) { console.log((e as Error).message); }
```

(Real `tsc -b` is subtler: if a dependency's rebuilt `.d.ts` is byte-identical, dependents may skip re-checking.)

## ESM/CJS interop

### esModuleInterop

CommonJS `module.exports = fn` has no `default` export. Without interop, `import fn from "cjs-lib"` compiles to `require("cjs-lib").default`, which is `undefined`. `esModuleInterop` emits `__importDefault`/`__importStar` helpers that wrap CJS exports, matching how Node and bundlers treat them, and implies `allowSyntheticDefaultImports` for the checker. Turn it on in every 5.x project; TypeScript 6.0 deprecates setting it to `false`, so from 6.0 it is effectively always on.

### moduleResolution

| Setting | Models | Key rules |
|---|---|---|
| `node16` / `nodenext` | Node's real ESM + CJS loader | file's format decided by extension and nearest `package.json` `"type"`; relative ESM imports need extensions (`./util.js`, even for `.ts` source); honors `exports`/`imports` with `import`/`require` conditions |
| `bundler` (TS 5.0) | Vite, webpack, esbuild | honors `exports`, no extension requirement; pair with `module: "esnext"` / `"preserve"` |
| `node10` (old `node`) | legacy CJS | ignores `exports`; deprecated in TS 6.0, removed in 7.0 |

`.mts` and `.cts` files force ESM or CJS respectively and emit `.mjs` / `.cjs` (and `.d.mts` / `.d.cts`). `verbatimModuleSyntax` (TS 5.0) makes the emitted imports exactly what you wrote: type-only imports must use `import type`, and in CJS output ESM syntax is an error, which removes elision surprises.

### exports conditions and the dual-package hazard

```jsonc
{
  "name": "my-lib",
  "type": "module",
  "exports": {
    ".": {
      "import": { "types": "./dist/index.d.ts", "default": "./dist/index.js" },
      "require": { "types": "./dist/index.d.cts", "default": "./dist/index.cjs" }
    }
  }
}
```

* `types` must come first inside each branch; conditions match in object order.
* Each format needs its own declaration file, because a `.d.ts` next to `.cjs` would be read as ESM types ("masquerading as ESM", flagged by arethetypeswrong).
* **Dual-package hazard**: if one dependency `require`s the package and another `import`s it, Node loads **two copies**. Module-level state (a singleton store, a registry, `instanceof` checks against a class) is duplicated and silently diverges. Mitigations: ship ESM only (Node 20.19+ and 22.12+ can `require()` ESM without a flag, as long as the graph has no top-level `await`), make the CJS entry a thin wrapper re-exporting the ESM build (or vice versa), or keep state in a `globalThis` symbol.

## Interview check

**Q: Our monorepo's type check takes 6 minutes. Where do you start?**
> Measure: `--extendedDiagnostics` for file count, instantiations and check time; `--generateTrace` plus analyze-trace for hot spots. Then `incremental`, `skipLibCheck`, narrow `include`/`types`, split into project references built with `tsc -b`, transpile with esbuild/SWC under `isolatedModules`, and fix the expensive types the trace reveals.

**Q: What does `composite` require and why?**
> It forces `declaration` and `incremental` and that every file is listed by `include`/`files`, so dependents can consume the project's `.d.ts` and tsc can tell whether it is up to date.

**Q: Why prefer `interface extends` over `&` for big object types?**
> Interfaces are named and their relationships cached; intersections are recomputed and flattened at each use and give worse error messages. Interfaces also report property conflicts at declaration time.

**Q: Why does `import express from "express"` fail at runtime without esModuleInterop?**
> Express is CJS with `module.exports = fn`; without interop helpers the default import becomes `.default` of that function, which is undefined. esModuleInterop wraps CJS modules so the default import is `module.exports`.

**Q: What is the dual-package hazard?**
> Shipping both ESM and CJS builds lets Node load two instances of the same package in one process when consumers use different formats, duplicating module state and breaking `instanceof`. Ship one format with a wrapper for the other, or ESM only.
