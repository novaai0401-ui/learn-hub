---
title: Prerequisites and how this track is organised
description: What you should already know, which JavaScript-track lessons this track builds on, and how the simulations work.
minutes: 8
objectives:
  - Check the prerequisites from the JavaScript and TypeScript tracks
  - Understand that runnable cells here are faithful JavaScript simulations of tools that cannot run in a browser worker
  - Order topics by dependency with a topological sort (the same algorithm bundlers use)
---

## Explain it like I'm 10

This lesson tells you what you should already know before starting, how the runnable examples work, and in what order the topics come.

**Picture it:** the first page of a hiking guidebook. It says "you should be able to walk 10 kilometres and read a map", explains the symbols used in the book, and shows a map of all the trails with the order to try them.

**Tiny example:** you should be comfortable with modern JavaScript, promises and a little TypeScript. The examples in this track are small programs that simulate real tools, like a pretend bundler, so you can see the idea working in the page without installing anything.

**Words to know:**
- **Prerequisite**: something you need to know first.
- **Cell**: a runnable code box in a lesson.
- **Simulation**: a small program that copies how a real tool behaves.
- **Track map**: the list of modules and their order.
- **Module**: here, one group of related lessons.
- **Topological sort**: putting things in an order where each one comes after everything it depends on, the same trick bundlers and monorepo tools use.

## Prerequisites

You should be comfortable with:

- ES modules vs CommonJS, live bindings and circular imports (JavaScript track, *Errors, modules and memory > ESM vs CommonJS*).
- The event loop and microtasks (JavaScript track, *Asynchronous JavaScript*).
- The rendering pipeline, `defer`/`async`, Web Workers and the basics of Core Web Vitals (JavaScript track, *Rendering pipeline, performance APIs and Web Workers*).
- XSS, CSRF, CSP basics and CORS (JavaScript track, *Web security*).
- V8 tiers and the basic build pipeline (JavaScript track, *V8 internals and the build pipeline*).
- React and TypeScript at a working level.

This track does not repeat those. It goes one level up: **how you design, build, ship and govern a front-end platform**.

## How the cells work

Webpack, Babel, Module Federation and Lighthouse do not run inside a sandboxed Web Worker. So the runnable cells are **simulations of the mechanism**: a mini bundler that builds a real module graph from an in-memory file map, a tree-shaking marker, a semver negotiator that follows Module Federation's rules, an AST transformer shaped like a Babel visitor. Each simulation says where it simplifies. Real configuration (webpack.config.js, babel.config.json, vite.config.ts, HTTP headers) is shown in static fences.

## Track map

```text
01 Orientation
02 Webpack internals ---------> 04 Micro-frontends (Module Federation is a webpack feature)
03 Babel and modern bundlers --/        |
05 Packages and monorepos -------------/ (shared deps, versioning)
06 Design systems, a11y, i18n ---------- consistency across teams
07 Web performance  <- 02, 03
08 Browser internals and data
09 Testing, observability, security
10 Leading platform decisions  <- everything
11 Interview prep
```

Dependency ordering is a **topological sort**. Bundlers use the same algorithm to order modules (next module), and monorepo tools use it to order package builds (module 05).

```js run
// Kahn's algorithm: repeatedly take nodes with no unmet dependencies.
const deps = {
  orientation: [],
  webpack: ["orientation"],
  babel: ["orientation"],
  mfe: ["webpack", "monorepo"],
  monorepo: ["orientation"],
  perf: ["webpack", "babel"],
  interview: ["mfe", "perf"],
};
function topo(deps) {
  const indeg = Object.fromEntries(Object.keys(deps).map(k => [k, deps[k].length]));
  const order = [];
  let ready = Object.keys(indeg).filter(k => indeg[k] === 0).sort();
  while (ready.length) {
    const n = ready.shift();
    order.push(n);
    for (const [k, ds] of Object.entries(deps)) if (ds.includes(n) && --indeg[k] === 0) ready.push(k);
    ready.sort();
  }
  if (order.length !== Object.keys(deps).length) throw new Error("cycle");
  return order;
}
console.log(topo(deps).join(" -> "));
```

```js exercise id=cycle
// Implement findCycle(deps): return true if the dependency map contains a cycle, else false.
// Hint: Kahn's algorithm leaves nodes unprocessed when there is a cycle.
function findCycle(deps) {
  // TODO
  return false;
}
console.log(findCycle({ a: ["b"], b: ["c"], c: [] }));
console.log(findCycle({ a: ["b"], b: ["c"], c: ["a"] }));
console.log(findCycle({ a: [], b: ["b"] }));
```

```text expect id=cycle
false
true
true
```

```js solution id=cycle
function findCycle(deps) {
  const indeg = Object.fromEntries(Object.keys(deps).map(k => [k, deps[k].length]));
  const ready = Object.keys(indeg).filter(k => indeg[k] === 0);
  let seen = 0;
  while (ready.length) {
    const n = ready.shift();
    seen++;
    for (const [k, ds] of Object.entries(deps)) if (ds.includes(n) && --indeg[k] === 0) ready.push(k);
  }
  return seen !== Object.keys(deps).length;
}
console.log(findCycle({ a: ["b"], b: ["c"], c: [] }));
console.log(findCycle({ a: ["b"], b: ["c"], c: ["a"] }));
console.log(findCycle({ a: [], b: ["b"] }));
```

ES modules allow import cycles (with live bindings and TDZ hazards), so bundlers do not fail on them; they order by depth-first post-order and accept the cycle. Monorepo task runners, by contrast, **reject** cycles between packages because a build cannot depend on its own output.

## Interview check

**Q: Why are the hands-on parts of this track simulations rather than real webpack?**
> Real bundlers need Node, a filesystem and native binaries. Simulating the mechanism (graph building, version negotiation, AST visiting) isolates the idea an interviewer tests, which is what the tool does and why, rather than which flag to type.

**Q: Where does topological sorting appear in front-end tooling?**
> Bundlers order module evaluation; monorepo tools (Nx, Turborepo, pnpm `-r`) order package builds and tests; CI systems order pipeline steps; design-token builds order alias resolution.

**Q: How do bundlers treat circular imports?**
> They allow them, because ESM allows them. Modules are evaluated in depth-first post-order, so one module in the cycle runs before its dependency finished evaluating; accessing a `let`/`const`/class binding from it throws a TDZ ReferenceError. Webpack's `circular-dependency-plugin` or `madge` can flag them.

**Q: Why do package-level cycles break monorepo builds?**
> Package A's build needs B's built output and vice versa, so there is no valid order. Nx and Turborepo report the cycle. The fix is usually to extract the shared part into a third package.

**Q: What do you need from the JavaScript track before this one?**
> Module semantics, the event loop, the rendering pipeline and Core Web Vitals basics, and web security basics (XSS, CSRF, CSP). This track assumes them and builds platform-level decisions on top.
