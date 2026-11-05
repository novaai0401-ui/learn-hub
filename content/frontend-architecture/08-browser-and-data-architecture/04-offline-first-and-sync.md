---
title: Offline-first and synchronisation
description: Storage options and quotas, the outbox pattern with idempotency keys and backoff, Background Sync, conflict resolution (last-write-wins, version checks, field-level three-way merge, CRDTs), and the UX of being offline.
minutes: 16
objectives:
  - Choose browser storage (IndexedDB, Cache Storage, OPFS, localStorage) and handle quotas and eviction
  - Implement an outbox that replays mutations with idempotency keys and exponential backoff
  - Resolve conflicts with optimistic concurrency and a field-level three-way merge
---

## Explain it like I'm 10

An offline-first app keeps working without internet, saving changes locally and sending them when the connection returns. The hard part is what to do when two copies changed differently.

**Picture it:** writing letters on a plane. You put them in an "outbox" tray. When you land, you post them all. Each letter has a number so that if one is posted twice, the receiver ignores the copy. If your friend edited the same shared shopping list while you were away, you need a rule for combining them.

**Tiny example:** offline, you rename a task to "Buy milk"; meanwhile your partner marks it done. A field-level merge keeps both changes because they touched different fields. If both renamed it, last-write-wins picks the later one, or the app asks.

**Words to know:**
- **Offline-first**: designed to work without a network by default.
- **IndexedDB**: the browser's main storage database.
- **Quota**: how much the browser lets a site store.
- **Outbox pattern**: queue changes locally and send later.
- **Idempotency key**: an id that makes resends safe.
- **Background Sync**: a browser feature to retry when back online.
- **Conflict resolution**: rules for combining different changes.
- **CRDT**: a data type designed to merge automatically without conflicts.

## Storage

| Store | Good for | Notes |
|---|---|---|
| **IndexedDB** (via `idb`, Dexie) | structured app data, outbox queues | async, transactional, large; available in workers and service workers |
| **Cache Storage** | HTTP responses (service worker caches) | request/response pairs |
| **OPFS** (Origin Private File System) | large files, SQLite-in-WASM | fast synchronous access handles in workers |
| **localStorage** | tiny preferences | synchronous (blocks the main thread), strings only, about 5 MB, not in workers |

Quota is a share of disk per origin (Chromium allows an origin up to roughly 60 percent of disk; Safari has historically been stricter and evicts script-writable storage for sites not visited in 7 days unless installed as a home-screen web app). Call `navigator.storage.persist()` to request persistent storage and `navigator.storage.estimate()` to check usage. Assume storage can disappear and the server is the source of truth.

## The outbox pattern

