---
title: Lifting state and context pitfalls
description: Where state should live, prop drilling versus composition, a context propagation model, and why context is not a state manager.
minutes: 13
objectives:
  - Place state at the lowest common owner and lift it when siblings need it
  - Use composition to avoid prop drilling before reaching for context
  - Explain exactly which components re-render when a context value changes
---

## Explain it like I'm 10

When two components need the same data, you move that data up to their closest shared parent and pass it down. Passing it through many layers is called prop drilling. Context can skip layers, but every component reading it re-renders when its value changes, so it is not a full state manager.

Think of two siblings who share a toy. Instead of each having half, a parent keeps it and hands it to whoever needs it. Context is like announcing over a loudspeaker: handy, but everyone listening reacts every time.

Example: a search box and a results list both need the query, so it lives in their parent. Putting it in a context with lots of other values makes every reader re-render on each keystroke.

**Words to know**
- **Lifting state**: moving state to a common ancestor.
- **Prop drilling**: passing props through components that do not use them.
- **Composition**: passing components as children to avoid drilling.
- **Context propagation**: how a new provider value reaches all consumers.
- **Consumer**: a component reading a context.

## Where should state live?

1. Find every component that reads or writes it.
2. Put it in their **closest common parent** (lift it up).
3. If that parent is far away and intermediate components just pass it along, consider composition, then context, then a store.

```tsx
function Accordion() {
  const [openId, setOpenId] = useState<string | null>(null);   // lifted: panels coordinate
  return panels.map(p => <Panel key={p.id} {...p} open={openId === p.id} onOpen={() => setOpenId(p.id)} />);
}
```

**Composition before context**: pass JSX through `children` (or slot props) so intermediate layers do not need to know about the data.

```tsx
// Drilling: Layout -> Sidebar -> UserMenu all take `user`
<Layout user={user} />
// Composition: Layout never sees user
<Layout sidebar={<Sidebar><UserMenu user={user} /></Sidebar>} />
```

## How context propagates

When a provider's `value` changes (`Object.is`), React walks the subtree below the provider and schedules a render on **every fiber that reads that context**, regardless of `memo` boundaries in between. Components that do not read it are not re-rendered by the context change (they may still render because their parent did).

```ts run
type Node = { name: string; memo?: boolean; reads?: string[]; children?: Node[] };
// Simulates one update: the component owning the provider re-renders with a new value.
function propagate(root: Node, ctx: string, valueChanged: boolean): string[] {
  const rendered: string[] = [];
  function walk(n: Node, parentRendered: boolean) {
    const readsCtx = (n.reads ?? []).includes(ctx) && valueChanged;
    const renders = readsCtx || (parentRendered && !n.memo);
    if (renders) rendered.push(n.name);
    (n.children ?? []).forEach(c => walk(c, renders));
  }
  walk(root, true);
  return rendered;
}
const tree: Node = { name: "ThemeProvider", children: [
  { name: "Layout", memo: true, children: [
    { name: "Header", reads: ["theme"], children: [{ name: "Logo" }] },
    { name: "Content", memo: true, children: [{ name: "Button", reads: ["theme"] }, { name: "Text" }] },
  ]},
]};
console.log("value changed:", propagate(tree, "theme", true).join(", "));
console.log("same value:   ", propagate(tree, "theme", false).join(", "));
```

`Logo` renders because its parent `Header` rendered; `Text` does not because `Content` is memo and did not read the context. Simplification: real propagation is lazy (React 19 marks consumers while rendering), but the set of rendered components is the same.

## Pitfalls

1. **New value object every render**: `<Ctx value={{ user, setUser }}>` re-renders all consumers whenever the provider's owner renders. Memoise with `useMemo`.
2. **One giant context**: a consumer reading only `theme` re-renders when `cart` changes. Split contexts by change frequency and by concern.
3. **No selectors**: `useContext` returns the whole value. Libraries such as `use-context-selector`, Zustand, Jotai or Redux give subscription with selectors.
4. **High-frequency values** (mouse position, form keystrokes, animation) in context cause wide re-renders. Use a store with `useSyncExternalStore`, or local state.

Context is good for low-frequency, widely needed values: theme, locale, auth user, feature flags, DI of services.

## Exercise: split the context

With one context holding `{ theme, cart }`, a cart change re-renders the theme-only `Navbar`. Change `reads` so `Navbar` reads only a `"theme"` context and `CartIcon` reads only a `"cart"` context, then propagate a `cart` change.

```ts exercise id=split-context
type Node = { name: string; memo?: boolean; reads?: string[]; children?: Node[] };
function propagate(root: Node, ctx: string): string[] {
  const out: string[] = [];
  const walk = (n: Node, parent: boolean) => {
    const r = (n.reads ?? []).includes(ctx) || (parent && !n.memo);
    if (r) out.push(n.name);
    (n.children ?? []).forEach(c => walk(c, r));
  };
  (root.children ?? []).forEach(c => walk(c, false));   // the provider's owner does not re-render here
  return out;
}
const tree: Node = { name: "Providers", children: [
  { name: "Navbar", memo: true, reads: ["app"] },       // TODO
  { name: "CartIcon", memo: true, reads: ["app"] },     // TODO
]};
console.log(propagate(tree, "cart").join(","));
```

```text expect id=split-context
CartIcon
```

```ts solution id=split-context
type Node = { name: string; memo?: boolean; reads?: string[]; children?: Node[] };
function propagate(root: Node, ctx: string): string[] {
  const out: string[] = [];
  const walk = (n: Node, parent: boolean) => {
    const r = (n.reads ?? []).includes(ctx) || (parent && !n.memo);
    if (r) out.push(n.name);
    (n.children ?? []).forEach(c => walk(c, r));
  };
  (root.children ?? []).forEach(c => walk(c, false));
  return out;
}
const tree: Node = { name: "Providers", children: [
  { name: "Navbar", memo: true, reads: ["theme"] },
  { name: "CartIcon", memo: true, reads: ["cart"] },
]};
console.log(propagate(tree, "cart").join(","));
```

## Interview check

**Q: What is "lifting state up"?**
> Moving state to the closest common ancestor of the components that need it, and passing it down with callbacks to change it, so there is one source of truth.

**Q: Does `memo` stop a context consumer from re-rendering?**
> No. Context changes reach every consumer directly; `memo` only stops renders caused by a parent re-rendering with equal props.

**Q: Why is Context not a replacement for Redux?**
> Context is a transport for a value. It has no selectors, middleware, devtools or update batching across slices; every consumer re-renders on every change. It suits low-frequency values.

**Q: How do you avoid prop drilling without context?**
> Composition: pass components as `children` or slot props so intermediate layers do not handle the data.

**Q: How do you reduce context re-renders?**
> Memoise the value, split contexts by concern and update frequency, separate state from dispatch, keep providers low in the tree, or move to a store with selector subscriptions.
