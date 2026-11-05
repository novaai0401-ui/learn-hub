---
title: useLayoutEffect, useRef and useId
description: Measuring before paint, refs as mutable boxes and DOM handles, callback refs with cleanup, and stable ids for accessibility.
minutes: 12
objectives:
  - Choose between useEffect and useLayoutEffect
  - Use refs for DOM access and for mutable values that should not trigger renders
  - Generate SSR-safe ids with useId
---

## Explain it like I'm 10

Three handy hooks. useLayoutEffect runs after the page is updated but before the screen is painted, so you can measure things and adjust without a flicker. useRef gives a box whose contents you can change without causing a re-render, often used to hold a DOM element. useId makes a unique id that matches between server and browser, useful for linking labels to inputs.

Think of a tailor. useLayoutEffect is measuring the customer before they look in the mirror. useRef is a pocket notebook you can scribble in without calling a meeting. useId is a matching ticket number for a coat and its hook.

Example: a tooltip measures its height in useLayoutEffect and moves up if it would go off screen, before anyone sees it jump.

**Words to know**
- **useLayoutEffect**: an effect that runs synchronously before paint.
- **useRef**: a mutable box { current } that persists across renders.
- **DOM ref**: a ref pointing at a real page element.
- **Callback ref**: a function React calls with the element when it attaches or detaches.
- **useImperativeHandle**: choosing what a parent sees through a ref.
- **useId**: a stable unique id for accessibility attributes.

## useLayoutEffect

Runs **synchronously after DOM mutations and before the browser paints**. Use it when you must measure layout and update before the user sees a flicker (tooltip positioning, scroll restoration).

```tsx
function Tooltip({ anchor, text }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  useLayoutEffect(() => {
    const h = ref.current!.getBoundingClientRect().height;
    setTop(anchor.top - h);        // re-render happens synchronously, before paint: no flicker
  }, [anchor]);
  return <div ref={ref} style={{ top }}>{text}</div>;
}
```

Costs: it blocks paint, and it does not run on the server. React 18 printed a warning when a component using it was server-rendered; React 19 removed that warning, but the effect still only runs on the client. Default to `useEffect`.

```ts run
const timeline: string[] = [];
function commit(useLayout: boolean) {
  timeline.length = 0;
  timeline.push("DOM mutated (tooltip at top=0)");
  if (useLayout) { timeline.push("layout effect measures, sets top=-40"); timeline.push("sync re-render + DOM mutated (top=-40)"); }
  timeline.push("PAINT");
  if (!useLayout) { timeline.push("passive effect measures, sets top=-40"); timeline.push("re-render + DOM mutated"); timeline.push("PAINT (user saw a jump)"); }
  return timeline.join(" | ");
}
console.log("useEffect:      ", commit(false));
console.log("useLayoutEffect:", commit(true));
```

## useRef

`useRef(initial)` returns the same `{ current }` object every render. Writing `ref.current` **does not** trigger a render.

Uses:
- DOM handles: `<input ref={inputRef} />`, then `inputRef.current?.focus()` in an effect or handler.
- Mutable instance values: timer ids, previous value, latest callback, "is mounted", abort controllers.

Rules: do not read or write `ref.current` during render (except lazy init), because it makes render impure and the compiler cannot reason about it.

```tsx
function usePrevious<T>(value: T) {
  const ref = useRef<T | undefined>(undefined);
  useEffect(() => { ref.current = value; });
  return ref.current;              // reading during render: classic pattern, but prefer storing prev in state
}
```

React 19 changes:
- `ref` is a **regular prop** on function components, so `forwardRef` is no longer needed (still supported, to be deprecated).
- **Callback refs may return a cleanup** function, called when the node detaches.
- `useRef()` requires an argument in the React 19 types.

```tsx
function Input({ ref, ...props }: React.ComponentProps<"input">) {   // React 19
  return <input ref={ref} {...props} />;
}
<div ref={node => { const ro = new ResizeObserver(onResize); ro.observe(node!); return () => ro.disconnect(); }} />
```

