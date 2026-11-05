---
title: Class components, lifecycles and synthetic events
description: The class lifecycle methods interviewers still ask about, their hook equivalents, error-boundary methods, and how React's synthetic event system delegates from the root container.
minutes: 15
objectives:
  - Order the mount, update and unmount lifecycle methods of parent and child class components
  - Map each lifecycle method to its hook equivalent and explain where the mapping is imperfect
  - Explain event delegation at the root (React 17+), synthetic events and the capture/bubble order with native listeners
---

## Explain it like I'm 10

Before hooks, React components were often classes with special methods that run at certain moments: when first shown, after updates, and before removal. Interviews still ask about them. React also wraps browser events in its own event objects and listens at the top of the app rather than on every element.

Think of a pet's life: arriving home (mount), daily check-ups (update), and saying goodbye (unmount). Each stage has its own checklist method.

Example: componentDidMount fetches data once when shown; the hook version is useEffect with an empty dependency list. A click on a button is caught by one listener at the app root, and React works out which component should get it.

**Words to know**
- **Class component**: a component written as a class with a render method.
- **Lifecycle method**: a method called at a stage, like componentDidMount.
- **Error boundary**: a class component that catches errors from children while rendering.
- **Synthetic event**: React's wrapper around a browser event.
- **Event delegation**: listening on one parent (the root container) for many children's events.

## Why classes still come up

New code uses function components, but large codebases still have class components, error boundaries **must** be classes, and interviewers use lifecycles to test whether you understand render vs commit.

```tsx
class Clock extends React.Component<{ tz: string }, { now: number }> {
  state = { now: Date.now() };
  private id?: number;
  componentDidMount() { this.id = window.setInterval(() => this.setState({ now: Date.now() }), 1000); }
  componentDidUpdate(prev: { tz: string }) { if (prev.tz !== this.props.tz) this.log(); }
  componentWillUnmount() { clearInterval(this.id); }
  render() { return <time>{format(this.state.now, this.props.tz)}</time>; }
}
```

