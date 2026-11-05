---
title: Profiling and virtualization
description: Measuring with the React Profiler and browser tools, Core Web Vitals that React affects, and windowing long lists with the maths behind it.
minutes: 14
objectives:
  - Use the React DevTools Profiler and <Profiler> API to find slow renders
  - Relate React work to INP, LCP and CLS
  - Implement the windowing calculation used by virtualized lists
---

## Explain it like I'm 10

Before speeding things up, measure. The React Profiler shows which components rendered and how long they took; browser tools show the bigger picture. Web Vitals measure how fast a page feels to users. For very long lists, virtualization draws only the rows you can see.

Think of a long train with 10,000 windows. Instead of painting every window, you only paint the ten in front of the passenger, and repaint as the train moves.

Example: a list of 10,000 rows at 40 pixels each in a 400-pixel box. Only 10 rows fit, so React draws those plus a few extra (overscan) instead of 10,000. Scroll down 4,000 pixels and rows 100 to 109 are the visible ones, with the overscan rows drawn on either side.

**Words to know**
- **Profiler**: a tool recording what rendered and how long it took.
- **Flamegraph**: a chart of components and their render times.
- **Web Vitals (LCP, INP, CLS)**: loading speed, responsiveness and layout stability measures.
- **Virtualization (windowing)**: rendering only visible items.
- **Overscan**: rendering a few extra items beyond the visible area.

## Measure first

Tools, in the order you would use them:
1. **React DevTools Profiler**: record an interaction; the flamegraph shows each component's render time per commit; "Why did this render?" explains causes; "Highlight updates" flashes re-rendering components.
2. **Chrome Performance panel**: long tasks (> 50 ms), scripting vs layout vs paint, and React's own **Performance tracks** (React 19.2 adds Scheduler and Components tracks to the Chrome timeline).
3. **`<Profiler>` API** for production-ish measurements:

```tsx
<Profiler id="Feed" onRender={(id, phase, actualDuration, baseDuration) => {
  if (actualDuration > 16) report({ id, phase, actualDuration, baseDuration });   // phase: "mount" | "update" | "nested-update"
}}>
  <Feed />
</Profiler>
```

`actualDuration` is time spent rendering this commit (benefits from memo); `baseDuration` is the estimated cost of re-rendering the whole subtree without memo.

Production profiling needs the profiling build (`react-dom/profiling`). Always profile production builds: development React adds checks, warnings and StrictMode double rendering, so it is several times slower and distorts where time goes.

## Reading the Profiler flamegraph

Enable "Record why each component rendered while profiling" in the Profiler settings, record one interaction, then read it in this order:

1. **Commit bar chart** (top right): one bar per commit. Taller and more yellow means a slower commit. A single keystroke that produces several commits points at cascading updates (for example an effect that sets state after every render).
2. **Flamegraph** for the selected commit: one bar per component, laid out like the tree.
   - **Width** is the time the component **and its rendered descendants** took in this commit.
   - **Colour** is the component's **own** (self) render time: yellow/warm is slow, blue/green is fast.
   - **Grey** bars did **not render** in this commit: a memo bail-out or an untouched subtree. Grey is what you want for everything the interaction does not affect.
   - Select a bar to see its props and state at that commit and the "Why did this render?" reason (props changed and which ones, hooks changed, parent rendered, context changed).
3. **Ranked chart**: the components that rendered in the commit sorted by self time, so the expensive leaf is at the top even when it is deep in the tree.
4. **Timeline** (React 18+): when updates were scheduled, at what priority, and whether a transition was interrupted or suspended.

Patterns to recognise:
- A wide bar whose children are all grey: the component itself is expensive. Memoise its derived data or move the work out of render.
- A wide bar made of many narrow coloured children (100 rows at 2 ms each): too many components re-render. Fix state placement, memoise rows with stable props, virtualise.
- The same component coloured on every commit while you type: state is placed too high or a context value is unstable.

## Exercise: read a flamegraph

Given one commit's data, return the **ranked chart** (rendered components by self time, descending; ties keep tree order) and the flamegraph **width** of `App`, `ResultsList` and `Header` (self time plus rendered descendants). Components that did not render are grey and count as 0.

