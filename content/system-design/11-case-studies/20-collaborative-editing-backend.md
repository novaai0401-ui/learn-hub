---
title: "Case study: collaborative editing back end (Google Docs-style)"
description: The server side of real-time collaboration - routing each document to one collaboration server, revision-numbered operation logs with server-side OT, CRDT relays, snapshots and compaction, presence, permissions, history and failover.
minutes: 20
objectives:
  - Route all editors of a document to a single authoritative session and survive its failure
  - Sequence operations with revision numbers and transform late operations on the server
  - Persist documents as snapshots plus an operation log, with version history and compaction
---

## Explain it like I'm 10

This is the server side of a shared document editor like Google Docs. The server must put everyone's edits in one agreed order, store them safely, and send them to all editors so every screen ends up showing the same text.

Think of a class story written by many kids, with one teacher holding the official copy. Each kid sends "I want to add this word, based on version 7". If the story is already at version 9, the teacher adjusts the change to fit (for example, moving its position if earlier words were added), writes it as version 10, then tells everyone. The teacher writes it in the record book before saying "got it", so nothing acknowledged is lost.

Tiny example: the doc is "cat" at version 1. Ana adds "s" at the end (version 2, "cats"). Ben, still at version 1, adds "a " at position 0. The server keeps Ben's spot at 0 and makes it version 3: "a cats".

Words to know:
- **Operation (op)**: one edit, like "insert x at position 5".
- **Revision**: the version number after each committed op.
- **baseRev**: the revision an editor was looking at when they made an edit.
- **OT (operational transformation)**: adjusting an op so it applies correctly to a newer version.
- **CRDT**: a data type designed so edits merge automatically in any order.
- **Op log**: the ordered list of all committed ops.
- **Snapshot**: a saved full copy of the document at some revision.
- **Owner lease**: a renewable claim that one server is in charge of a document.

## 1. Requirements

The front-end lesson (module 11, "infinite feed UI, autocomplete widget and collaborative editor") covers the editor, local model and OT vs CRDT choice. This lesson is the **back end**.

**Functional.** Open a document, receive the current state, stream edits to and from other editors in real time, presence (cursors, selections), comments, version history (restore to any point), sharing with roles (owner, editor, commenter, viewer).

**Non-functional.**

- 100M documents, 5M concurrently open, up to ~100 simultaneous editors per document (Google Docs caps live editors per doc).
- Edit-to-remote-screen latency p99 < 300 ms in-region.
- **No lost edits**; all editors converge to the same document.
- A collaboration server crash must not lose acknowledged edits.

## 2. Estimates

```text
open docs:     5M concurrent; average 1.5 editors -> 7.5M WebSocket connections -> ~75 gateway nodes at 100k each
edit rate:     typists send batched ops every ~250 ms (4/s); ~20% of connected users type at once
               -> 7.5M x 0.2 x 4 ~ 6M ops/s across the fleet
op size:       ~100 B -> 600 MB/s into op logs; compaction into snapshots keeps storage bounded
per doc:       100 editors x 4 batches/s = 400 ops/s to sequence and fan out to 100 sockets -> 40k msgs/s for one hot doc
```

The hot document, not the fleet total, shapes the design: one document's operations must be ordered in one place.

## 3. API

```text
WebSocket /v1/docs/{docId}/session?token=...
  server -> client: {type:"init", rev, snapshot | ops since client rev}
  client -> server: {type:"op", baseRev, clientOpId, op}
  server -> client: {type:"ack", clientOpId, rev}   (to the author)
  server -> client: {type:"op", rev, op, author}     (to everyone else, already transformed)
  both ways:        {type:"presence", cursor, selection}   (ephemeral, never stored)
REST: GET /v1/docs/{id}/revisions?cursor   POST /v1/docs/{id}:restore {rev}   PUT /v1/docs/{id}/acl
```

## 4. Data model

```text
documents  (doc_id PK, owner, title, latest_rev, latest_snapshot_rev)
op_log     (doc_id, rev, author, client_op_id, op, created_at)  PRIMARY KEY (doc_id, rev)  -- append-only
snapshots  (doc_id, rev, content)        every N ops or M minutes
acl        (doc_id, principal, role)
```

`PRIMARY KEY (doc_id, rev)` is the ordering guarantee: two servers that both think they own a document cannot both write revision 42 (the second insert fails), which acts as a fence against split brain.

## 5. High-level design

