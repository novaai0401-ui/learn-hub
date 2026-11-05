---
title: Why components re-render
description: A systematic method for diagnosing re-renders, the cheap structural fixes that beat memoisation, and when memo is the right tool.
minutes: 14
objectives:
  - Trace any re-render to state, parent, context or a store subscription
  - Apply structural fixes first (move state down, lift content up)
  - Decide when memo, useMemo and useCallback are justified
---

## Explain it like I'm 10

A component re-renders when its own state changes, when its parent re-renders, when a context it reads changes, or when a hook it uses tells it to. Many unnecessary re-renders can be removed by rearranging components, before reaching for memoisation.

Think of a family dinner. If the parent at the head of the table stands up, everyone at the table stands up too. Seat the busy toddler at their own little table, and the others can stay sitting.

Example: a parent holds the mouse position and also renders a slow chart. Every mouse move re-renders the chart. Moving the mouse state into a small child component stops that.

**Words to know**
- **Re-render**: React calling a component function again.
- **Parent re-render**: by default, children re-render when their parent does.
- **Structural fix**: moving state down or passing children to limit re-renders.
- **memo**: skips re-rendering if props are unchanged.

## The four causes (again, because interviews hinge on it)

1. The component's own state changed.
2. Its parent re-rendered (and it is not memoised with equal props).
3. A context it reads changed.
4. An external store subscription (`useSelector`, Zustand selector, `useSyncExternalStore`) produced a new value.

Re-rendering is usually fine. It becomes a problem when an expensive subtree re-renders on a high-frequency update (keystrokes, scroll, drag, timers) and you can measure the cost.

## Structural fixes before memo

**1. Move state down.** Isolate fast-changing state in the component that needs it.

```tsx
// Before: typing re-renders <ExpensiveChart/>
function Page() { const [q, setQ] = useState(""); return <><input value={q} onChange={e => setQ(e.target.value)} /><ExpensiveChart /></>; }
// After
function SearchBox() { const [q, setQ] = useState(""); return <input value={q} onChange={e => setQ(e.target.value)} />; }
function Page() { return <><SearchBox /><ExpensiveChart /></>; }
```

**2. Lift content up (children as props).** The stateful wrapper receives the expensive tree as `children`; its own re-render does not recreate those elements.

```tsx
function ScrollTracker({ children }: { children: ReactNode }) {
  const [y, setY] = useState(0);
  useEffect(() => { const f = () => setY(scrollY); addEventListener("scroll", f); return () => removeEventListener("scroll", f); }, []);
  return <div><ProgressBar y={y} />{children}</div>;      // children element is the same object: React skips it
}
<ScrollTracker><ExpensiveArticle /></ScrollTracker>
```

```ts run
// Why "children as props" works: React bails out of a child when the element object is identical.
type El = { type: string; props: object };
let elementsCreated = 0;
const make = (type: string): El => { elementsCreated++; return { type, props: {} }; };

function renderWrapper(children: El | null, inline: boolean, prev: El | null) {
  const child = inline ? make("ExpensiveArticle") : children!;    // inline creates a new element each render
  return { child, skipped: child === prev };
}
const fromParent = make("ExpensiveArticle");                       // created once by the parent
let prev: El | null = null;
const results: boolean[] = [];
for (let i = 0; i < 3; i++) { const r = renderWrapper(fromParent, false, prev); results.push(r.skipped); prev = r.child; }
let prevInline: El | null = null;
const inlineResults: boolean[] = [];
for (let i = 0; i < 3; i++) { const r = renderWrapper(null, true, prevInline); inlineResults.push(r.skipped); prevInline = r.child; }
console.log("children prop skipped:", results.join(","), "| inline skipped:", inlineResults.join(","));
```

**3. Stabilise what goes into context** (memoised value, split contexts) and **select narrowly** from stores (`useSelector(s => s.cart.count)` rather than `s => s.cart`).

## Then memo, deliberately

```tsx
const Row = memo(function Row({ item, onToggle }: { item: Todo; onToggle: (id: string) => void }) { ... });
function List({ items }: { items: Todo[] }) {
  const dispatch = useAppDispatch();
  const onToggle = useCallback((id: string) => dispatch(toggled(id)), [dispatch]);  // stable
  return items.map(i => <Row key={i.id} item={i} onToggle={onToggle} />);
}
```

With immutable updates, toggling one todo creates one new `item` object; the other rows get identical props and skip. Pair `memo` with stable callbacks and normalised data or it is wasted.

With the **React Compiler** enabled, these memoisations are inserted automatically; the structural fixes still help because they reduce work the compiler cannot avoid (state placed too high).

## Exercise: count row renders

`items` is updated immutably by toggling item 2. With `memo` (shallow compare of `item` and `onToggle`), count how many rows re-render. Use a stable `onToggle` to make it 1.

```ts exercise id=row-renders
type Todo = { id: number; done: boolean };
let rowRenders = 0;
const prevProps = new Map<number, { item: Todo; onToggle: unknown }>();
function renderRow(item: Todo, onToggle: unknown) {
  const p = prevProps.get(item.id);
  if (p && p.item === item && p.onToggle === onToggle) return;   // memo bail-out
  rowRenders++;
  prevProps.set(item.id, { item, onToggle });
}
const stable = (id: number) => id;
function renderList(items: Todo[]) {
  const onToggle = (id: number) => id;   // TODO: use the stable callback
  items.forEach(i => renderRow(i, onToggle));
}
let items: Todo[] = [{ id: 1, done: false }, { id: 2, done: false }, { id: 3, done: false }];
renderList(items);
rowRenders = 0;
items = items.map(t => (t.id === 2 ? { ...t, done: true } : t));
renderList(items);
console.log("rows re-rendered:", rowRenders);
```

```text expect id=row-renders
rows re-rendered: 1
```

```ts solution id=row-renders
type Todo = { id: number; done: boolean };
let rowRenders = 0;
const prevProps = new Map<number, { item: Todo; onToggle: unknown }>();
function renderRow(item: Todo, onToggle: unknown) {
  const p = prevProps.get(item.id);
  if (p && p.item === item && p.onToggle === onToggle) return;
  rowRenders++;
  prevProps.set(item.id, { item, onToggle });
}
const stable = (id: number) => id;
function renderList(items: Todo[]) {
  const onToggle = stable;
  items.forEach(i => renderRow(i, onToggle));
}
let items: Todo[] = [{ id: 1, done: false }, { id: 2, done: false }, { id: 3, done: false }];
renderList(items);
rowRenders = 0;
items = items.map(t => (t.id === 2 ? { ...t, done: true } : t));
renderList(items);
console.log("rows re-rendered:", rowRenders);
```

## Interview check

**Q: A component re-renders "for no reason". How do you investigate?**
> Use React DevTools Profiler with "record why each component rendered": it reports hook/state change, props change (which ones) or parent render. Then fix the cause: state placement, unstable props, context value or a broad selector.

**Q: What is cheaper than memo for avoiding re-renders?**
> Moving state down to the component that uses it, and passing expensive subtrees as `children` from a parent that does not re-render.

**Q: Why do props "change" when the values look the same?**
> New object, array or function identities created during the parent's render. `memo` compares with `Object.is`.

**Q: Is re-rendering always bad?**
> No. Render is usually cheap and the DOM is only touched on differences. Optimise when profiling shows a slow commit or janky interaction.

**Q: How do normalisation and immutability help memoised lists?**
> Updating one entity creates one new object while others keep their references, so memoised rows for unchanged items bail out.
