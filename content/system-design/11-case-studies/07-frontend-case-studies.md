---
title: "Case study: infinite feed UI, autocomplete widget and collaborative editor"
description: Three front-end system design rounds with RADIO - a virtualized infinite feed, an accessible autocomplete with request racing control, and a real-time collaborative editor with OT/CRDT.
minutes: 20
objectives:
  - Design an infinite feed with virtualization, pagination, optimistic updates and a11y
  - Design an autocomplete with debouncing, caching, race handling and the ARIA combobox pattern
  - Design a collaborative editor with CRDT/OT, presence and offline sync
---

## Explain it like I'm 10

This lesson works through three front-end design rounds: an endless scrolling feed, an autocomplete search box, and a document many people edit at once, like Google Docs.

The feed is like a very long scroll of paper where only the bit in front of your eyes is actually drawn, so a cheap phone does not have to hold thousands of posts at once. The autocomplete is like asking a friend for words as you spell: if you ask "ca" and then "cat", and the "ca" answer arrives late, you ignore it because it is old news. The shared editor is like two kids writing in one notebook: if Ana adds a word near the start, Ben's planned spot further along moves over by that many letters.

Tiny example: base text "hat". Ana inserts "c" at position 0 and Ben inserts "!" at position 3. After Ana's change, Ben's position shifts to 4, giving "chat!".

Words to know:
- **Virtualization**: rendering only the list items currently on screen.
- **Infinite scroll**: loading more items as the user nears the bottom.
- **Optimistic update**: showing a change immediately and undoing it if the server says no.
- **Debounce**: waiting a short pause in typing before sending a request.
- **Race condition (stale response)**: an older answer arriving after a newer one.
- **ARIA combobox**: the accessibility pattern for a text box with a suggestion list.
- **OT (operational transformation)**: adjusting concurrent edits so they apply correctly.
- **CRDT**: a data type whose copies merge automatically without conflicts.

## Infinite feed UI

**R.** Infinite scroll of posts with media, like/comment, new-posts indicator, works on low-end phones, LCP < 2.5 s, INP < 200 ms, keyboard and screen-reader accessible.

**A.** Server-render the first page (SSR/streaming) for LCP; client hydrates a feed component backed by a server-state cache; `IntersectionObserver` sentinel loads the next page; **virtualized list** keeps DOM nodes bounded.

**D.** Normalized store `{ posts: byId, users: byId, feed: { ids, cursor, hasMore } }`.

**I.** `GET /feed?cursor&limit=20 → { items, nextCursor }`; `POST /posts/:id/like` (optimistic, rollback on error).

**O.** Virtualization with variable heights (measure and cache heights), image `loading=lazy` + reserved aspect ratio (CLS), prefetch the next page when 2 screens away, scroll restoration on back navigation, `role="feed"` with `aria-setsize`/`aria-posinset` on articles, "N new posts" banner instead of shifting content.

```js run
// Virtualization maths with variable item heights: which items to render for a scroll position.
const heights = Array.from({ length: 10000 }, (_, i) => (i % 5 === 0 ? 400 : 120)); // media posts every 5th
const offsets = []; let acc = 0; for (const h of heights) { offsets.push(acc); acc += h; }
function visibleRange(scrollTop, viewport, overscan = 3) {
  let lo = 0, hi = offsets.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (offsets[mid] <= scrollTop) lo = mid; else hi = mid - 1; }
  let end = lo; while (end < heights.length && offsets[end] < scrollTop + viewport) end++;
  return [Math.max(0, lo - overscan), Math.min(heights.length - 1, end - 1 + overscan)];
}
console.log("total height px:", acc);
console.log("render items at scrollTop 0:", visibleRange(0, 800));
console.log("render items at scrollTop 500000:", visibleRange(500000, 800));
```

## Autocomplete widget

**R.** Suggestions as you type, keyboard navigation, mouse, screen reader support, configurable data source, highlighting, works with slow networks.

**Interface.** `<Autocomplete fetchSuggestions={(q, {signal}) => Promise<Item[]>} onSelect debounceMs={150} minChars={2} renderItem />`.

**Key mechanics.**

- Debounce input (150-300 ms); cache results per query (LRU) and reuse prefix results when possible.
- **Race conditions:** responses can arrive out of order; ignore stale ones (track latest request id) and `AbortController.abort()` the previous fetch.
- ARIA combobox pattern (WAI-ARIA APG): input `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant` pointing at the highlighted `role="option"` in a `role="listbox"`; Up/Down/Enter/Escape; announce result count via a live region.
- States: idle, loading, results, empty, error; don't flash the spinner for fast responses.

## Exercise: ignore stale responses

Responses arrive out of order. Implement `onInput(q)` so only the response for the **latest** query updates `shown`. Each fake request resolves after the given delay (ms). Print the final shown result and how many responses were ignored.

