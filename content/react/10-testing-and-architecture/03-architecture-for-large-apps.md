---
title: Architecture for large React apps
description: Feature-sliced folder structure, module boundaries, state placement, design systems, monorepos and micro-frontends.
minutes: 15
objectives:
  - Organise a large codebase by feature with enforced public APIs
  - Design a component library and design system with tokens and composition
  - Weigh micro-frontends against a modular monolith
---

## Explain it like I'm 10

Big React apps need structure so many people can work on them without tripping over each other. That means grouping code by feature, setting clear boundaries between parts, deciding where each kind of state lives, sharing a design system of common components, and sometimes splitting into several packages or separately deployed apps.

Think of a big shopping centre. Each shop has its own space (features), shared corridors and signs (design system), and rules for what you can do in another shop's space (boundaries).

Example: features/cart holds the cart's components, hooks and state. Other features may only import from its public index file, not from its inner files.

**Words to know**
- **Feature-sliced structure**: organising folders by feature rather than by file type.
- **Module boundary**: a rule about what one part may import from another.
- **Design system**: a shared library of components and styles.
- **Monorepo**: one repository holding many packages.
- **Micro-frontend**: separately built and deployed parts of one front end.

## Folder structure: by feature, not by type

```text
src/
  app/                  # entry, providers, router, store setup
  pages/ or routes/     # route components: compose features, little logic
  features/
    cart/
      api/              # RTK Query endpoints or query hooks
      model/            # slice, selectors, types
      ui/               # CartDrawer, CartLine
      lib/              # pure helpers
      index.ts          # PUBLIC API: only what other features may import
    checkout/
  entities/             # shared domain models (user, product) used by many features
  shared/
    ui/                 # design-system components (Button, Dialog)
    lib/  config/  api/ # http client, utils
```

"Group by type" (`components/`, `reducers/`, `hooks/`) scatters one feature across the tree and does not scale beyond a few developers. Feature-Sliced Design formalises layers (`app > pages > widgets > features > entities > shared`): a layer may import only from layers below it, and only through a slice's `index.ts`.

Enforce boundaries with tooling, not wiki pages: ESLint `no-restricted-imports` / `eslint-plugin-boundaries`, Nx module boundary tags, or TypeScript project references.

```ts run
// Model of a boundary lint rule: layers may only import from lower layers, via a slice's public index.
const order = ["shared", "entities", "features", "pages", "app"];
function check(from: string, to: string): string {
  const [fl, fs] = from.split("/");
  const [tl, ts, ...rest] = to.split("/");
  if (order.indexOf(tl) > order.indexOf(fl)) return `✗ ${from} -> ${to}: cannot import a higher layer`;
  if (tl === fl && ts !== fs && tl !== "shared") return `✗ ${from} -> ${to}: cross-slice import in the same layer`;
  if (tl !== "shared" && ts !== fs && rest.length > 0) return `✗ ${from} -> ${to}: deep import, use ${tl}/${ts}`;
  return `✓ ${from} -> ${to}`;
}
console.log([
  check("features/cart", "entities/product"),
  check("features/cart", "entities/product/model/slice"),
  check("features/cart", "features/checkout"),
  check("entities/product", "features/cart"),
  check("pages/home", "features/cart"),
  check("features/cart", "shared/ui/button"),
].join("\n"));
```

## State placement at scale