```text
clients <-WebSocket-> edge gateways (connections, auth) --route by docId--> collaboration server owning the doc
                                   (rendezvous/consistent hashing + lease in a coordination store)
collab server, per open doc: in-memory doc state + rev counter
   receive op(baseRev) -> transform against ops after baseRev -> assign rev -> append op_log (durable, then ack)
   -> broadcast transformed op to the doc's other sessions; presence relayed without persistence
background: snapshotter (snapshot + truncate eligible log), indexer (search), history service (named versions)
```

Single **owner per document** keeps ordering simple and in memory. Gateways and collab servers scale independently: gateways by connections, collab servers by open documents and op rate.

```js run
// Rendezvous (highest-random-weight) hashing: every gateway computes the same owner for a doc,
// and when a server dies only its documents move.
function fnv(s) { let h = 0x811c9dc5; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193); } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; } // FNV-1a + murmur3 finalizer
const owner = (doc, servers) => servers.reduce((best, s) => (fnv(doc + "|" + s) > fnv(doc + "|" + best) ? s : best));
const docs = Array.from({ length: 1000 }, (_, i) => "doc" + i);
const all = ["cs1", "cs2", "cs3", "cs4"];
const before = Object.fromEntries(docs.map(d => [d, owner(d, all)]));
const load = {}; for (const s of Object.values(before)) load[s] = (load[s] || 0) + 1;
console.log("load", load);
const after = docs.map(d => [d, owner(d, ["cs1", "cs2", "cs4"])]);
const moved = after.filter(([d, s]) => s !== before[d]).length;
console.log("cs3 died: moved", moved, "docs, all of them previously on cs3:", after.every(([d, s]) => s === before[d] || before[d] === "cs3"));
```

## 6. Deep dive: sequencing with revisions (server-side OT)

Each client edits optimistically and sends ops tagged with the **baseRev** it was based on. The server keeps the op log; when an op arrives with `baseRev < currentRev`, the server **transforms** it against every op committed after `baseRev` (the same `transform` function as the front-end lesson), assigns the next revision, persists, acks the author and broadcasts the transformed op. This is the Jupiter/Google Wave and Google Docs model: a central server makes OT tractable because transforms only ever happen against a single linear history.

Clients keep at most one op **in flight** and buffer further typing until the ack (then send the buffer as one op), which bounds the transforms the client must do against incoming ops.

With **CRDTs** (Yjs, Automerge), the server does not transform: it relays updates, persists them, and merges state vectors so a reconnecting client gets exactly the updates it is missing. Ordering is not needed for convergence, but a single owner per document still simplifies persistence, permission checks and fan-out.

## 7. Deep dive: persistence, history and failover

