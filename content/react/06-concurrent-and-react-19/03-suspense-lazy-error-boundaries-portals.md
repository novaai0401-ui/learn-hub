---
title: Suspense, lazy, error boundaries and portals
description: How Suspense catches thrown promises, code splitting with lazy, catching render errors, and rendering outside the parent DOM node.
minutes: 15
objectives:
  - Explain the Suspense protocol and fallback behaviour
  - Code-split routes and heavy components with lazy
  - Write an error boundary and list what it cannot catch
  - Use portals for modals and know how events bubble through them
---

## Explain it like I'm 10

Four tools. Suspense shows a fallback, like a spinner, while part of the screen is waiting for something. lazy loads a component's code only when it is needed. Error boundaries catch crashes during rendering and show a backup screen instead of a blank page. Portals let a component draw somewhere else on the page, like a popup at the top level.

Think of a restaurant. Suspense is "your table is being prepared, please wait here". lazy is the chef only fetching ingredients when you order. An error boundary is a manager stepping in when a dish is dropped. A portal is a waiter delivering your drink to the garden even though you ordered at the bar.

Example: <Suspense fallback="Loading..."> around a lazy Settings page shows "Loading..." until its code arrives.

**Words to know**
- **Suspense**: a boundary that shows a fallback while children wait.
- **lazy**: loads a component's code on demand.
- **Code splitting**: breaking the app's code into smaller files loaded when needed.
- **Error boundary**: a component that catches render errors below it.
- **Portal**: rendering children into a different DOM node.

## Suspense

```tsx
<Suspense fallback={<Spinner />}>
  <Comments postId={id} />      {/* suspends while its data or code loads */}
</Suspense>
```

A component "suspends" by **throwing a promise** (internally; via `lazy`, `use(promise)` or a Suspense-enabled library). React catches it at the nearest `<Suspense>`, shows the fallback, and retries when the promise settles. You never throw promises yourself in app code.

```ts run
// Model: render a tree; a child that is not ready throws a promise; the boundary shows its fallback.
const cache = new Map<string, { status: "pending" | "done"; value?: string; promise?: Promise<void> }>();
function read(key: string, ms: number): string {
  let e = cache.get(key);
  if (!e) {
    const entry: { status: "pending" | "done"; value?: string; promise?: Promise<void> } = { status: "pending" };
    entry.promise = new Promise<void>(r => setTimeout(() => { entry.status = "done"; entry.value = `${key} data`; r(); }, ms));
    cache.set(key, entry); e = entry;
  }
  if (e.status === "pending") throw e.promise;      // suspend
  return e.value!;
}
function Comments() { return `<ul>${read("comments", 10)}</ul>`; }
function renderBoundary(child: () => string, fallback: string): { html: string; wait?: Promise<void> } {
  try { return { html: child() }; }
  catch (x) { if (x instanceof Promise) return { html: fallback, wait: x }; throw x; }
}
let r = renderBoundary(Comments, "<Spinner/>");
console.log("first render:", r.html);
await r.wait;                                       // React retries when the promise resolves
r = renderBoundary(Comments, "<Spinner/>");
console.log("retry:", r.html);
```

Behaviour to know:
- Sibling components inside one boundary reveal **together**. Nest boundaries to reveal progressively.
- If an update suspends content that is already visible, React shows the fallback again, unless the update is a **transition**, in which case React keeps the old UI (and `isPending` is true).
- React 19: siblings of a suspended component are no longer pre-rendered before the fallback commits (fallback shows sooner), then they are pre-warmed.
- On the server (streaming SSR, React 18+), each boundary streams its HTML when ready and hydrates selectively.

## lazy and code splitting

```tsx
const Settings = lazy(() => import("./Settings"));     // must resolve to a module with a default export

<Suspense fallback={<PageSkeleton />}>
  <Routes><Route path="/settings" element={<Settings />} /></Routes>
</Suspense>
```

- Declare `lazy` at **module level**; inside a component it creates a new type each render and remounts.
- Split by route first, then by heavy, rarely used widgets (editors, charts). Prefetch on hover/intent (`import()` early).
- The bundler (webpack, Vite/Rollup, Turbopack) turns each `import()` into a separate chunk.

## Error boundaries

Only class components can be boundaries (there is still no hook equivalent in React 19); most teams use `react-error-boundary`.