## forwardRef in React 19

`forwardRef` was **not removed** in React 19. Function components now receive `ref` as an ordinary prop, so new code does not need it; `forwardRef` still works, the React 19 blog says it will be deprecated and removed in a future version, and a codemod rewrites it. Two practical consequences:
- A component library that must support React 18 consumers keeps `forwardRef` (or ships both), because on 18 `ref` is stripped from props.
- Class components are unchanged: `ref` on a class still points at the instance and is not passed as a prop.

```tsx
// React 18 style (still valid in 19)
const Input = forwardRef<HTMLInputElement, Props>(function Input(props, ref) { return <input ref={ref} {...props} />; });
// React 19 style
function Input({ ref, ...props }: Props & { ref?: React.Ref<HTMLInputElement> }) { return <input ref={ref} {...props} />; }
```

## useImperativeHandle

`useImperativeHandle(ref, createHandle, deps?)` sets the parent's ref to the object you return instead of the DOM node, so a component exposes a **narrow imperative API** (`focus`, `scrollToRow`, `play`) and keeps its DOM private. React assigns the handle during the layout phase (same timing as ref attachment), sets it back to `null` on unmount, and recreates it when `deps` change.

```tsx
function VideoPlayer({ ref, src }: { ref?: React.Ref<PlayerHandle>; src: string }) {
  const video = useRef<HTMLVideoElement>(null);
  useImperativeHandle(ref, () => ({
    play: () => video.current!.play(),
    pause: () => video.current!.pause(),
  }), []);
  return <video ref={video} src={src} />;
}
// parent: playerRef.current?.play()   (no access to the <video> element itself)
```

Use it for things that are naturally imperative (focus, scroll, media, animations, third-party widgets). Do not use it to read or set data that could be props: `ref.current.setValue(x)` is a controlled prop in disguise.

```ts run
// Model: a ref object receives either the DOM node or the handle; refs never cause renders.
type Ref<T> = { current: T | null };
let renders = 0;
const node = { tag: "video", playing: false, src: "a.mp4" };
function attach<T>(ref: Ref<T>, value: T | null) { ref.current = value; }   // commit-time assignment
const domRef: Ref<typeof node> = { current: null };
const handleRef: Ref<{ play(): void; pause(): void }> = { current: null };
function commitPlayer(exposeHandle: boolean) {
  renders++;
  if (exposeHandle) attach(handleRef, { play: () => { node.playing = true; }, pause: () => { node.playing = false; } });
  else attach(domRef, node);
}
commitPlayer(false);
commitPlayer(true);
handleRef.current!.play();
console.log("raw node exposed:", domRef.current === node, "| handle keys:", Object.keys(handleRef.current!).join(","));
console.log("playing:", node.playing, "| renders:", renders, "| handle has src:", "src" in handleRef.current!);
attach(handleRef, null);                       // unmount
console.log("after unmount:", handleRef.current);
```

## Refs vs state, precisely

| | `useRef` | `useState` |
|---|---|---|
| Changing it re-renders | no | yes (unless `Object.is`-equal) |
| Value visible in the current render after a change | yes, immediately (mutable box) | no, next render (snapshot) |
| Safe to read during render | no (except lazy init) | yes |
| Use for | DOM nodes, timer ids, latest callback, instance flags | anything that affects output |

If the UI must show it, it is state. If only event handlers and effects need it, it is a ref.

## useId

```tsx
function Field({ label }: { label: string }) {
  const id = useId();                     // ":r1:" in 18 and 19.0, "«r1»" in 19.1, "_r_1_" in 19.2: never parse it
  return <><label htmlFor={id}>{label}</label><input id={id} aria-describedby={`${id}-hint`} /></>;
}
```

The format has changed twice in the 19 line, per the React changelog: 19.1 switched from `:r123:` to `«r123»`, and 19.2 switched to underscores (`_r_123_`, with a capital `_R_` prefix for ids generated during server rendering) so the id is a valid CSS selector and `view-transition-name`. Use `identifierPrefix` on `createRoot`/`hydrateRoot` and the server renderer when several React roots share a page.

