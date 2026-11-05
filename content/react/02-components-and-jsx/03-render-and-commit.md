---
title: Render and commit phases
description: Trigger, render, commit; what causes a render, what runs in each phase, and the order effects fire in.
minutes: 13
objectives:
  - Describe the trigger/render/commit pipeline
  - List the four reasons a component renders
  - Predict the order of render, layout effects, paint and passive effects
---

## Explain it like I'm 10

When something changes, React does three steps. A trigger says "something changed". Render means React calls your component functions to work out what the screen should look like. Commit means React makes the real changes to the page, then runs effects.

Think of a theatre. A trigger is the director saying "new scene". Render is the actors rehearsing behind the curtain. Commit is the curtain opening and the new scene being shown.

Example: clicking a button calls setCount. React re-renders that component and its children, compares the result, and changes only the number shown on the page.

**Words to know**
- **Trigger**: an event that schedules a render, like a state update.
- **Render phase**: calling components to compute the new UI; should have no side effects.
- **Commit phase**: applying changes to the DOM.
- **Effect**: code that runs after commit, like fetching data or subscribing.
- **Re-render**: running a component function again.

## Three steps

```text
 trigger            render (pure, interruptible in concurrent mode)       commit (sync, cannot be interrupted)
 ───────            ──────────────────────────────────────────────        ───────────────────────────────────
 createRoot.render  call components top-down from the updated fiber      apply DOM mutations
 setState           build work-in-progress fiber tree                    attach refs
 context change     diff children (reconcile), mark effects              run useLayoutEffect (sync, before paint)
 parent re-render                                                        browser paints
                                                                         run useEffect (passive, after paint)
```

"Rendering" means **calling your component**. It does not mean touching the DOM. A render can produce no DOM changes at all.

## Why a component renders

1. Initial mount.
2. Its own state changed (`setState`, `dispatch`), and the new value is not `Object.is`-equal.
3. Its parent rendered (by default **every child re-renders**, whether props changed or not).
4. A context it reads changed.

Props changing is **not** a separate cause; props only change because the parent rendered. `React.memo` is what makes a child skip when its props are shallow-equal.

## Effect ordering model

Children finish before parents in commit, so effects run child-first; cleanups of the previous render run before the new effects.

```ts run
const log: string[] = [];
type Comp = { name: string; children: Comp[] };
const tree: Comp = { name: "App", children: [{ name: "Header", children: [] }, { name: "List", children: [{ name: "Row", children: [] }] }] };

function renderPhase(c: Comp) { log.push(`render ${c.name}`); c.children.forEach(renderPhase); }
function commitEffects(c: Comp, kind: string) { c.children.forEach(ch => commitEffects(ch, kind)); log.push(`${kind} ${c.name}`); }

renderPhase(tree);              // parents first (top-down)
log.push("-- DOM mutations --");
commitEffects(tree, "layout");  // children first, before paint
log.push("-- paint --");
commitEffects(tree, "effect");  // children first, after paint
console.log(log.join("\n"));
```

Simplification: real React walks fibers with `beginWork` (down) and `completeWork` (up), and passive effects are flushed from a scheduled task, but the observable order is the one printed.

## Exercise: who re-renders?

Given a tree and the name of the component whose state changed, return the components that render, in render order, assuming no `memo`. Then honour `memo: true` nodes: a memo node (and its subtree) is skipped unless it is the component whose state changed or a descendant of it. (Props are assumed unchanged.)

```ts exercise id=who-renders
type N = { name: string; memo?: boolean; children: N[] };
const app: N = { name: "App", children: [
  { name: "Nav", memo: true, children: [{ name: "Logo", children: [] }] },
  { name: "Page", children: [{ name: "Chart", memo: true, children: [] }, { name: "Table", children: [] }] },
]};

function rendersFor(root: N, changed: string): string[] {
  // TODO: find `changed`, then render it and its descendants, skipping memo subtrees below it
  return [];
}
console.log(rendersFor(app, "App").join(","));
console.log(rendersFor(app, "Page").join(","));
console.log(rendersFor(app, "Chart").join(","));
```

```text expect id=who-renders
App,Page,Table
Page,Table
Chart
```

```ts solution id=who-renders
type N = { name: string; memo?: boolean; children: N[] };
const app: N = { name: "App", children: [
  { name: "Nav", memo: true, children: [{ name: "Logo", children: [] }] },
  { name: "Page", children: [{ name: "Chart", memo: true, children: [] }, { name: "Table", children: [] }] },
]};

function find(n: N, name: string): N | undefined {
  if (n.name === name) return n;
  for (const c of n.children) { const f = find(c, name); if (f) return f; }
}
function rendersFor(root: N, changed: string): string[] {
  const out: string[] = [];
  const walk = (n: N, isOrigin: boolean) => {
    if (n.memo && !isOrigin) return;
    out.push(n.name);
    n.children.forEach(c => walk(c, false));
  };
  const start = find(root, changed);
  if (start) walk(start, true);
  return out;
}
console.log(rendersFor(app, "App").join(","));
console.log(rendersFor(app, "Page").join(","));
console.log(rendersFor(app, "Chart").join(","));
```

## Interview check

**Q: Does a re-render mean the DOM is updated?**
> No. Render calls the component and diffs the result; commit touches only nodes that actually changed. Many renders produce zero DOM writes.

**Q: Does a child re-render if its props did not change?**
> Yes, by default, whenever its parent renders. Only `React.memo` (or the React Compiler) adds a props comparison to skip it.

**Q: Which phase can React interrupt?**
> Render. In concurrent rendering React can pause, resume or discard render work. Commit is synchronous so the user never sees a half-applied tree.

**Q: In what order do effects run for parent and child?**
> Child effects before parent effects, layout effects before paint, passive effects after paint, and the previous render's cleanups before the new effects.

**Q: What is the "children as props" optimisation?**
> If a component receives JSX via `children` from its parent, a state change inside it does not re-create those elements, so React sees the same element references and skips re-rendering them.