- **Ack after durable append**: an op is acknowledged to its author only after it is written to the op log (replicated store). A collab server crash then loses nothing acknowledged; clients resend unacked ops (deduped by `clientOpId`).
- **Failover**: ownership is a lease in a coordination store (etcd/ZooKeeper/a DB row). On expiry, a new server takes the lease, loads the latest snapshot plus later ops, and clients reconnect with their last seen rev. The `(doc_id, rev)` primary key fences a zombie old owner.
- **Snapshots and compaction**: write a snapshot every N ops; load = latest snapshot + ops after it. Old ops can be deleted or moved to cold storage once they are older than the history retention, except where named versions need them.
- **History**: "version history" is a list of snapshot revisions (and grouped edit sessions by author and time); restore is a **new** op that sets the content, so history stays append-only.
- **Permissions**: checked on session join and on every op (a viewer's socket must not be able to send ops); revocation closes the socket.
- **Presence**: cursors and selections are relayed at a throttled rate (e.g. 10/s), expire with the connection, and never touch the op log.

## 8. Deep dive: hot documents and limits

A document with 1,000 viewers and 100 editors produces heavy fan-out from one owner. Options: cap live editors (others join read-only and receive batched updates), fan out through gateway-level pub/sub (owner publishes once per gateway, not once per socket), batch ops per 50 ms window for broadcast, and degrade presence first under load.

## 9. Bottlenecks and trade-offs

| Decision | Gain | Cost |
|---|---|---|
| One owner per document | total order, in-memory state | hot doc limited to one node; failover pause of a lease period |
| Server-side OT with revisions | compact ops, central authority | transform functions for every op type pair |
| CRDT relay | offline-friendly, no transforms | metadata growth, larger updates, GC of tombstones |
| Ack after durable append | no lost acknowledged edits | write latency on the typing path (batch to amortise) |
| Snapshots every N ops | fast load, bounded replay | snapshot writes; history needs retention rules |

## Exercise: server-side sequencing with revisions

The server holds `doc` and a `log` of committed insert ops (`log[i]` is revision `i + 1`). Implement `receive(op)`: transform `op` against every logged op with revision greater than `op.baseRev` (shift `pos` by the other op's text length if the other op's position is before it, or equal with a smaller site id), apply it, append it, and return `rev <n>: <doc>`.

```js exercise id=sd-collab-server-ot
let doc = "abc";
const log = [];
function transform(op, against) {
  // TODO
  return op;
}
function receive(op) {
  // TODO
  return "rev ?: " + doc;
}
console.log(receive({ site: 1, baseRev: 0, pos: 1, text: "X" }));   // A typed at rev 0
console.log(receive({ site: 2, baseRev: 0, pos: 3, text: "Y" }));   // B also at rev 0: must shift past A's X
console.log(receive({ site: 3, baseRev: 1, pos: 0, text: "Z" }));   // C saw rev 1 only
```

```text expect id=sd-collab-server-ot
rev 1: aXbc
rev 2: aXbcY
rev 3: ZaXbcY
```

```js solution id=sd-collab-server-ot
let doc = "abc";
const log = [];
function transform(op, against) {
  if (against.pos < op.pos || (against.pos === op.pos && against.site < op.site)) {
    return { ...op, pos: op.pos + against.text.length };
  }
  return op;
}
function receive(op) {
  let t = op;
  for (const committed of log.slice(op.baseRev)) t = transform(t, committed);
  doc = doc.slice(0, t.pos) + t.text + doc.slice(t.pos);
  log.push(t);
  return `rev ${log.length}: ${doc}`;
}
console.log(receive({ site: 1, baseRev: 0, pos: 1, text: "X" }));
console.log(receive({ site: 2, baseRev: 0, pos: 3, text: "Y" }));
console.log(receive({ site: 3, baseRev: 1, pos: 0, text: "Z" }));
```

> C's op is transformed only against revision 2 (B's `Y` at position 4), which is after position 0, so it is unchanged. The stored ops are the **transformed** ones, so later transforms always run against the linear history.

## Exercise: snapshot replay cost

Snapshots are taken every 100 revisions (at 100, 200, ...). Loading revision `r` reads the latest snapshot at or below `r` (none below 100: start from the empty document at revision 0) and replays the ops after it. Print the snapshot used and the ops replayed for each requested revision.

```js exercise id=sd-collab-snapshot
const interval = 100;
function loadPlan(rev) {
  // TODO return { snapshot, replay }
  return { snapshot: 0, replay: rev };
}
for (const r of [99, 100, 250, 1234]) console.log(r, JSON.stringify(loadPlan(r)));
```

```text expect id=sd-collab-snapshot
99 {"snapshot":0,"replay":99}
100 {"snapshot":100,"replay":0}
250 {"snapshot":200,"replay":50}
1234 {"snapshot":1200,"replay":34}
```

```js solution id=sd-collab-snapshot
const interval = 100;
function loadPlan(rev) {
  const snapshot = Math.floor(rev / interval) * interval;
  return { snapshot, replay: rev - snapshot };
}
for (const r of [99, 100, 250, 1234]) console.log(r, JSON.stringify(loadPlan(r)));
```

## Interview check

**Q: How do all editors of one document see the same order of edits?**
> Route every session for a document to one collaboration server (consistent or rendezvous hashing plus a lease), which assigns monotonically increasing revisions, transforms late ops against the history since their base revision, persists them and broadcasts the transformed ops.

**Q: What happens when the collaboration server for a document crashes?**
> Its lease expires; another server acquires it, loads the latest snapshot plus subsequent ops from the durable log, and clients reconnect and resend unacknowledged ops (deduped by client op id). Nothing acknowledged is lost because acks follow durable appends; the `(doc, rev)` key fences a zombie owner.

**Q: Why ack only after persisting?**
> Otherwise a crash after the ack but before the write loses an edit the user believes is saved, and other clients may have applied it, so replicas diverge. Batch ops every few hundred milliseconds to keep the write cost low.

**Q: How do you store and load a document with millions of edits?**
> Periodic snapshots plus an append-only op log; load the latest snapshot and replay the few ops after it. Compact or archive ops older than the history retention; restores are new ops, so history stays append-only.

**Q: Does a CRDT back end still need a single owner per document?**
> Not for convergence, since CRDT merges commute. A single owner still simplifies permission checks, persistence ordering, fan-out and snapshotting, so most systems route a document to one server anyway, with state vectors to sync reconnecting clients.