```ts exercise id=profiler-read
type P = { name: string; self: number; rendered: boolean; children?: P[] };
const commit: P = { name: "App", self: 1, rendered: true, children: [
  { name: "Header", self: 0.5, rendered: false },
  { name: "SearchBox", self: 0.4, rendered: true },
  { name: "ResultsList", self: 2, rendered: true, children: [
    { name: "Row1", self: 3, rendered: true }, { name: "Row2", self: 3, rendered: true }, { name: "Row3", self: 3, rendered: true },
  ]},
  { name: "Footer", self: 0.2, rendered: false },
]};
function ranked(root: P): string[] {
  // TODO: flatten in tree order, keep rendered ones, sort by self descending (stable), format "Name self"
  return [];
}
function width(n: P): number {
  // TODO
  return 0;
}
const find = (n: P, name: string): P | undefined => n.name === name ? n : (n.children ?? []).map(c => find(c, name)).find(Boolean);
console.log("ranked:", ranked(commit).join(", "));
console.log("width App:", width(commit).toFixed(1), "| ResultsList:", width(find(commit, "ResultsList")!).toFixed(1), "| Header:", width(find(commit, "Header")!).toFixed(1));
```

```text expect id=profiler-read
ranked: Row1 3, Row2 3, Row3 3, ResultsList 2, App 1, SearchBox 0.4
width App: 12.4 | ResultsList: 11.0 | Header: 0.0
```

```ts solution id=profiler-read
type P = { name: string; self: number; rendered: boolean; children?: P[] };
const commit: P = { name: "App", self: 1, rendered: true, children: [
  { name: "Header", self: 0.5, rendered: false },
  { name: "SearchBox", self: 0.4, rendered: true },
  { name: "ResultsList", self: 2, rendered: true, children: [
    { name: "Row1", self: 3, rendered: true }, { name: "Row2", self: 3, rendered: true }, { name: "Row3", self: 3, rendered: true },
  ]},
  { name: "Footer", self: 0.2, rendered: false },
]};
function ranked(root: P): string[] {
  const flat: P[] = [];
  const walk = (n: P) => { flat.push(n); (n.children ?? []).forEach(walk); };
  walk(root);
  return flat.filter(n => n.rendered).sort((a, b) => b.self - a.self).map(n => `${n.name} ${n.self}`);   // Array.prototype.sort is stable
}
function width(n: P): number {
  if (!n.rendered) return 0;
  return n.self + (n.children ?? []).reduce((t, c) => t + width(c), 0);
}
const find = (n: P, name: string): P | undefined => n.name === name ? n : (n.children ?? []).map(c => find(c, name)).find(Boolean);
console.log("ranked:", ranked(commit).join(", "));
console.log("width App:", width(commit).toFixed(1), "| ResultsList:", width(find(commit, "ResultsList")!).toFixed(1), "| Header:", width(find(commit, "Header")!).toFixed(1));
```

The rows dominate: three rows at 3 ms each. Memoising them with stable props would turn them grey on a keystroke that does not change their data.

## Web Vitals React influences

| Metric | React causes | Fixes |
|---|---|---|
| INP (interaction to next paint, replaced FID in March 2024) | heavy synchronous renders after input | transitions, deferred values, smaller update scope, virtualization, workers |
| LCP | big client bundles, client-only data fetching, waterfalls | SSR/SSG, RSC, code splitting, preloading, image priority |
| CLS | content popping in after hydration or data load | reserve space, skeletons with fixed size, Suspense fallbacks sized like content |

## Virtualization (windowing)

Rendering 10,000 rows creates 10,000 DOM nodes: slow mount, slow updates, memory. Windowing renders only rows in the viewport plus an overscan, inside a container sized to the full height.

```text
 scroll container (height 400, overflow auto)
 ┌───────────────────────────┐  ← scrollTop = 1234
 │ spacer / translateY(1200) │
 │ row 30  ───────────────── │  startIndex = floor(1234/40) - overscan
 │ row 31 ...                │
 │ row 41  ───────────────── │  endIndex = ceil((1234+400)/40) + overscan
 └───────────────────────────┘
   total inner height = 10_000 * 40
```

