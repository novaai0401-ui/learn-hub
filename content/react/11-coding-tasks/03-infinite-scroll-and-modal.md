---
title: "Coding task: infinite scroll and modal"
description: Cursor pagination with IntersectionObserver, deduplication and guarding concurrent loads, plus an accessible modal with a portal, focus trap and scroll lock.
minutes: 16
objectives:
  - Build infinite scroll with a sentinel, cursor pagination and in-flight guards
  - Model the loading state machine and deduplicate pages
  - Build an accessible modal and explain each requirement
---

## Explain it like I'm 10

Two more coding tasks. Infinite scroll loads more items automatically when you reach the bottom of a list, without loading the same page twice or loading two at once. A modal is a popup window that must be accessible: drawn at the top level, keeping keyboard focus inside, and stopping the page behind it from scrolling.

Think of a conveyor belt of sushi. When you get near the end, the chef adds more plates, but only one batch at a time, and never the same batch twice. A modal is a special table: while you sit there, the rest of the restaurant waits.

Example: page 1 shows items 1 to 20 with a cursor. When a sentinel at the bottom becomes visible, fetch the next 20 using that cursor, and skip any item already shown.

**Words to know**
- **Cursor pagination**: asking for "the next items after this marker" instead of a page number.
- **IntersectionObserver**: a browser tool that says when an element becomes visible.
- **Sentinel**: an invisible element at the end of a list used to trigger loading.
- **Deduplication**: removing repeated items.
- **Portal**: rendering the modal outside the parent's DOM.
- **Focus trap / scroll lock**: keep focus in the modal / stop background scrolling.

## Infinite scroll

```tsx
function useInfiniteList<T extends { id: string }>(fetchPage: (cursor: string | null, signal: AbortSignal) => Promise<{ items: T[]; next: string | null }>) {
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "done">("idle");
  const inFlight = useRef(false);

  const loadMore = useCallback(async () => {
    if (inFlight.current || status === "done") return;        // guard: observer can fire repeatedly
    inFlight.current = true; setStatus("loading");
    try {
      const page = await fetchPage(cursor, new AbortController().signal);
      setItems(prev => { const seen = new Set(prev.map(i => i.id)); return [...prev, ...page.items.filter(i => !seen.has(i.id))]; });
      setCursor(page.next);
      setStatus(page.next ? "idle" : "done");
    } catch { setStatus("error"); }
    finally { inFlight.current = false; }
  }, [cursor, status, fetchPage]);
  return { items, status, loadMore };
}

function Feed() {
  const { items, status, loadMore } = useInfiniteList(fetchPosts);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) loadMore(); }, { rootMargin: "400px" }); // prefetch early
    if (sentinel.current) io.observe(sentinel.current);
    return () => io.disconnect();
  }, [loadMore]);
  return (
    <>
      <ul>{items.map(p => <li key={p.id}><PostCard post={p} /></li>)}</ul>
      {status === "loading" && <Spinner />}
      {status === "error" && <button onClick={loadMore}>Retry</button>}
      {status !== "done" ? <div ref={sentinel} aria-hidden="true" /> : <p>You're all caught up</p>}
    </>
  );
}
```

Points to raise: **cursor** pagination beats offset (no duplicates or gaps when items are inserted), dedupe by id anyway, guard against double loads, `rootMargin` to prefetch, error/retry, "done" state, virtualise when the list gets long (module 09), restore scroll position on back navigation, and in production use `useInfiniteQuery` (TanStack) or RTK Query infinite queries (RTK 2.6+).

## Runnable model

```ts run
type Item = { id: string };
// Server with cursor pagination; a new item is inserted at the top between page 1 and page 2.
let db: Item[] = Array.from({ length: 7 }, (_, i) => ({ id: `p${i + 1}` }));
const PAGE = 3;
async function fetchPage(cursor: string | null) {
  await Promise.resolve();
  const start = cursor ? db.findIndex(i => i.id === cursor) + 1 : 0;
  const items = db.slice(start, start + PAGE);
  return { items, next: start + PAGE < db.length ? items[items.length - 1].id : null };
}
async function fetchOffset(page: number) {
  await Promise.resolve();
  return db.slice(page * PAGE, page * PAGE + PAGE);
}

let items: Item[] = []; let cursor: string | null = null; let inFlight = false; let done = false; let loads = 0;
async function loadMore() {
  if (inFlight || done) return;
  inFlight = true; loads++;
  const page = await fetchPage(cursor);
  const seen = new Set(items.map(i => i.id));
  items = [...items, ...page.items.filter(i => !seen.has(i.id))];
  cursor = page.next; done = !page.next; inFlight = false;
}
await Promise.all([loadMore(), loadMore(), loadMore()]);    // observer fired 3 times quickly: one load
db = [{ id: "new" }, ...db];                                // someone posts
while (!done) await loadMore();
console.log("cursor:", items.map(i => i.id).join(","), "| loads:", loads);

// Same scenario with offset pagination shows a duplicate
db = db.filter(i => i.id !== "new");
const p1 = await fetchOffset(0);
db = [{ id: "new" }, ...db];
const p2 = await fetchOffset(1);
console.log("offset:", [...p1, ...p2].map(i => i.id).join(","));
```

