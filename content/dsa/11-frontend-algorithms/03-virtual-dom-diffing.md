---
title: Virtual-DOM diffing as a tree-diff problem
description: Why general tree edit distance is O(n³), React's O(n) heuristics, keyed list reconciliation, and minimising DOM moves with LIS as Vue 3 does.
minutes: 18
objectives:
  - Explain why exact tree diff is cubic and which heuristics make React's diff linear
  - Implement a simplified element diff that emits a patch list
  - Implement keyed child reconciliation that minimises moves using LIS
---

## Explain it like I'm 10

Frameworks like React keep a lightweight copy of the page, the virtual DOM, and compare the old copy with the new one to work out the fewest real page changes. That comparison is a tree-diff problem.

**Picture it:** "spot the difference" between two pictures. Comparing every possible way one picture could have turned into the other is extremely slow. So React uses shortcuts: if a box changed type, replace it whole; and for lists, use name tags (keys) to match items that moved.

**Tiny example:** list [A, B, C] becomes [C, A, B]. With keys, the framework knows all three survived and moves C rather than rebuilding all three. Vue 3 finds the longest run already in order, here A, B, and moves only the rest, here C. Using array positions as keys breaks this when items are inserted or reordered.

**Words to know:**
- **DOM**: the browser's tree of page elements.
- **Virtual DOM**: an in-memory description of the page.
- **Diffing**: comparing two trees to find changes.
- **Reconciliation**: React's process of applying those changes.
- **Key**: a stable id that matches list items between renders.
- **Tree edit distance**: the general, O(n cubed) minimum-changes problem.
- **LIS**: longest increasing subsequence, used to minimise moves.

## The theoretical problem

Turning one tree into another with minimal insert, delete and relabel operations is the **tree edit distance** problem. The best general algorithms are about O(n³) (Demaine et al., 2007). For 1,000 nodes that's 10⁹ operations, far too slow for every render.

React documents two heuristics that make it **O(n)**:

1. **Different element types produce different trees.** If `<div>` becomes `<span>`, or `ComponentA` becomes `ComponentB`, tear down the old subtree and build the new one. There's no cross-type matching.
2. **Keys identify children across renders.** Among siblings, a stable `key` lets the reconciler match the old and new children in O(n) with a map, instead of comparing by position.

The comparison is **level by level**. A subtree moved to a different parent is not detected as a move. It is unmounted and remounted, and its state is lost.

```text
 old:  <ul>  a  b  c  d  </ul>         new: <ul>  d  a  b  c  </ul>
 by index: 4 patches (every li text changes)      by key: 1 move (d to front)
```

## A minimal element diff

```js run
// vnode: { type, props, children } | string
function diff(a, b, path = "root", ops = []) {
  if (a === undefined) { ops.push(`CREATE ${path}`); return ops; }
  if (b === undefined) { ops.push(`REMOVE ${path}`); return ops; }
  if (typeof a === "string" || typeof b === "string") {
    if (a !== b) ops.push(`REPLACE ${path} -> ${typeof b === "string" ? JSON.stringify(b) : b.type}`);
    return ops;
  }
  if (a.type !== b.type) { ops.push(`REPLACE ${path} ${a.type} -> ${b.type}`); return ops; } // heuristic 1
  const keys = new Set([...Object.keys(a.props), ...Object.keys(b.props)]);
  for (const k of [...keys].sort()) if (a.props[k] !== b.props[k]) ops.push(`PROP ${path} ${k}=${b.props[k]}`);
  const n = Math.max(a.children.length, b.children.length);
  for (let i = 0; i < n; i++) diff(a.children[i], b.children[i], `${path}/${i}`, ops); // unkeyed: by index
  return ops;
}
const h = (type, props, ...children) => ({ type, props: props || {}, children });
const before = h("div", { class: "card" }, h("h2", null, "Title"), h("p", null, "Body"), h("button", { disabled: true }, "Go"));
const after = h("div", { class: "card active" }, h("h2", null, "Title"), h("span", null, "Body"), h("button", {}, "Go!"));
console.log(diff(before, after).join("\n"));
```

The cost is O(n) over the nodes visited, since each pair is compared once.

## Exercise: keyed children reconciliation with minimal moves

Given the old and new arrays of keys, produce the operations that transform the DOM children:

1. Map each new key to its index. Old keys missing from the new list are **removed**.
2. For the keys that survive, record their old positions in new order. Those in the **longest increasing subsequence** of old positions can stay where they are. Every other surviving key must **move**. Keys absent from the old list are **inserted**.

That gives O(n log n) with the patience-sorting LIS. Vue 3's `patchKeyedChildren` uses this idea, and Inferno and ivi use it too. React instead uses a simpler single left-to-right pass with a `lastPlacedIndex`, which can move more nodes than necessary when an item jumps to the front.