```ts run
function windowRange(opts: { count: number; itemHeight: number; viewport: number; scrollTop: number; overscan: number }) {
  const { count, itemHeight, viewport, scrollTop, overscan } = opts;
  const first = Math.floor(scrollTop / itemHeight);
  const last = Math.min(count - 1, Math.ceil((scrollTop + viewport) / itemHeight) - 1);
  const start = Math.max(0, first - overscan);
  const end = Math.min(count - 1, last + overscan);
  return { start, end, rendered: end - start + 1, offsetY: start * itemHeight, totalHeight: count * itemHeight };
}
console.log(windowRange({ count: 10_000, itemHeight: 40, viewport: 400, scrollTop: 1234, overscan: 3 }));
console.log(windowRange({ count: 10_000, itemHeight: 40, viewport: 400, scrollTop: 0, overscan: 3 }).rendered);
```

Libraries: **TanStack Virtual** (headless, variable sizes via measurement), **react-window** (small, fixed/variable lists and grids), react-virtuoso (auto-measuring). Trade-offs: browser find-in-page and screen readers only see rendered rows; variable heights need measurement and cause scroll jumps; keep `key`s stable. CSS `content-visibility: auto` is a lighter alternative for long documents.

## Other levers

- Code splitting with `lazy` and route-based chunks; analyse bundles (webpack-bundle-analyzer, `vite-bundle-visualizer`).
- Debounce network calls; `useDeferredValue` for expensive local filtering.
- Move heavy CPU work (parsing, diffing big JSON) to a Web Worker.
- Avoid layout thrashing in effects (batch reads before writes).
- Images: lazy loading, explicit dimensions, modern formats.

## Exercise: variable-height windowing

Rows have different heights. Given `heights` and `scrollTop`, return the index of the first row visible at the top of the viewport (the row whose span contains `scrollTop`). Use prefix sums.

```ts exercise id=variable-window
function firstVisible(heights: number[], scrollTop: number): number {
  // TODO: walk a running offset (or binary search a prefix-sum array)
  return 0;
}
const heights = [30, 50, 20, 100, 40, 60];
console.log([0, 29, 30, 85, 100, 199, 250].map(t => firstVisible(heights, t)).join(" "));
```

```text expect id=variable-window
0 0 1 2 3 3 5
```

```ts solution id=variable-window
function firstVisible(heights: number[], scrollTop: number): number {
  const prefix = [0];
  for (const h of heights) prefix.push(prefix[prefix.length - 1] + h);   // prefix[i] = top of row i
  let lo = 0, hi = heights.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (prefix[mid] <= scrollTop) lo = mid; else hi = mid - 1;
  }
  return lo;
}
const heights = [30, 50, 20, 100, 40, 60];
console.log([0, 29, 30, 85, 100, 199, 250].map(t => firstVisible(heights, t)).join(" "));
```

## Interview check

**Q: How do you find what is slow in a React app?**
> Reproduce in a production build, record with the React Profiler and the Chrome Performance panel, find the commits and components with high `actualDuration` or long tasks, check why they rendered, fix, and measure again.

**Q: What does virtualization trade away?**
> Native find-in-page, some accessibility (only rendered rows exist), scroll-position complexity with variable heights, and more code. It wins when lists have hundreds or thousands of rows.

**Q: How do you read the Profiler flamegraph?**
> Pick a slow commit in the commit chart. In the flamegraph, bar width is the time for the component and its rendered children, colour is its own render time (yellow slow, blue fast), and grey means it did not render. Use the ranked chart to find the most expensive component and "why did this render" to find the cause.

**Q: actualDuration vs baseDuration?**
> `actualDuration` is the render time of the subtree in this commit; `baseDuration` estimates the full cost without memoisation. A large gap shows memoisation is working.

**Q: Which Core Web Vital is most affected by React render work?**
> INP: long synchronous renders after an interaction delay the next paint. Transitions, smaller update scopes and virtualization help.