It is derived from the component's **position in the tree**, so server and client generate the same id and hydration matches. A global counter would not: render order differs between server and client (and across Suspense boundaries). Do not use `useId` for list keys.

## Exercise: a ref that does not re-render

`renderCount` should count renders: the component re-renders only when `setState` is called. Here, clicks are counted in state, causing extra renders. Count clicks in the ref instead, so after 3 clicks there is still only 1 render.

```ts exercise id=ref-no-render
let renders = 0;
let stateClicks = 0;
const ref = { current: 0 };
function render() { renders++; }
function setClicks(n: number) { stateClicks = n; render(); }
function onClick() {
  setClicks(stateClicks + 1); // TODO: use ref.current instead (no render)
}
render();           // mount
onClick(); onClick(); onClick();
console.log(`renders=${renders} clicks=${ref.current || stateClicks}`);
```

```text expect id=ref-no-render
renders=1 clicks=3
```

```ts solution id=ref-no-render
let renders = 0;
let stateClicks = 0;
const ref = { current: 0 };
function render() { renders++; }
function setClicks(n: number) { stateClicks = n; render(); }
function onClick() {
  ref.current++;
}
render();
onClick(); onClick(); onClick();
console.log(`renders=${renders} clicks=${ref.current || stateClicks}`);
```

## Exercise: expose a narrow handle

Implement `useImperativeHandleModel(ref, create)` so the parent's ref receives `create()`'s result, then make `create` expose only `focus` and `clear` for the input model. The check prints what the parent can reach.

```ts exercise id=imperative-handle
type Ref<T> = { current: T | null };
const input = { value: "draft", focused: false, secret: "internal" };
function useImperativeHandleModel<T>(ref: Ref<T>, create: () => T) {
  // TODO: assign the handle to ref.current
}
const ref: Ref<any> = { current: null };
useImperativeHandleModel(ref, () => input);   // TODO: return { focus, clear } instead of the raw node
ref.current?.focus?.(); ref.current?.clear?.();
console.log(Object.keys(ref.current ?? {}).join(","), input.focused, JSON.stringify(input.value));
```

```text expect id=imperative-handle
focus,clear true ""
```

```ts solution id=imperative-handle
type Ref<T> = { current: T | null };
const input = { value: "draft", focused: false, secret: "internal" };
function useImperativeHandleModel<T>(ref: Ref<T>, create: () => T) {
  ref.current = create();
}
const ref: Ref<any> = { current: null };
useImperativeHandleModel(ref, () => ({
  focus: () => { input.focused = true; },
  clear: () => { input.value = ""; },
}));
ref.current?.focus?.(); ref.current?.clear?.();
console.log(Object.keys(ref.current ?? {}).join(","), input.focused, JSON.stringify(input.value));
```

## Interview check

**Q: useEffect vs useLayoutEffect?**
> Both run after DOM mutations. `useLayoutEffect` runs synchronously before paint (for measuring and avoiding flicker) and blocks the frame; `useEffect` runs after paint. Default to `useEffect`.

**Q: When would you use a ref instead of state?**
> For values that must persist across renders but do not affect what is rendered: timer ids, abort controllers, latest callbacks, DOM nodes.

**Q: How does React 19 change ref forwarding? Was `forwardRef` removed?**
> Function components receive `ref` as a normal prop, so `forwardRef` is unnecessary for new code, and callback refs can return a cleanup. `forwardRef` was not removed: it still works in 19 and is slated for deprecation later; libraries supporting React 18 keep it.

**Q: What does `useImperativeHandle` do and when is it justified?**
> It replaces what the parent's ref receives with an object you build, set during commit and nulled on unmount, so you expose a few imperative methods (focus, scroll, play) instead of the DOM node. Use it only for inherently imperative actions, not for data flow.

**Q: Why does `useId` exist instead of a counter?**
> Ids must match between server render and client hydration. `useId` derives the id from tree position, which is stable across both; a counter depends on render order.
