---
title: "Coding task: autocomplete"
description: The most common front-end machine-coding round, with debouncing, caching, race-condition handling, keyboard navigation and ARIA combobox semantics.
minutes: 16
objectives:
  - Build a debounced, cancellable autocomplete component
  - Handle out-of-order responses, caching, empty and error states
  - Implement keyboard navigation and combobox ARIA attributes
---

## Explain it like I'm 10

An autocomplete is a search box that suggests matches as you type. Building one well means waiting for typing to pause, remembering past results, ignoring slow old replies, letting users move through suggestions with the arrow keys, and labelling it so screen readers understand it.

Think of a helpful librarian. You start saying "dino...", she waits until you pause, then suggests "dinosaurs". If you had asked about "dog" earlier, she does not shout that answer over the new one.

Example: you type "ca" then "cat". The "ca" reply arrives after the "cat" reply. A good autocomplete ignores the "ca" reply, so the list shows cat results.

**Words to know**
- **Debounce**: waiting for a pause in typing before searching.
- **Cache**: storing results so repeat searches are instant.
- **Race condition**: an old result arriving after a new one and overwriting it.
- **Keyboard navigation**: arrow keys to move, Enter to choose, Escape to close.
- **ARIA combobox**: the accessibility pattern for an input with a suggestion list.
- **Virtual clock**: a fake timer used to test time-based logic.

## Requirements to confirm

Minimum characters before searching? Debounce delay? Max suggestions? Highlight the match? Client cache? Keyboard support (yes, at senior level). Mouse selection. Loading, empty and error states.

## Component

```tsx
export function Autocomplete({ fetchSuggestions, onSelect }: {
  fetchSuggestions: (q: string, signal: AbortSignal) => Promise<string[]>;
  onSelect: (value: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<string[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const debounced = useDebounce(query.trim(), 250);
  const cache = useRef(new Map<string, string[]>());
  const listId = useId();

  useEffect(() => {
    if (debounced.length < 2) { setItems([]); setOpen(false); return; }
    const hit = cache.current.get(debounced);
    if (hit) { setItems(hit); setOpen(true); return; }
    const ctrl = new AbortController();
    setStatus("loading");
    fetchSuggestions(debounced, ctrl.signal)
      .then(res => { cache.current.set(debounced, res); setItems(res); setStatus("idle"); setOpen(true); setActive(-1); })
      .catch(e => { if (e.name !== "AbortError") setStatus("error"); });
    return () => ctrl.abort();                             // stale requests cannot overwrite newer results
  }, [debounced, fetchSuggestions]);

  function choose(v: string) { setQuery(v); setOpen(false); setActive(-1); onSelect(v); }
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive(a => Math.min(items.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
    else if (e.key === "Enter" && open && active >= 0) { e.preventDefault(); choose(items[active]); }
    else if (e.key === "Escape") setOpen(false);
  }
  return (
    <div className="ac">
      <input role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        value={query} onChange={e => setQuery(e.target.value)} onKeyDown={onKeyDown} onBlur={() => setOpen(false)} />
      {status === "loading" && <span aria-live="polite">Loading…</span>}
      {status === "error" && <span role="alert">Could not load suggestions</span>}
      {open && (
        <ul id={listId} role="listbox">
          {items.length === 0 ? <li role="option" aria-disabled="true" aria-selected="false">No results</li> :
            items.map((it, i) => (
              <li key={it} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                onMouseDown={e => { e.preventDefault(); choose(it); }}>{highlight(it, debounced)}</li>
            ))}
        </ul>
      )}
    </div>
  );
}
```

Notes worth saying out loud: `onMouseDown` + `preventDefault` so the input's blur does not close the list before the click; `fetchSuggestions` must be stable (or the effect re-runs); cache key normalisation (lowercase); an LRU cap for the cache; `useDeferredValue` if filtering locally instead of fetching.

## The logic, runnable with a virtual clock

```ts run
// Simulated typing with debounce 250 ms, server latency varying per query, abort on new query, cache.
let now = 0;
type Timer = { at: number; fn: () => void; id: number };
let timers: Timer[] = []; let tid = 0;
const setT = (fn: () => void, ms: number) => { timers.push({ at: now + ms, fn, id: ++tid }); return tid; };
const clearT = (id: number) => { timers = timers.filter(t => t.id !== id); };
function runUntil(t: number) {
  for (;;) {
    timers.sort((a, b) => a.at - b.at || a.id - b.id);
    const next = timers[0];
    if (!next || next.at > t) break;
    timers.shift(); now = next.at; next.fn();
  }
  now = t;
}
const DB = ["react", "react native", "redux", "remix", "recoil", "rust"];
const latency: Record<string, number> = { re: 400, rea: 50, red: 30 };
const log: string[] = [];
let requests = 0;
function fakeFetch(q: string, signal: { aborted: boolean }, done: (r: string[]) => void) {
  requests++;
  setT(() => { if (signal.aborted) { log.push(`${now}ms drop aborted "${q}"`); return; } done(DB.filter(w => w.startsWith(q))); }, latency[q] ?? 100);
}

let shown: string[] = [];
const cache = new Map<string, string[]>();
let debounceId = 0;
let current: { aborted: boolean } | null = null;
function onType(q: string) {
  clearT(debounceId);
  debounceId = setT(() => search(q), 250);
}
function search(q: string) {
  if (current) current.aborted = true;                  // effect cleanup
  if (q.length < 2) { shown = []; return; }
  const hit = cache.get(q);
  if (hit) { shown = hit; log.push(`${now}ms cache "${q}" -> ${hit.length}`); return; }
  const signal = { aborted: false }; current = signal;
  log.push(`${now}ms fetch "${q}"`);
  fakeFetch(q, signal, r => { cache.set(q, r); shown = r; log.push(`${now}ms show "${q}" -> ${r.join(", ")}`); });
}
const typing: Array<[number, string]> = [[0, "r"], [80, "re"], [400, "rea"], [800, "red"], [1300, "rea"]];
for (const [t, q] of typing) { runUntil(t); onType(q); }
runUntil(3000);
console.log(log.join("\n"));
console.log("requests:", requests, "| final:", shown.join(", "));
```