Writes made offline go into a durable **outbox** (IndexedDB) with an **idempotency key**, the UI updates optimistically, and a sync loop replays the outbox in order when online (`online` event, Background Sync's `sync` event in Chromium, or on next app start). The server deduplicates by key, so retries after a lost response do not double-apply.

```js run
// Deterministic simulation: a flaky network that fails specific attempts.
const failAttempts = new Set([1, 2, 4]);      // attempt numbers that fail (network error)
let attempt = 0;
const serverApplied = new Map();              // idempotency key -> result
async function send(op) {
  attempt++;
  if (failAttempts.has(attempt)) {
    if (attempt === 4) serverApplied.set(op.key, "applied");   // request reached server, response lost
    throw new Error("network");
  }
  if (serverApplied.has(op.key)) return "duplicate ignored";
  serverApplied.set(op.key, "applied");
  return "applied";
}
const outbox = [
  { key: "op-1", type: "addItem", sku: "A" },
  { key: "op-2", type: "addItem", sku: "B" },
  { key: "op-3", type: "setQty", sku: "A", qty: 3 },
];
const backoff = n => Math.min(30_000, 1000 * 2 ** n);   // 1 s, 2 s, 4 s ... capped (add jitter in real code)
let virtualWait = 0;
while (outbox.length) {
  const op = outbox[0];
  for (let tries = 0; ; tries++) {
    try { console.log(`${op.key}: ${await send(op)}`); outbox.shift(); break; }
    catch { virtualWait += backoff(tries); console.log(`${op.key}: failed, retry in ${backoff(tries)} ms`); }
  }
}
console.log(`server state: ${[...serverApplied.keys()].join(", ")}; total backoff ${virtualWait} ms`);
```

op-2's first attempt reached the server but the response was lost; the retry was recognised by its key. Without idempotency keys the item would be added twice.

## Conflicts

Two devices (or a user and a colleague) edit the same record while one is offline.

- **Last-write-wins**: simplest; silently loses one edit. Acceptable for low-value fields.
- **Optimistic concurrency**: each record has a `version` (or ETag). Writes send `If-Match: "v7"`; the server rejects with `412 Precondition Failed` (or 409) if it moved on, and the client must merge or ask the user.
- **Field-level three-way merge**: compare base (what the client started from), local and remote. Fields changed on only one side merge automatically; fields changed on both sides to different values are true conflicts.
- **CRDTs** (Yjs, Automerge): data types that merge automatically and deterministically; the standard for collaborative editing, with more storage and complexity.

```js exercise id=merge
// Implement merge3(base, local, remote): for each field in any of the three objects, if local and remote
// agree, take that; if only one side changed vs base, take that side; otherwise it is a conflict:
// keep remote's value and record the field. Return { merged, conflicts } with conflicts sorted.
function merge3(base, local, remote) {
  // TODO
  return { merged: remote, conflicts: [] };
}
const base = { title: "Plan", status: "open", owner: "ann", due: "2026-01-10" };
const local = { title: "Q1 plan", status: "open", owner: "bob", due: "2026-01-10" };
const remote = { title: "Plan", status: "done", owner: "cat", due: "2026-01-10", tag: "ops" };
console.log(merge3(base, local, remote));
```

```text expect id=merge
{
  "merged": {
    "title": "Q1 plan",
    "status": "done",
    "owner": "cat",
    "due": "2026-01-10",
    "tag": "ops"
  },
  "conflicts": [
    "owner"
  ]
}
```

```js solution id=merge
function merge3(base, local, remote) {
  const merged = {}, conflicts = [];
  const keys = [...new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])];
  for (const k of keys) {
    const b = base[k], l = local[k], r = remote[k];
    if (l === r) merged[k] = l;
    else if (l === b) merged[k] = r;
    else if (r === b) merged[k] = l;
    else { merged[k] = r; conflicts.push(k); }
  }
  return { merged, conflicts: conflicts.sort() };
}
const base = { title: "Plan", status: "open", owner: "ann", due: "2026-01-10" };
const local = { title: "Q1 plan", status: "open", owner: "bob", due: "2026-01-10" };
const remote = { title: "Plan", status: "done", owner: "cat", due: "2026-01-10", tag: "ops" };
console.log(merge3(base, local, remote));
```

## UX of offline

- Show connectivity honestly (`navigator.onLine` is only a hint: it is true on a captive portal; confirm with a real request).
- Mark pending items ("saving...", "will sync when online") and failed ones with a retry action.
- Read paths: app shell precached by the service worker, data from IndexedDB, then refresh from network (stale-while-revalidate at the data layer).
- Auth tokens expire while offline: queue operations with enough context to re-authenticate before replay.

## Interview check

**Q: How do you design a form that works offline?**
> Persist the mutation to an IndexedDB outbox with an idempotency key, update the UI optimistically marked as pending, and replay the outbox in order when connectivity returns (online event, Background Sync where available, or app start), with exponential backoff and jitter. The server deduplicates by key.

**Q: Why are idempotency keys necessary?**
> A request can succeed on the server while the response is lost. Retrying without a key repeats the side effect (duplicate order). With a key, the server recognises the retry and returns the original result.

**Q: How do you handle two offline edits to the same record?**
> Detect with versions or ETags (412/409 on conflict). Resolve with a field-level three-way merge against the common base, auto-merging non-overlapping changes and surfacing true conflicts to the user; use last-write-wins only for low-value fields, and CRDTs for real-time collaborative content.

**Q: localStorage vs IndexedDB?**
> localStorage is synchronous, string-only, small and main-thread only; fine for a theme preference. IndexedDB is asynchronous, transactional, stores structured data and blobs, works in workers and service workers, and is the right place for offline data.

**Q: Can you rely on browser storage persisting?**
> No. Browsers evict under storage pressure, Safari may clear script-writable storage for sites not visited recently, and users clear data. Request persistence, keep the server authoritative, and design the client to rebuild from the server.
