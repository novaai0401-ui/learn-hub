---
title: DOM and browser APIs
description: Event propagation and delegation, observers, storage, fetch and the rendering pipeline, shown as static code with runnable simulations.
minutes: 14
objectives:
  - Explain capture/target/bubble and implement event delegation
  - Choose between IntersectionObserver, ResizeObserver and MutationObserver
  - Reason about reflow, storage options and fetch error semantics
---

## Explain it like I'm 10

The browser gives JavaScript tools for working with the page: reacting to clicks, watching elements appear or change size, storing small bits of data, and fetching data from servers. It also has to redraw the page, and some code accidentally makes it redraw far too often.

Think of a click on a button inside a list inside a page. The click travels down from the page to the button, then bubbles back up like a bubble in water. So one listener on the list can catch clicks on every button inside it.

Example: a list of 100 to-do items. Instead of 100 click listeners, you put one on the list and check which item was clicked. Items added later work automatically.

**Words to know**
- **DOM**: the page's elements as a tree of objects JavaScript can read and change.
- **Capture / target / bubble**: the three phases an event travels through.
- **Event delegation**: one listener on a parent handling events from many children.
- **IntersectionObserver / ResizeObserver / MutationObserver**: watch visibility / size / DOM changes.
- **Reflow (layout)**: the browser recalculating positions and sizes.
- **localStorage**: small key-value storage that survives page reloads.
- **fetch**: the built-in way to request data; it only rejects on network failure, not on 404.

> The runner is a Web Worker: there is no `document` or `window`. DOM code below is static; runnable cells simulate the logic.

## Event propagation and delegation

Events travel **capture** (window → target), **target**, then **bubble** (target → window). `addEventListener(type, fn, { capture, once, passive, signal })`. `stopPropagation` halts travel; `preventDefault` cancels the default action (form submit, link navigation).

```js
// Delegation: one listener on the parent handles current and future children
document.querySelector("#list").addEventListener("click", (e) => {
  const item = e.target.closest("li[data-id]");
  if (!item || !e.currentTarget.contains(item)) return;
  select(item.dataset.id);
});
// Passive listeners let the browser scroll without waiting for JS
window.addEventListener("scroll", onScroll, { passive: true });
// Remove many listeners at once
const ctrl = new AbortController();
el.addEventListener("pointermove", onMove, { signal: ctrl.signal });
ctrl.abort();
```

`e.target` is the element clicked; `e.currentTarget` is the element the listener is on.

```js run
// Simulated propagation over a tiny tree
function dispatch(path, handlers) {
  const log = [];
  const ev = { stopped: false, stopPropagation() { this.stopped = true; } };
  for (const node of path) { handlers[`${node}:capture`]?.(ev, log); if (ev.stopped) return log; }
  for (const node of [...path].reverse()) { handlers[`${node}:bubble`]?.(ev, log); if (ev.stopped) return log; }
  return log;
}
const path = ["window", "ul", "li"];
const h = {
  "window:capture": (e, l) => l.push("window capture"),
  "ul:capture": (e, l) => l.push("ul capture"),
  "li:bubble": (e, l) => l.push("li target"),
  "ul:bubble": (e, l) => { l.push("ul bubble (delegated handler)"); e.stopPropagation(); },
  "window:bubble": (e, l) => l.push("window bubble"),
};
console.log(dispatch(path, h));
```

## Observers

| API | Fires when | Use |
|---|---|---|
| `IntersectionObserver` | element enters/leaves viewport or root | lazy images, infinite scroll, analytics impressions |
| `ResizeObserver` | element's box size changes | responsive components, charts |
| `MutationObserver` | DOM subtree changes (microtask) | reacting to third-party DOM edits |
| `PerformanceObserver` | perf entries (LCP, long tasks) | Web Vitals monitoring |

```js
const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { loadMore(); io.unobserve(e.target); }
}, { rootMargin: "200px" });
io.observe(document.querySelector("#sentinel"));
```

