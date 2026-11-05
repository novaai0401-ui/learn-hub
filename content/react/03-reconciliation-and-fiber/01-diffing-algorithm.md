---
title: The diffing algorithm
description: React's O(n) heuristics, a working createElement plus keyed reconciler that emits DOM operations, and what it costs.
minutes: 15
objectives:
  - State the two heuristics that make React's diff O(n)
  - Trace how a keyed child list is reconciled into insert, move, update and remove operations
  - Explain why changing element type at the same position remounts the subtree
---

## Explain it like I'm 10

After a render, React has a new description of the screen and compares it with the old one to find the smallest set of changes. Comparing every possible pair would be far too slow, so React uses two shortcuts: different element types mean "replace", and keys tell it which list items match.

Think of spot-the-difference between two pictures. Instead of comparing every pixel to every other pixel, you compare things in the same spot, and name tags help you match people who moved.

Example: old list A, B, C; new list C, A, B with keys. React sees the same three items, so it rebuilds none of them. Its rule only walks forward: C is kept where it is, and A and B are marked as moved after it (two moves, even though moving C alone would do).

**Words to know**
- **Reconciliation**: React's process of comparing old and new element trees.
- **Diffing**: finding the differences between two trees.
- **Heuristic**: a practical shortcut rule that is usually right.
- **Remount**: destroying a component and creating a fresh one.
- **O(n)**: work that grows in step with the number of elements.

## Two heuristics

A general tree diff is O(n³). React gets O(n) by assuming:

1. **Different type means different tree.** If `<div>` becomes `<section>`, or `<A>` becomes `<B>`, React destroys the old subtree (unmount, state lost) and builds a new one. It does not try to match grandchildren.
2. **Keys identify children across renders.** Within one parent's child list, elements with the same key (and type) are the "same" child, even if they moved.

Same type, same position: React keeps the DOM node / component instance and **updates props**.

## A working model

The cell below implements `h()` (createElement), a host "DOM" that records operations, and a reconciler with keyed children. React's real child reconciler (`reconcileChildrenArray`) works in a similar two-pass way: a linear scan while keys match, then a map of remaining old children; it marks moves using a `lastPlacedIndex` rule, which this model copies.

```ts run
type VNode = { type: string; key: string | null; props: Record<string, string>; children: VNode[] };
const h = (type: string, props: Record<string, string> & { key?: string } = {}, ...children: VNode[]): VNode => {
  const { key = null, ...rest } = props as any;
  return { type, key, props: rest, children };
};
const ops: string[] = [];
const label = (n: VNode) => `${n.type}${n.key ? "#" + n.key : ""}`;

function diffProps(n: VNode, prev: Record<string, string>, next: Record<string, string>) {
  for (const k of Object.keys(next)) if (prev[k] !== next[k]) ops.push(`setProp ${label(n)} ${k}=${next[k]}`);
  for (const k of Object.keys(prev)) if (!(k in next)) ops.push(`removeProp ${label(n)} ${k}`);
}
function reconcile(prev: VNode | null, next: VNode | null) {
  if (prev && !next) { ops.push(`remove ${label(prev)}`); return; }
  if (!prev && next) { ops.push(`create ${label(next)}`); return; }
  if (!prev || !next) return;
  if (prev.type !== next.type || prev.key !== next.key) { ops.push(`replace ${label(prev)} -> ${label(next)}`); return; }
  diffProps(next, prev.props, next.props);
  reconcileChildren(prev.children, next.children);
}
function reconcileChildren(prev: VNode[], next: VNode[]) {
  const keyOf = (n: VNode, i: number) => n.key ?? `idx:${i}`;
  const oldMap = new Map(prev.map((n, i) => [keyOf(n, i), { n, i }]));
  let lastPlacedIndex = 0;
  next.forEach((child, i) => {
    const match = oldMap.get(keyOf(child, i));
    if (match && match.n.type === child.type) {
      oldMap.delete(keyOf(child, i));
      if (match.i < lastPlacedIndex) ops.push(`move ${label(child)}`);
      else lastPlacedIndex = match.i;
      reconcile(match.n, child);
    } else {
      ops.push(`insert ${label(child)}`);
    }
  });
  for (const { n } of oldMap.values()) ops.push(`remove ${label(n)}`);
}

const before = h("ul", {}, h("li", { key: "a" }), h("li", { key: "b" }), h("li", { key: "c" }), h("li", { key: "d" }));
const after  = h("ul", { class: "x" }, h("li", { key: "d" }), h("li", { key: "a", title: "A" }), h("li", { key: "b" }), h("li", { key: "e" }));
reconcile(before, after);
console.log(ops.join("\n"));
```