- Server data via RTK Query / TanStack Query per feature `api/`.
- Global client state as slices owned by features (`features/cart/model`), registered in `app/store`; lazy-inject reducers for code-split features (RTK 2's `combineSlices` with `.inject()`).
- URL for shareable view state; local state for everything else.
- Cross-feature communication through entities, events (listener middleware), or composition in pages, not direct imports between features.

## Design systems

Layers: **tokens** (colour, spacing, typography as CSS variables or a theme object) → **primitives** (Box, Stack, Text) → **components** (Button, Input, Dialog, Combobox) → **patterns** (forms, data tables).

```tsx
// Compound components: flexible composition, shared implicit state via context
<Tabs defaultValue="profile">
  <Tabs.List><Tabs.Trigger value="profile">Profile</Tabs.Trigger><Tabs.Trigger value="billing">Billing</Tabs.Trigger></Tabs.List>
  <Tabs.Panel value="profile"><Profile /></Tabs.Panel>
</Tabs>

// Polymorphic / asChild, variants via a typed API
<Button variant="primary" size="sm" asChild><a href="/new">New</a></Button>
```

Practices: build on headless accessible primitives (Radix UI, React Aria, Ark) instead of re-implementing focus management; document in Storybook with interaction and visual regression tests (Chromatic, Playwright screenshots); version with semver and changesets; ship ESM with `sideEffects: false` for tree-shaking; keep React as a `peerDependency`.

## Monorepos and micro-frontends

**Modular monolith in a monorepo** (Nx, Turborepo, pnpm workspaces): one deployable app, many packages, shared tooling, affected-only builds. Right for most organisations.

**Micro-frontends**: independently built and deployed front-end pieces owned by separate teams, composed at runtime.

| Integration | How | Notes |
|---|---|---|
| Build-time packages | npm packages | not independent deploys |
| Webpack/Rspack **Module Federation** | host loads remotes' `remoteEntry.js` at runtime, `shared: { react: { singleton: true } }` | one React instance is essential (hooks break with two copies) |
| Server/edge composition | stitch HTML fragments (ESI, Next.js multi-zones) | good isolation, coarse-grained |
| iframes / Web Components | strong isolation | UX and integration costs |

```js
// webpack.config.js (host)
new ModuleFederationPlugin({
  name: "shell",
  remotes: { checkout: "checkout@https://cdn.example.com/checkout/remoteEntry.js" },
  shared: { react: { singleton: true, requiredVersion: "^19.0.0" }, "react-dom": { singleton: true, requiredVersion: "^19.0.0" } },
});
// usage: const Checkout = lazy(() => import("checkout/App"));
```

**Multiple copies of React** is the classic micro-frontend failure. Symptoms and causes:
- "Invalid hook call", or `useContext` returning the default value: a component from remote A is rendered by React copy B. Hooks read the *current dispatcher* of the copy that is rendering, and context objects belong to one copy, so the host's providers are invisible to components bound to the other copy.
- Fix with Module Federation `shared: { react: { singleton: true, requiredVersion }, "react-dom": { singleton: true, requiredVersion } }` so one copy is negotiated at runtime; `strictVersion: true` fails loudly on an incompatible version instead of silently loading a second copy. Without federation, dedupe with the package manager (`npm ls react`, `overrides`/`resolutions`) or a bundler `resolve.alias`.
- Deliberately different React versions (a legacy React 17 island inside a React 19 shell) must be **separate roots**: each app calls its own `createRoot` on its own container and never renders the other's components. React 17+ attaches its event listeners to each root container instead of `document`, which is what makes nested roots of different versions safe. Communicate through custom DOM events, a store outside React, or props passed at mount.
- Other singletons (router, design-system theme context, state library) need the same treatment, or two routers fight over `history`.

Costs to name in an interview: duplicated dependencies and bigger payloads, version skew of shared libraries, cross-app state and routing, consistent design system, end-to-end testing across independently deployed pieces, and operational overhead. Adopt them for **organisational** scaling (many teams that must deploy independently), not for technical neatness.

## Exercise: detect a circular dependency

Given a module import graph, return the first cycle found by DFS as `"a -> b -> c -> a"`, or `"none"`. Visit nodes and their imports in the given order.

```ts exercise id=find-cycle
function findCycle(graph: Record<string, string[]>): string {
  // TODO: DFS with a recursion stack
  return "none";
}
console.log(findCycle({ app: ["cart", "user"], cart: ["product"], product: ["shared"], user: ["shared"], shared: [] }));
console.log(findCycle({ app: ["cart"], cart: ["checkout"], checkout: ["user"], user: ["cart"] }));
```

```text expect id=find-cycle
none
cart -> checkout -> user -> cart
```

```ts solution id=find-cycle
function findCycle(graph: Record<string, string[]>): string {
  const done = new Set<string>();
  const stack: string[] = [];
  function dfs(n: string): string | null {
    const i = stack.indexOf(n);
    if (i >= 0) return [...stack.slice(i), n].join(" -> ");
    if (done.has(n)) return null;
    stack.push(n);
    for (const m of graph[n] ?? []) { const c = dfs(m); if (c) return c; }
    stack.pop();
    done.add(n);
    return null;
  }
  for (const n of Object.keys(graph)) { const c = dfs(n); if (c) return c; }
  return "none";
}
console.log(findCycle({ app: ["cart", "user"], cart: ["product"], product: ["shared"], user: ["shared"], shared: [] }));
console.log(findCycle({ app: ["cart"], cart: ["checkout"], checkout: ["user"], user: ["cart"] }));
```

## Interview check

**Q: How would you structure a React codebase for 50 developers?**
> By feature/domain with explicit layers and public `index.ts` APIs per slice, boundaries enforced by lint or Nx tags, a shared design-system package, colocated tests and stories, and a monorepo with affected-only CI.

**Q: When are micro-frontends justified?**
> When multiple autonomous teams need independent release cycles on one product surface. Otherwise a modular monolith gives the same code boundaries without runtime integration costs.

**Q: Why must React be a singleton in Module Federation?**
> Two copies mean two dispatchers and contexts; hooks from one copy called in components rendered by the other throw "Invalid hook call", and context does not cross copies.

**Q: What makes a good design-system component API?**
> Accessible by default (built on headless primitives), composable (compound components, `asChild`/polymorphism), typed variants instead of style overrides, controlled and uncontrolled modes, and forwarded refs/props.

**Q: How do you stop features from importing each other's internals?**
> Public API files per slice plus lint rules (`no-restricted-imports`, boundaries plugin, Nx enforce-module-boundaries) that fail CI on deep or upward imports.