## Modal

```tsx
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";                                   // scroll lock
    const focusables = () => dialogRef.current!.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])');
    focusables()[0]?.focus();                                                   // move focus in
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {                                                    // trap focus
        const els = [...focusables()]; const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prevOverflow; previouslyFocused?.focus(); }; // restore
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{title}</h2>
        {children}
        <button onClick={onClose}>Close</button>
      </div>
    </div>,
    document.body,
  );
}
```

Mention the alternative: native `<dialog>` with `showModal()` gives top-layer rendering, `inert` background, Escape handling and focus management for free; add `inert` to the app root if you build it yourself.

## Exercise: focus trap order

Implement `nextFocus(count, current, shift)` that returns the index that receives focus when Tab (or Shift+Tab) is pressed inside a trap of `count` focusable elements, wrapping at both ends.

```ts exercise id=focus-trap
function nextFocus(count: number, current: number, shift: boolean): number {
  // TODO
  return current;
}
console.log([nextFocus(3, 0, false), nextFocus(3, 2, false), nextFocus(3, 0, true), nextFocus(3, 1, true), nextFocus(1, 0, false)].join(" "));
```

```text expect id=focus-trap
1 0 2 0 0
```

```ts solution id=focus-trap
function nextFocus(count: number, current: number, shift: boolean): number {
  return (current + (shift ? -1 : 1) + count) % count;
}
console.log([nextFocus(3, 0, false), nextFocus(3, 2, false), nextFocus(3, 0, true), nextFocus(3, 1, true), nextFocus(1, 0, false)].join(" "));
```

## Exercise: merge pages without duplicates

Implement `mergePages(existing, incoming)` that appends incoming items whose ids are not already present, preserving order, and returns `existing` unchanged (same reference) if nothing is new.

```ts exercise id=merge-pages
type It = { id: string };
function mergePages(existing: It[], incoming: It[]): It[] {
  // TODO
  return [...existing, ...incoming];
}
const a = [{ id: "1" }, { id: "2" }];
const merged = mergePages(a, [{ id: "2" }, { id: "3" }]);
console.log(merged.map(i => i.id).join(","), mergePages(a, [{ id: "1" }]) === a);
```

```text expect id=merge-pages
1,2,3 true
```

```ts solution id=merge-pages
type It = { id: string };
function mergePages(existing: It[], incoming: It[]): It[] {
  const seen = new Set(existing.map(i => i.id));
  const fresh = incoming.filter(i => !seen.has(i.id));
  return fresh.length ? [...existing, ...fresh] : existing;
}
const a = [{ id: "1" }, { id: "2" }];
const merged = mergePages(a, [{ id: "2" }, { id: "3" }]);
console.log(merged.map(i => i.id).join(","), mergePages(a, [{ id: "1" }]) === a);
```

## Interview check

**Q: Why IntersectionObserver instead of a scroll listener?**
> It runs off the main thread's scroll handling, fires only on visibility changes, needs no throttling or layout reads, and `rootMargin` lets you prefetch before the user reaches the end.

**Q: Cursor vs offset pagination?**
> Offsets shift when items are inserted or deleted, causing duplicates or gaps; a cursor (last id/timestamp) continues from a stable position and is cheaper for the database.

**Q: How do you prevent duplicate page loads?**
> An in-flight ref guard (not state, which updates asynchronously), disabling the observer while loading, and deduplicating by id when merging.

**Q: What makes a modal accessible?**
> `role="dialog"`, `aria-modal`, a label, focus moved in and trapped, Escape closes, background inert and non-scrollable, and focus returned to the trigger on close.

**Q: Why render the modal in a portal?**
> To escape parent `overflow: hidden`, `transform` and z-index stacking contexts. Events and context still flow through the React tree.