## Rendering cost

Reading layout (`offsetHeight`, `getBoundingClientRect`) after writing styles forces a synchronous **reflow**. Interleaving reads and writes in a loop causes **layout thrashing**: batch reads, then writes (or write in `requestAnimationFrame`). `transform` and `opacity` animate on the compositor without layout or paint.

## Storage and fetch

| | Capacity | Lifetime | Sync? | Sent to server |
|---|---|---|---|---|
| Cookies | ~4 KB | expiry | yes | every request |
| `localStorage` | ~5 MB | until cleared | **sync, main thread** | no |
| `sessionStorage` | ~5 MB | per tab | sync | no |
| IndexedDB | large | until cleared | async | no |

`fetch` resolves on **any** HTTP response, including 404/500; it only rejects on network failure or abort. Check `res.ok`.

```js
async function getJson(url, { signal } = {}) {
  const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
```

## Exercise: event delegation matcher

Simulate `closest`: each node is `{ tag, id, parent }`. Write `delegate(root, selectorTag, handler)` returning an `onClick(target)` function that walks from `target` up to (and including) `root`, and calls `handler(node)` with the first ancestor whose `tag` matches. Clicks outside a match do nothing.

```js exercise id=event-delegation
function delegate(root, selectorTag, handler) {
  return function onClick(target) {
    // TODO
  };
}
const ul = { tag: "ul", id: "list", parent: null };
const li1 = { tag: "li", id: "item-1", parent: ul };
const span = { tag: "span", id: "label", parent: li1 };
const li2 = { tag: "li", id: "item-2", parent: ul };
const onClick = delegate(ul, "li", node => console.log(`selected ${node.id}`));
onClick(span);
onClick(li2);
onClick(ul);
console.log("done");
```

```text expect id=event-delegation
selected item-1
selected item-2
done
```

```js solution id=event-delegation
function delegate(root, selectorTag, handler) {
  return function onClick(target) {
    for (let node = target; node; node = node.parent) {
      if (node.tag === selectorTag) return handler(node);
      if (node === root) return;
    }
  };
}
const ul = { tag: "ul", id: "list", parent: null };
const li1 = { tag: "li", id: "item-1", parent: ul };
const span = { tag: "span", id: "label", parent: li1 };
const li2 = { tag: "li", id: "item-2", parent: ul };
const onClick = delegate(ul, "li", node => console.log(`selected ${node.id}`));
onClick(span);
onClick(li2);
onClick(ul);
console.log("done");
```

## Exercise: a storage wrapper with expiry

Write `createStore(backend, now)` over a `localStorage`-like backend (`getItem`/`setItem`/`removeItem`, strings only). `set(key, value, ttlMs)` stores JSON with an expiry; `get(key)` returns the parsed value or `null` if missing, expired (then removes it) or corrupt. `now` is an injected clock.

```js exercise id=ttl-storage
function createStore(backend, now) {
  // TODO
  return { set() {}, get() { return null; } };
}
const mem = new Map();
const backend = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
let t = 1000;
const store = createStore(backend, () => t);
store.set("user", { name: "ada" }, 500);
console.log(JSON.stringify(store.get("user")));
t = 1600;
console.log(`${store.get("user")} ${mem.has("user")}`);
backend.setItem("bad", "{not json");
console.log(store.get("bad"));
```

```text expect id=ttl-storage
{"name":"ada"}
null false
null
```

```js solution id=ttl-storage
function createStore(backend, now) {
  return {
    set(key, value, ttlMs) {
      backend.setItem(key, JSON.stringify({ value, expires: now() + ttlMs }));
    },
    get(key) {
      const raw = backend.getItem(key);
      if (raw === null) return null;
      try {
        const { value, expires } = JSON.parse(raw);
        if (now() >= expires) { backend.removeItem(key); return null; }
        return value;
      } catch {
        return null;
      }
    },
  };
}
const mem = new Map();
const backend = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
let t = 1000;
const store = createStore(backend, () => t);
store.set("user", { name: "ada" }, 500);
console.log(JSON.stringify(store.get("user")));
t = 1600;
console.log(`${store.get("user")} ${mem.has("user")}`);
backend.setItem("bad", "{not json");
console.log(store.get("bad"));
```