```js exercise id=sd-ac-race
const delays = { a: 50, ab: 10, abc: 30 };
const fakeFetch = q => new Promise(r => setTimeout(() => r(`results for ${q}`), delays[q]));
let shown = null, ignored = 0, latest = 0;
function onInput(q) {
  // TODO capture a request id; only apply if it is still the latest
  return fakeFetch(q).then(res => { shown = res; });
}
await Promise.all(["a", "ab", "abc"].map(onInput));
console.log(shown, "| ignored", ignored);
```

```text expect id=sd-ac-race
results for abc | ignored 2
```

```js solution id=sd-ac-race
const delays = { a: 50, ab: 10, abc: 30 };
const fakeFetch = q => new Promise(r => setTimeout(() => r(`results for ${q}`), delays[q]));
let shown = null, ignored = 0, latest = 0;
function onInput(q) {
  const id = ++latest;
  return fakeFetch(q).then(res => { if (id === latest) shown = res; else ignored++; });
}
await Promise.all(["a", "ab", "abc"].map(onInput));
console.log(shown, "| ignored", ignored);
```

## Collaborative editor (Google Docs-style)

**R.** Multiple users edit the same document in real time, see cursors/presence, offline edits merge, history/versions, permissions, 50 concurrent editors per doc.

**A.**

```text
editor (ProseMirror/Lexical/Slate) <-> local CRDT/OT doc <-> sync provider (WebSocket) <-> collaboration server (per-doc room, sharded by doc id)
                                                                                          -> persistence (snapshots + update log)
presence (cursors, selections) sent as ephemeral awareness messages, not stored
```

**OT vs CRDT.**

| | Operational Transformation | CRDT |
|---|---|---|
| Idea | transform concurrent ops against each other | data structure whose merges always converge |
| Server | central server orders ops (Google Docs) | can be peer-to-peer; server is just relay/storage |
| Offline | harder (long divergence) | natural |
| Libraries | ShareDB, OT.js | Yjs, Automerge |
| Cost | complex transform functions | metadata/tombstones growth (mitigated by GC/compaction) |

Persistence: append updates, compact into periodic snapshots; load = snapshot + later updates (the server side is designed in full in [collaborative editing back end](/learn/system-design/11-case-studies/20-collaborative-editing-backend)). Permissions are checked when joining a room and per update on the server. Undo must be per user (undo my changes only).

## Exercise: transform concurrent inserts

Basic OT for text inserts: two users concurrently insert at positions in the same base text. To apply B's op after A's, shift B's position by A's length if A's position is before B's (or equal and A's site id is smaller). Apply both orders and print that they converge.

```js exercise id=sd-ot-insert
const base = "helo world";
const opA = { pos: 3, text: "l", site: 1 };
const opB = { pos: 10, text: "!", site: 2 };
const apply = (s, op) => s.slice(0, op.pos) + op.text + s.slice(op.pos);
function transform(op, against) {
  // TODO return op with adjusted pos
  return op;
}
const viaA = apply(apply(base, opA), transform(opB, opA));
const viaB = apply(apply(base, opB), transform(opA, opB));
console.log(viaA, "|", viaB, "|", viaA === viaB);
```

```text expect id=sd-ot-insert
hello world! | hello world! | true
```

```js solution id=sd-ot-insert
const base = "helo world";
const opA = { pos: 3, text: "l", site: 1 };
const opB = { pos: 10, text: "!", site: 2 };
const apply = (s, op) => s.slice(0, op.pos) + op.text + s.slice(op.pos);
function transform(op, against) {
  if (against.pos < op.pos || (against.pos === op.pos && against.site < op.site)) {
    return { ...op, pos: op.pos + against.text.length };
  }
  return op;
}
const viaA = apply(apply(base, opA), transform(opB, opA));
const viaB = apply(apply(base, opB), transform(opA, opB));
console.log(viaA, "|", viaB, "|", viaA === viaB);
```

## Interview check

**Q: Why virtualize a long feed and what makes it hard?**
> DOM size drives memory, layout and INP; rendering only visible items keeps it constant. Hard parts: variable/unknown heights (measure and cache), scroll anchoring when items above change, restoring position, and keeping find-in-page and a11y reasonable.

**Q: How do you avoid showing stale autocomplete results?**
> Track the latest request id and ignore older responses, and abort superseded requests with AbortController; also debounce and cache.

**Q: Which ARIA pattern does an autocomplete use?**
> The combobox pattern: input with `role="combobox"`, `aria-expanded`, `aria-controls` to a `listbox`, `aria-activedescendant` for the highlighted option, keyboard handling for arrows, Enter and Escape, and a live region for counts.

**Q: OT or CRDT for a new collaborative editor?**
> CRDT (Yjs/Automerge) for offline support, simpler server and mature editor bindings; OT if you already have a central server ordering model and want compact history. Both need presence, permissions, persistence and compaction.

**Q: How do you persist a CRDT document efficiently?**
> Store incremental updates as they arrive and periodically compact them into a snapshot (encoded state), garbage-collecting tombstones when safe; load = snapshot + subsequent updates.