Output `remove:[…] insert:[…] move:[…] keep:[…]`, each list in new-list order, with removals in old order.

```js exercise id=dsa-keyed-diff
function lisIndices(arr) {
  // returns indices (into arr) of one LIS, ignoring entries equal to -1
  return [];
}
function reconcile(oldKeys, newKeys) {
  return "";
}
console.log(reconcile(["a", "b", "c", "d"], ["d", "a", "b", "c"]));
console.log(reconcile(["a", "b", "c", "d", "e"], ["a", "c", "b", "f", "e"]));
console.log(reconcile(["x", "y"], ["y", "x", "z"]));
console.log(reconcile(["a", "b", "c"], ["a", "b", "c"]));
console.log(reconcile(["a", "b"], []));
```

```text expect id=dsa-keyed-diff
remove:[] insert:[] move:[d] keep:[a,b,c]
remove:[d] insert:[f] move:[c] keep:[a,b,e]
remove:[] insert:[z] move:[y] keep:[x]
remove:[] insert:[] move:[] keep:[a,b,c]
remove:[a,b] insert:[] move:[] keep:[]
```

```js solution id=dsa-keyed-diff
function lisIndices(arr) {
  const tails = [], tailIdx = [], prev = new Array(arr.length).fill(-1);
  for (let i = 0; i < arr.length; i++) {
    const x = arr[i];
    if (x === -1) continue;
    let lo = 0, hi = tails.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (tails[m] < x) lo = m + 1; else hi = m; }
    tails[lo] = x; tailIdx[lo] = i;
    prev[i] = lo > 0 ? tailIdx[lo - 1] : -1;
  }
  const out = [];
  for (let i = tailIdx[tails.length - 1] ?? -1; i !== -1; i = prev[i]) out.push(i);
  return out.reverse();
}
function reconcile(oldKeys, newKeys) {
  const newSet = new Set(newKeys);
  const oldIndex = new Map(oldKeys.map((k, i) => [k, i]));
  const remove = oldKeys.filter((k) => !newSet.has(k));
  const oldPos = newKeys.map((k) => (oldIndex.has(k) ? oldIndex.get(k) : -1));
  const stable = new Set(lisIndices(oldPos));
  const insert = [], move = [], keep = [];
  newKeys.forEach((k, i) => {
    if (oldPos[i] === -1) insert.push(k);
    else if (stable.has(i)) keep.push(k);
    else move.push(k);
  });
  return `remove:[${remove}] insert:[${insert}] move:[${move}] keep:[${keep}]`;
}
console.log(reconcile(["a", "b", "c", "d"], ["d", "a", "b", "c"]));
console.log(reconcile(["a", "b", "c", "d", "e"], ["a", "c", "b", "f", "e"]));
console.log(reconcile(["x", "y"], ["y", "x", "z"]));
console.log(reconcile(["a", "b", "c"], ["a", "b", "c"]));
console.log(reconcile(["a", "b"], []));
```

## Why index keys are a bug

With `key={index}`, inserting at the top shifts every key. The reconciler then believes item 0 changed its content, rather than seeing that a new item arrived, so it patches every row. Any **uncontrolled state** (input values, focus, component state) stays attached to the index and ends up on the wrong row. Use stable ids.

## Complexity summary

| Step | Cost |
|---|---|
| General tree edit distance | ~O(n³) |
| React heuristic diff | O(n) nodes compared |
| Keyed children, map lookup | O(n) |
| Minimal moves via LIS | O(n log n) |
| Moves needed | n − LIS(old positions) |

## Interview check

**Q: Why doesn't React compute an optimal tree diff?**
> Exact tree edit distance is about O(n³), too slow per render. React assumes that different types mean different subtrees, and that keys identify siblings, which gives a linear diff that is near-optimal for real UIs.

**Q: What happens when you change a component's type at the same position?**
> React unmounts the old subtree (running cleanups and losing state) and mounts the new one, even if the DOM output would look similar. Defining components inside render triggers this every render, because the type identity changes.

**Q: How does LIS minimise DOM moves?**
> Keys whose old indices already form an increasing sequence in the new order are in correct relative order, so they can stay put. Every other surviving node needs exactly one `insertBefore`. The maximum set that can stay is the LIS, so the moves are n − LIS.

**Q: What does React do instead of LIS?**
> It makes a single pass with `lastPlacedIndex`. A matched old fiber whose old index is below `lastPlacedIndex` is marked for placement (a move). Otherwise `lastPlacedIndex` advances. It is O(n) and simple, but moving the last item to the front moves every other item instead of one.

**Q: How do virtualised lists relate to this?**
> They bound n. Only the visible window plus overscan is rendered, so diff and layout cost O(window) rather than O(total). Computing the window is a binary search over cumulative item heights (prefix sums) when the heights vary.