```tsx
class ErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { error: Error | null }> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }      // render phase: show fallback
  componentDidCatch(error: Error, info: ErrorInfo) { report(error, info.componentStack); } // commit phase: log
  render() { return this.state.error ? this.props.fallback : this.props.children; }
}
```

They catch errors thrown **during rendering, in lifecycle methods and in constructors** of the tree below. They do **not** catch:
- errors in event handlers (use try/catch),
- async code (`setTimeout`, promise callbacks) unless you rethrow them into render (e.g. `setState(() => { throw err; })`),
- errors in the boundary itself,
- server-side rendering errors (handled by the framework).

Since React 16 an uncaught render error **unmounts the whole root**. React 19 adds `createRoot(el, { onCaughtError, onUncaughtError, onRecoverableError })` for reporting, and logs each error once instead of rethrowing.

```ts run
// Model: nearest boundary above the failing component handles the error.
type Node = { name: string; boundary?: boolean; throws?: boolean; children?: Node[] };
function render(n: Node, path: string[] = []): string {
  try {
    if (n.throws) throw new Error(`${n.name} crashed`);
    return `${n.name}(${(n.children ?? []).map(c => render(c, [...path, n.name])).join(",")})`;
  } catch (e) {
    if (n.boundary) return `${n.name}[fallback: ${(e as Error).message}]`;
    throw e;
  }
}
const app: Node = { name: "App", children: [
  { name: "Sidebar", boundary: true, children: [{ name: "Widget", throws: true }] },
  { name: "Main", children: [{ name: "Feed" }] },
]};
console.log(render(app));
```

## Portals

```tsx
function Modal({ children, onClose }: Props) {
  return createPortal(
    <div role="dialog" aria-modal="true" className="backdrop" onClick={onClose}>{children}</div>,
    document.body,
  );
}
```

The DOM node lives in `document.body` (escaping `overflow: hidden` and stacking contexts), but **React context and synthetic events follow the React tree**: a click inside the portal bubbles to React ancestors of `<Modal>`, not to DOM ancestors of `body`. For modals, consider the native `<dialog>` element with `showModal()`, which provides focus trapping and the top layer.

## Exercise: boundary placement

Using the error-boundary model, mark exactly one node as a boundary so that `Widget`'s crash leaves `Main` rendered and the output is the expected string.

```ts exercise id=boundary-placement
type Node = { name: string; boundary?: boolean; throws?: boolean; children?: Node[] };
function render(n: Node): string {
  try {
    if (n.throws) throw new Error(`${n.name} crashed`);
    return `${n.name}(${(n.children ?? []).map(render).join(",")})`;
  } catch (e) {
    if (n.boundary) return `${n.name}[fallback]`;
    throw e;
  }
}
const app: Node = { name: "App", boundary: true, children: [   // TODO: move the boundary
  { name: "Panel", children: [{ name: "Widget", throws: true }, { name: "Ok" }] },
  { name: "Main" },
]};
console.log(render(app));
```

```text expect id=boundary-placement
App(Panel[fallback],Main())
```

```ts solution id=boundary-placement
type Node = { name: string; boundary?: boolean; throws?: boolean; children?: Node[] };
function render(n: Node): string {
  try {
    if (n.throws) throw new Error(`${n.name} crashed`);
    return `${n.name}(${(n.children ?? []).map(render).join(",")})`;
  } catch (e) {
    if (n.boundary) return `${n.name}[fallback]`;
    throw e;
  }
}
const app: Node = { name: "App", children: [
  { name: "Panel", boundary: true, children: [{ name: "Widget", throws: true }, { name: "Ok" }] },
  { name: "Main" },
]};
console.log(render(app));
```

## Interview check

**Q: How does Suspense know a component is loading?**
> The component throws a promise during render (via `lazy`, `use`, or a Suspense-aware data library). React catches it at the nearest boundary, renders the fallback, and retries on resolution.

**Q: What do error boundaries not catch?**
> Errors in event handlers, asynchronous callbacks, server rendering, and the boundary's own render. Handle those with try/catch or by setting error state.

**Q: Why must `lazy` be called at module scope?**
> Each `lazy()` call creates a new component type; inside render it would remount and refetch every time.

**Q: Do events from a portal bubble to the parent React component?**
> Yes. Synthetic events and context follow the React tree, not the DOM tree.

**Q: How does a transition change Suspense behaviour?**
> If a transition causes already-shown content to suspend, React keeps showing the previous UI instead of the fallback until the new content is ready.