`this.setState(partial)` **shallow-merges** into state (hooks' setter replaces). `this.setState(fn)` is the updater form. Methods are not auto-bound: pass `onClick={this.handle}` only if `handle` is an arrow class field or bound in the constructor, otherwise `this` is `undefined` inside it.

## The lifecycle, by phase

| Phase | Method | Runs in | Use for |
|---|---|---|---|
| Mount | `constructor` | render phase | init state, bind methods. No side effects |
| Mount/update | `static getDerivedStateFromProps(props, state)` | render phase | rare: state that must follow a prop. Returns a state patch or `null` |
| Update | `shouldComponentUpdate(nextProps, nextState)` | render phase | return `false` to skip render (`PureComponent` does a shallow compare) |
| Mount/update | `render` | render phase | pure description |
| Update | `getSnapshotBeforeUpdate(prevProps, prevState)` | commit, before DOM mutation | read layout (scroll position) before it changes; value goes to `componentDidUpdate` |
| Mount | `componentDidMount` | commit, after DOM mutation | subscriptions, fetch, measure |
| Update | `componentDidUpdate(prevProps, prevState, snapshot)` | commit | react to prop changes, compare with `prev*` |
| Unmount | `componentWillUnmount` | commit | cleanup |
| Error | `static getDerivedStateFromError(error)` | render phase | return state that renders the fallback |
| Error | `componentDidCatch(error, info)` | commit | log to monitoring (`info.componentStack`) |

The `UNSAFE_componentWillMount`, `UNSAFE_componentWillReceiveProps` and `UNSAFE_componentWillUpdate` methods ran in the render phase, so with concurrent rendering they can run several times for one commit. That is why they were renamed in 16.3 and why StrictMode warns about them.

Hook equivalents:

| Class | Hooks | Caveat |
|---|---|---|
| `componentDidMount` + `componentWillUnmount` | `useEffect(() => { ...; return cleanup }, [])` | effects run after paint; use `useLayoutEffect` for the exact timing of `didMount` |
| `componentDidUpdate` with a prop check | `useEffect(..., [prop])` | the effect also runs on mount; compare with a previous-value ref if mount must be excluded |
| `shouldComponentUpdate` / `PureComponent` | `React.memo` | `memo` compares props only; own state changes always render |
| `getDerivedStateFromProps` | set state during render with a guard, or a `key` | usually a smell: derive the value or reset with `key` |
| `getSnapshotBeforeUpdate` | none | read in `useLayoutEffect` before you change the layout yourself |
| `getDerivedStateFromError` / `componentDidCatch` | none in React 19 | write one class boundary, or use `react-error-boundary` |

## Lifecycle order model

The model renders parent then child (render phase, top-down) and runs commit methods child-first, the way React completes fibers bottom-up.

```ts run
type Cls = { name: string; child?: Cls; scu?: boolean };
const log: string[] = [];
function mount(c: Cls) {
  log.push(`${c.name} constructor`, `${c.name} getDerivedStateFromProps`, `${c.name} render`);
  if (c.child) mount(c.child);
}
function didMount(c: Cls) { if (c.child) didMount(c.child); log.push(`${c.name} componentDidMount`); }
function update(c: Cls): Cls[] {                       // returns the components that rendered
  log.push(`${c.name} getDerivedStateFromProps`, `${c.name} shouldComponentUpdate`);
  if (c.scu === false) return [];
  log.push(`${c.name} render`);
  return [...(c.child ? update(c.child) : []), c];   // child-first list for the commit
}
const tree: Cls = { name: "Parent", child: { name: "Child" } };
mount(tree); didMount(tree);
log.push("-- parent setState --");
const rendered = update(tree);
rendered.forEach(c => log.push(`${c.name} getSnapshotBeforeUpdate`));
rendered.forEach(c => log.push(`${c.name} componentDidUpdate`));
console.log(log.join("\n"));
```

Simplification: `getSnapshotBeforeUpdate` only runs for classes that define it, and React calls `getDerivedStateFromProps` only when the class declares it. The relative order is what interviewers ask about.

## Exercise: predict the update order

The child now returns `false` from `shouldComponentUpdate`. Write the methods that run, in order, when the parent calls `setState`. Both classes define every method.

```ts exercise id=lifecycle-order
const prediction: string[] = [
  // TODO: e.g. "Parent getDerivedStateFromProps", ...
];
const truth = [
  "Parent getDerivedStateFromProps", "Parent shouldComponentUpdate", "Parent render",
  "Child getDerivedStateFromProps", "Child shouldComponentUpdate",
  "Parent getSnapshotBeforeUpdate", "Parent componentDidUpdate",
];
console.log(prediction.join("|") === truth.join("|") ? "correct" : `wrong: got ${prediction.length} steps`);
```

```text expect id=lifecycle-order
correct
```

```ts solution id=lifecycle-order
const prediction: string[] = [
  "Parent getDerivedStateFromProps", "Parent shouldComponentUpdate", "Parent render",
  "Child getDerivedStateFromProps", "Child shouldComponentUpdate",
  "Parent getSnapshotBeforeUpdate", "Parent componentDidUpdate",
];
const truth = [
  "Parent getDerivedStateFromProps", "Parent shouldComponentUpdate", "Parent render",
  "Child getDerivedStateFromProps", "Child shouldComponentUpdate",
  "Parent getSnapshotBeforeUpdate", "Parent componentDidUpdate",
];
console.log(prediction.join("|") === truth.join("|") ? "correct" : `wrong: got ${prediction.length} steps`);
```

`getDerivedStateFromProps` runs **before** `shouldComponentUpdate`, so it runs even for a child that then skips. The skipped child has no snapshot and no `componentDidUpdate`.

## Synthetic events and delegation

React does not attach a listener to each element. At `createRoot(container)` it attaches **one listener per event type to the root container**, for both the capture and bubble phases. When a native event reaches the container, React finds the fiber for `event.target`, collects the `onXxxCapture` and `onXxx` props on the path to the root, and calls them with a **SyntheticEvent**: a cross-browser wrapper with `stopPropagation`, `preventDefault`, `nativeEvent`, `currentTarget`.

| Version | Change |
|---|---|
| 16 and earlier | listeners on `document`; synthetic events were **pooled** (fields nulled after the handler, so `e.persist()` was needed in async code) |
| 17 | listeners on the **root container**, which lets two React versions or micro-frontends nest without one stopping the other's events; pooling removed; `onScroll` no longer bubbles; `onFocus`/`onBlur` use native `focusin`/`focusout` |
| 18/19 | same model; the event's priority (discrete click vs continuous mousemove) sets the update's lane |

Consequences interviewers probe:
- A native listener added with `addEventListener` on an element **inside** the root runs **before** React's bubble handlers, because the native event reaches that element before it reaches the container.
- If that native listener calls `e.stopPropagation()`, React's `onClick` handlers never run (the event never reaches the root), but `onClickCapture` handlers already ran in the capture phase.
- A `document` listener runs **after** React's handlers; calling `e.stopPropagation()` in a React handler now stops it (in React 16 it could not, because both lived on `document`).
- Events from a portal bubble through the **React** tree, because React walks fibers, not DOM ancestors.

```ts run
// Model of one click on <button> inside <div id="outer"> inside the root container.
const log: string[] = [];
type El = { name: string; parent?: El; onClick?: () => void; onClickCapture?: () => void; native?: (e: Ev) => void };
type Ev = { stopped: boolean };
const root: El = { name: "root" };
const outer: El = { name: "outer", parent: root, onClick: () => log.push("React outer onClick"), onClickCapture: () => log.push("React outer onClickCapture"), native: () => log.push("native outer listener") };
const button: El = { name: "button", parent: outer, onClick: () => log.push("React button onClick") };
const path = (t: El) => { const p: El[] = []; for (let n: El | undefined = t; n; n = n.parent) p.push(n); return p; };   // target -> root

function click(target: El) {
  const e: Ev = { stopped: false };
  const ancestors = path(target);
  // Native capture phase reaches the root first: React runs all capture handlers (root -> target)
  [...ancestors].reverse().forEach(n => n.onClickCapture?.());
  // Native bubble phase: target -> root; native listeners fire on the way up
  for (const n of ancestors) {
    if (n === root) {                       // React's bubble listener on the container
      for (const f of ancestors) { if (e.stopped) break; f.onClick?.(); }
      break;
    }
    n.native?.(e);
    if (e.stopped) { log.push("(native stopPropagation: React bubble handlers skipped)"); break; }
  }
  log.push("document listener: " + (e.stopped ? "skipped" : "runs"));
}
click(button);
console.log(log.join("\n"));
```

Simplification: React registers capture listeners as native capture listeners on the container, so they run during the native capture phase. The model plays that phase first, then bubbling.

## Exercise: React's dispatch order

Implement `dispatch(path, stopAt)`. `path` lists the nodes from the target up to the root, each with optional `capture` and `bubble` handler names. Run capture handlers from root to target, then bubble handlers from target to root, and stop everything after the handler named `stopAt` (it called `e.stopPropagation()`). Return the names that ran.

```ts exercise id=event-dispatch
type N = { capture?: string; bubble?: string };
function dispatch(path: N[], stopAt?: string): string[] {
  // TODO
  return [];
}
const path: N[] = [
  { bubble: "button.onClick" },
  { capture: "card.onClickCapture", bubble: "card.onClick" },
  { capture: "page.onClickCapture", bubble: "page.onClick" },
];
console.log(dispatch(path).join(" > "));
console.log(dispatch(path, "card.onClick").join(" > "));
console.log(dispatch(path, "page.onClickCapture").join(" > "));
```

```text expect id=event-dispatch
page.onClickCapture > card.onClickCapture > button.onClick > card.onClick > page.onClick
page.onClickCapture > card.onClickCapture > button.onClick > card.onClick
page.onClickCapture
```

```ts solution id=event-dispatch
type N = { capture?: string; bubble?: string };
function dispatch(path: N[], stopAt?: string): string[] {
  const ran: string[] = [];
  const order = [
    ...[...path].reverse().map(n => n.capture),
    ...path.map(n => n.bubble),
  ].filter((h): h is string => !!h);
  for (const h of order) {
    ran.push(h);
    if (h === stopAt) break;
  }
  return ran;
}
const path: N[] = [
  { bubble: "button.onClick" },
  { capture: "card.onClickCapture", bubble: "card.onClick" },
  { capture: "page.onClickCapture", bubble: "page.onClick" },
];
console.log(dispatch(path).join(" > "));
console.log(dispatch(path, "card.onClick").join(" > "));
console.log(dispatch(path, "page.onClickCapture").join(" > "));
```

Stopping in a capture handler stops the target and all bubble handlers too, the same as the DOM.

## Interview check

**Q: In what order do lifecycle methods run when a parent with a child mounts?**
> Parent constructor, getDerivedStateFromProps, render; then the same for the child; then the child's componentDidMount, then the parent's. Render goes top-down, commit methods run child-first.

**Q: What is `getSnapshotBeforeUpdate` for, and what is its hook equivalent?**
> It runs in the commit phase just before DOM mutations, so it can read layout such as scroll height; its return value is passed to componentDidUpdate. There is no hook equivalent; the usual workaround is reading in `useLayoutEffect` before changing layout, or keeping the class.

**Q: `getDerivedStateFromError` vs `componentDidCatch`?**
> The first is static, runs during render, and returns the state that switches to the fallback UI. The second runs in commit with the error and component stack and is for side effects such as logging. A boundary usually implements both.

**Q: What changed about events in React 17?**
> Delegation moved from `document` to the root container, synthetic event pooling was removed, `onScroll` stopped bubbling and focus events switched to `focusin`/`focusout`. Nested React roots and different React versions on one page became safe.

**Q: Why can a native `stopPropagation` break React's onClick?**
> React's bubble handlers run from one listener on the root container. A native listener on an element inside the root that stops propagation prevents the event from reaching the container, so React never dispatches the bubble phase.