Read the output: moving `d` to the front marks **every item after it** (`a`, `b`) as moved instead of moving `d` once. React's algorithm is optimised for appends and in-place updates; moving the last item to the front is its worst case. Simplification: real React also matches unkeyed children by index and type within the same pass, and batches all host operations into the commit phase.

## Type changes remount

```tsx
// Each toggle UNMOUNTS <Counter> (state lost) because the wrapper type changes.
{isFancy ? <div className="fancy"><Counter /></div> : <section><Counter /></section>}

// Defining components inside components is the same bug: a new function type every render.
function Parent() {
  const Child = () => <input />;   // new type each render -> remount, input loses focus
  return <Child />;
}
```

## Exercise: count operations

Using the model, write `countOps(prev, next)` that runs `reconcile` and returns an object with counts per operation kind (the first word of each op). Report `{ insert, move, remove }` for the given lists.

```ts exercise id=count-ops
type V = { key: string };
// Simplified list reconciler (same lastPlacedIndex rule as above)
function listOps(prev: V[], next: V[]): string[] {
  const out: string[] = [];
  const old = new Map(prev.map((n, i) => [n.key, i]));
  let last = 0;
  for (const c of next) {
    const i = old.get(c.key);
    if (i === undefined) { out.push("insert"); continue; }
    old.delete(c.key);
    if (i < last) out.push("move"); else last = i;
  }
  old.forEach(() => out.push("remove"));
  return out;
}
function countOps(prev: string[], next: string[]) {
  const ops = listOps(prev.map(key => ({ key })), next.map(key => ({ key })));
  // TODO: count each kind
  return { insert: 0, move: 0, remove: 0 };
}
console.log(countOps(["a", "b", "c"], ["c", "a", "b"]));
console.log(countOps(["a", "b", "c"], ["b", "c", "a", "z"]));
```

```text expect id=count-ops
{
  "insert": 0,
  "move": 2,
  "remove": 0
}
{
  "insert": 1,
  "move": 1,
  "remove": 0
}
```

```ts solution id=count-ops
type V = { key: string };
function listOps(prev: V[], next: V[]): string[] {
  const out: string[] = [];
  const old = new Map(prev.map((n, i) => [n.key, i]));
  let last = 0;
  for (const c of next) {
    const i = old.get(c.key);
    if (i === undefined) { out.push("insert"); continue; }
    old.delete(c.key);
    if (i < last) out.push("move"); else last = i;
  }
  old.forEach(() => out.push("remove"));
  return out;
}
function countOps(prev: string[], next: string[]) {
  const ops = listOps(prev.map(key => ({ key })), next.map(key => ({ key })));
  const counts = { insert: 0, move: 0, remove: 0 };
  for (const o of ops) counts[o as keyof typeof counts]++;
  return counts;
}
console.log(countOps(["a", "b", "c"], ["c", "a", "b"]));
console.log(countOps(["a", "b", "c"], ["b", "c", "a", "z"]));
```

## Interview check

**Q: What assumptions make React's diff linear?**
> Elements of different types produce different trees (no cross-type matching), and keys identify children within a sibling list. React never tries to detect a subtree moved to a different parent.

**Q: What happens when a parent's element type changes from `div` to `section`?**
> The whole subtree unmounts (effects cleaned up, state lost, DOM removed) and a new subtree mounts, even if children are identical.

**Q: Why is defining a component inside another component a bug?**
> A new function identity each render is a new type, so React remounts it every time: lost state and focus, and wasted work.

**Q: Which list change is the worst case for React's keyed diff?**
> Moving the last item to the front: everything after it is marked as moved because React only tracks the last placed index going forward.

**Q: Does React compare props deeply during reconciliation?**
> No. It always calls the component (unless memoised) and compares host props key-by-key when committing DOM attributes. Deep comparison is never done implicitly.