## Exercise: getElementsByClassName

A phone-screen classic (it shows up in Dropbox and Google reports): implement `getElementsByClassName(root, classNames)` without `querySelectorAll` or `classList`. Nodes are modelled as `{ id, className, children }`. Rules that match the real DOM method:

* `classNames` is whitespace-separated; an element matches only if it has **all** of them, in any order.
* Only **descendants** of `root` are searched, never `root` itself.
* Results are in **document order** (depth-first, pre-order).
* Class matching is by whole token: `"btn-primary"` does not match `"btn"`.

Write it iteratively with an explicit stack, so a very deep tree cannot overflow the call stack.

```js exercise id=get-by-class
function getElementsByClassName(root, classNames) {
  // TODO
  return [];
}
const el = (id, className, ...children) => ({ id, className, children });
const root = el("root", "card",
  el("a", "card title"),
  el("b", "body", el("c", "title  card"), el("d", "btn-primary")),
  el("e", "btn"));
const ids = list => list.map(n => n.id).join(",") || "(none)";
console.log(ids(getElementsByClassName(root, "card")));
console.log(ids(getElementsByClassName(root, " title card ")));
console.log(ids(getElementsByClassName(root, "btn")));
console.log(ids(getElementsByClassName(root, "missing")));
```

```text expect id=get-by-class
a,c
a,c
e
(none)
```

```js solution id=get-by-class
function getElementsByClassName(root, classNames) {
  const wanted = classNames.trim().split(/\s+/).filter(Boolean);
  const out = [];
  const stack = [...root.children].reverse();
  while (stack.length) {
    const node = stack.pop();
    const own = new Set(node.className.trim().split(/\s+/));
    if (wanted.length && wanted.every(c => own.has(c))) out.push(node);
    for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i]);
  }
  return out;
}
const el = (id, className, ...children) => ({ id, className, children });
const root = el("root", "card",
  el("a", "card title"),
  el("b", "body", el("c", "title  card"), el("d", "btn-primary")),
  el("e", "btn"));
const ids = list => list.map(n => n.id).join(",") || "(none)";
console.log(ids(getElementsByClassName(root, "card")));
console.log(ids(getElementsByClassName(root, " title card ")));
console.log(ids(getElementsByClassName(root, "btn")));
console.log(ids(getElementsByClassName(root, "missing")));
```

In a real page the walk is `node.children` (elements only, not text nodes) and the token test is `node.classList.contains(c)`. The real method also returns a **live** `HTMLCollection` that updates as the DOM changes, which this snapshot array does not model.

## Interview check

**Q: What is event delegation and why use it?**
> Attach one listener to a common ancestor and use `event.target.closest(selector)` to find the item. Fewer listeners, works for elements added later, less memory. Does not work for non-bubbling events like `focus` (use `focusin`).

**Q: `target` vs `currentTarget`?**
> `target` is where the event originated; `currentTarget` is the element whose listener is running (the delegate).

**Q: Does `fetch` reject on a 500?**
> No. It resolves with `res.ok === false`. It rejects only on network errors, CORS failures or abort.

**Q: What causes layout thrashing?**
> Alternating DOM writes and layout reads in a loop, forcing a synchronous reflow on each read. Batch reads first, then writes, or schedule writes in `requestAnimationFrame`.

**Q: localStorage vs IndexedDB?**
> localStorage is a tiny synchronous string store that blocks the main thread and is unavailable in workers. IndexedDB is asynchronous, transactional, stores structured data and blobs, and works in workers.