The slow "re" request (400 ms) was still in flight when "rea" was searched, so it was aborted and its late response dropped; returning to "rea" was served from the cache with no request.

## Exercise: highlight the match

Return the suggestion split into segments, marking the first case-insensitive occurrence of the query: `highlight("React Native", "nat")` gives `["React ", "[Nat]", "ive"]`. Empty segments are dropped; no match returns the whole string.

```ts exercise id=highlight
function highlight(text: string, q: string): string[] {
  // TODO
  return [text];
}
console.log(JSON.stringify(highlight("React Native", "nat")));
console.log(JSON.stringify(highlight("Redux", "re")));
console.log(JSON.stringify(highlight("Vue", "react")));
console.log(JSON.stringify(highlight("abc", "")));
```

```text expect id=highlight
["React ","[Nat]","ive"]
["[Re]","dux"]
["Vue"]
["abc"]
```

```ts solution id=highlight
function highlight(text: string, q: string): string[] {
  if (!q) return [text];
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return [text];
  return [text.slice(0, i), `[${text.slice(i, i + q.length)}]`, text.slice(i + q.length)].filter(Boolean);
}
console.log(JSON.stringify(highlight("React Native", "nat")));
console.log(JSON.stringify(highlight("Redux", "re")));
console.log(JSON.stringify(highlight("Vue", "react")));
console.log(JSON.stringify(highlight("abc", "")));
```

In JSX you would map these to `<mark>` elements, never build HTML strings (XSS).

## Exercise: LRU cache for suggestions

Implement `createLru(max)` with `get(k)` (refreshes recency) and `set(k, v)` (evicts the least recently used when over capacity). A `Map` keeps insertion order.

```ts exercise id=lru
function createLru<V>(max: number) {
  const m = new Map<string, V>();
  return {
    get(k: string): V | undefined { return m.get(k); },   // TODO: refresh recency
    set(k: string, v: V) { m.set(k, v); },                 // TODO: evict
    keys: () => [...m.keys()],
  };
}
const lru = createLru<number>(2);
lru.set("re", 1); lru.set("rea", 2); lru.get("re"); lru.set("red", 3);
console.log(lru.keys().join(","));
```

```text expect id=lru
re,red
```

```ts solution id=lru
function createLru<V>(max: number) {
  const m = new Map<string, V>();
  return {
    get(k: string): V | undefined {
      if (!m.has(k)) return undefined;
      const v = m.get(k)!;
      m.delete(k); m.set(k, v);
      return v;
    },
    set(k: string, v: V) {
      m.delete(k); m.set(k, v);
      if (m.size > max) m.delete(m.keys().next().value!);
    },
    keys: () => [...m.keys()],
  };
}
const lru = createLru<number>(2);
lru.set("re", 1); lru.set("rea", 2); lru.get("re"); lru.set("red", 3);
console.log(lru.keys().join(","));
```

## Interview check

**Q: How do you stop an old response overwriting a newer one?**
> Abort the previous request (AbortController) or ignore its result in the effect cleanup; keying a cache by query also helps. Debouncing alone does not fix it.

**Q: Why `onMouseDown` with `preventDefault` on options?**
> Clicking an option blurs the input first; if blur closes the list, the click never lands. Preventing default on mousedown keeps focus in the input.

**Q: What ARIA does an autocomplete need?**
> Input `role="combobox"` with `aria-expanded`, `aria-controls`, `aria-autocomplete="list"` and `aria-activedescendant`; a `role="listbox"` with `role="option"` children and `aria-selected`.

**Q: Debounce or useDeferredValue here?**
> Debounce for remote search, to limit requests. `useDeferredValue` for filtering a large local list, to keep typing responsive without a fixed delay.

**Q: How would you test it?**
> RTL + MSW: type with user-event, use fake timers or `findBy` for debounced results, assert the listbox options by role, keyboard selection, and that a slow earlier response does not replace a later one.
