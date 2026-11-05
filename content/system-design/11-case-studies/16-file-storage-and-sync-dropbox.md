---
title: "Case study: file storage and sync (Dropbox/Google Drive-style)"
description: Syncing files across devices - block-level chunking and dedupe, content-defined chunking, metadata journal and cursors, change notification, conflict handling, sharing and storage economics.
minutes: 20
objectives:
  - Split files into content-addressed blocks so only changed blocks move over the network
  - Keep devices in sync with a per-namespace journal, cursors and long-poll notifications
  - Handle concurrent edits with revisions and conflicted copies, and estimate storage with dedupe
---

## Explain it like I'm 10

This case study designs a file sync service like Dropbox or Google Drive: your files appear on all your devices, small edits send only small amounts of data, and two people editing at once never silently wipe each other's work.

Think of a giant scrapbook made of numbered stickers. A file is just a list of sticker numbers; if two people have the same sticker, it is stored once. Each change to a folder is written in a numbered diary; each device remembers the last diary line it read and asks "what's new after line 41?" If you edit an old copy while someone else already saved a newer one, you get a "conflicted copy" instead of overwriting theirs.

Tiny example: you insert one letter near the start of a file. With fixed-size blocks every later block shifts and changes. With content-defined blocks (cut at certain patterns), only the block with the new letter changes.

Words to know:
- **Block (chunk)**: a piece of a file, stored by its hash.
- **Dedupe**: storing identical blocks only once.
- **Content-defined chunking**: choosing block boundaries from the content itself.
- **Metadata service**: the system that tracks files, folders and their block lists.
- **Journal**: an append-only, numbered list of changes.
- **Cursor**: the last journal number a device has applied.
- **Optimistic commit**: saving only if nobody else changed the file since you started.
- **Conflicted copy**: a second file saved when two edits clash.

## 1. Requirements

**Functional.** Upload and download files of any size, automatic sync across a user's devices, offline edits, version history and restore, sharing folders with other users, links for download.

**Non-functional.**

- 500M users, 100 PB stored; files from bytes to 50 GB.
- A change on one device appears on others within seconds when online.
- **Never lose data**; never silently overwrite a concurrent edit.
- Minimise bandwidth on mobile and slow links (edit 1 byte of a 2 GB file: send kilobytes, not gigabytes).

## 2. Estimates

```text
storage:   100 PB logical; block dedupe across users saves ~a quarter to a third in practice (popular files, copies)
changes:   500M users x 20 file changes/day / 86,400  ~ 116k metadata commits/s average
blocks:    4 MB blocks; 100 PB / 4 MB = 25e9 blocks -> block index ~25e9 x 50 B ~ 1.25 TB (sharded KV)
bandwidth: typical edit touches 1-2 blocks: kilobytes to a few MB per change instead of the whole file
```

## 3. API

```text
POST /v1/blocks/check {hashes[]}                    -> {missing[]}       (which blocks the server lacks)
PUT  /v1/blocks/{sha256}  <bytes>  (or pre-signed URL) -> 201
POST /v1/files/commit {namespaceId, path, baseRev, blockList[], size, mtime}
                                                     -> 200 {rev} | 409 {conflict, currentRev}
GET  /v1/namespaces/{ns}/delta?cursor=...            -> {entries[], cursor, hasMore}
GET  /v1/namespaces/{ns}/longpoll?cursor=...          -> {changes: true|false}   (held up to 60 s)
```

## 4. Data model

```text
blocks        (sha256 PK -> storage location, refcount)        content-addressed, immutable, encrypted at rest
file_revisions(namespace_id, path, rev, block_list[], size, author_device, created_at)
journal       (namespace_id, seq, path, rev, op)                append-only per namespace; seq is the sync cursor
namespaces    (namespace_id, owner)  + memberships (user, namespace, role)   shared folders are namespaces
```

A file is just an ordered list of block hashes. Two users uploading the same 1 GB installer store its blocks once.

## 5. High-level design

```text
desktop/mobile client: file watcher -> chunker + hasher -> local DB of synced state
   1 commit attempt -> server answers "missing blocks"
   2 upload only missing blocks -> block servers -> object storage (blocks)
   3 commit again -> metadata service (sharded by namespace) -> journal append (seq++) -> notify
other devices: long-poll / WebSocket notification -> GET delta?cursor -> download missing blocks -> apply
background: refcount GC of unreferenced blocks (after retention), cold tiering, virus scan, previews
```

Dropbox described this split as the **block server** (bytes) and **metaserver** (namespace journal and file revisions); bytes and metadata scale very differently.

## 6. Deep dive: chunking and dedupe

**Fixed-size blocks** are simple, but inserting one byte near the start shifts every later boundary, so every later block hash changes. **Content-defined chunking** (CDC) chooses boundaries from the content itself, typically where a rolling hash of the last ~48 bytes (Rabin fingerprint, Gear/FastCDC) matches a pattern, so an insertion only changes the chunk it lands in. Backup tools (restic, borg) use CDC; sync products use fixed blocks plus delta encoding or CDC depending on file type.

Delta sync (rsync-style rolling checksums) can go further and send only changed bytes within a block. Compression of blocks before upload saves more on text.

```js run
// Which blocks must be uploaded? The server keeps a set of known block hashes.
function fnv(s) { let h = 0x811c9dc5; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); }
const fixed = (s, n) => s.match(new RegExp(`[\\s\\S]{1,${n}}`, "g"));
const serverBlocks = new Set();
function sync(name, content) {
  const blocks = fixed(content, 8).map(fnv);
  const missing = blocks.filter(h => !serverBlocks.has(h));
  missing.forEach(h => serverBlocks.add(h));
  console.log(`${name}: ${blocks.length} blocks, upload ${missing.length}`);
}
sync("report v1", "Quarterly revenue grew in every region this year.");
sync("report v1 copy (another user)", "Quarterly revenue grew in every region this year.");
sync("report v2 (edit at end)", "Quarterly revenue grew in every region this year!");
```

## 7. Deep dive: sync protocol and conflicts

- Each namespace has an append-only **journal**; every commit gets the next `seq`. A device stores its **cursor** (last seq applied) and asks for `delta?cursor=...`: it never has to scan the tree.
- Change notification uses **long polling** or a WebSocket: the server answers "something changed" and the client pulls the delta, keeping the notification channel tiny.
- Commits are **optimistic**: the client sends `baseRev`, the revision it edited. If the server's current revision is still `baseRev`, the commit succeeds. Otherwise someone else changed the file concurrently, and the server stores the upload as a **conflicted copy** ("report (Ada's conflicted copy).docx") rather than overwrite anything. No data is lost; the user resolves.
- Offline edits queue locally and commit on reconnect using the same rule.
- Large uploads are resumable at block granularity: a commit only succeeds once all blocks exist, so a half-uploaded file never appears on other devices.

## 8. Deep dive: sharing, security, storage economics

- Shared folders are separate namespaces mounted into each member's tree; permission checks happen at the metadata service on every delta and block fetch.
- Blocks are encrypted at rest; dedupe across users leaks a little information (a "do you have this hash?" oracle), which is why some providers dedupe only within a user or use convergent-encryption trade-offs.
- Version history keeps old block lists; GC decrements refcounts when revisions expire, deleting blocks only after a safety window.
- Cold data (most files are rarely read after a month) moves to cheaper storage classes or erasure-coded tiers (for example 6+3 Reed-Solomon instead of 3 full replicas cuts overhead from 3x to 1.5x).

## 9. Bottlenecks and trade-offs

| Decision | Gain | Cost |
|---|---|---|
| Content-addressed blocks | dedupe, resumable uploads, cheap versions | refcount GC, block index size |
| Content-defined chunking | insert-stable boundaries, better dedupe | CPU for rolling hashes, variable chunk sizes |
| Journal + cursor per namespace | O(changes) sync, simple clients | hot namespaces (huge shared folders) concentrate load |
| Conflicted copies | never lose data | users must merge manually |
| Erasure coding for cold data | ~1.5x overhead instead of 3x | slower reconstruction reads |

## Exercise: fixed-size vs content-defined chunks

Version 2 of a file inserts one character. Split both versions with fixed 6-character blocks, and with content-defined chunks that end after each `.`. For each method print how many chunks version 2 has and how many must be uploaded because the server (which has every chunk of version 1) does not already have them.

```js exercise id=sd-cdc
const v1 = "alpha.beta.gamma.";
const v2 = "alpha.bXeta.gamma.";
function fixedChunks(s, n) {
  // TODO
  return [s];
}
function cdcChunks(s) {
  // TODO end a chunk after every "."
  return [s];
}
for (const [name, fn] of [["fixed", s => fixedChunks(s, 6)], ["cdc", cdcChunks]]) {
  const known = new Set(fn(v1));
  const c2 = fn(v2);
  console.log(name, "chunks", c2.length, "upload", c2.filter(c => !known.has(c)).length, JSON.stringify(c2));
}
```

```text expect id=sd-cdc
fixed chunks 3 upload 2 ["alpha.","bXeta.","gamma."]
cdc chunks 3 upload 1 ["alpha.","bXeta.","gamma."]
```

```js solution id=sd-cdc
const v1 = "alpha.beta.gamma.";
const v2 = "alpha.bXeta.gamma.";
function fixedChunks(s, n) {
  const out = [];
  for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n));
  return out;
}
function cdcChunks(s) {
  return s.match(/[^.]*\./g) || [];
}
for (const [name, fn] of [["fixed", s => fixedChunks(s, 6)], ["cdc", cdcChunks]]) {
  const known = new Set(fn(v1));
  const c2 = fn(v2);
  console.log(name, "chunks", c2.length, "upload", c2.filter(c => !known.has(c)).length, JSON.stringify(c2));
}
```

> Version 2 produces the same three chunk strings under both methods, yet the uploads differ. Fixed blocks of version 1 were `alpha.`, `beta.g`, `amma.`: the insertion shifted the boundary, so `gamma.` is new. Content-defined boundaries of version 1 were `alpha.`, `beta.`, `gamma.`, so only the edited chunk is new.

## Exercise: commits with conflicted copies

Implement `commit(device, path, baseRev)`. If `baseRev` equals the file's current revision, accept and return `rev <n>` (incrementing). Otherwise do not overwrite: create `"<path> (<device>'s conflicted copy)"` as a new file at rev 1 and return `conflict -> <that name>`. Print the results and the final file list sorted.

```js exercise id=sd-sync-conflict
const files = { "notes.txt": 1 };
function commit(device, path, baseRev) {
  // TODO
  return "?";
}
console.log("laptop", commit("laptop", "notes.txt", 1));
console.log("phone ", commit("phone", "notes.txt", 1));
console.log("phone ", commit("phone", "notes.txt", 2));
console.log(Object.entries(files).sort().map(([p, r]) => `${p}@${r}`).join(" | "));
```

```text expect id=sd-sync-conflict
laptop rev 2
phone  conflict -> notes.txt (phone's conflicted copy)
phone  rev 3
notes.txt (phone's conflicted copy)@1 | notes.txt@3
```

```js solution id=sd-sync-conflict
const files = { "notes.txt": 1 };
function commit(device, path, baseRev) {
  if (files[path] === baseRev) { files[path]++; return "rev " + files[path]; }
  const copy = `${path} (${device}'s conflicted copy)`;
  files[copy] = 1;
  return "conflict -> " + copy;
}
console.log("laptop", commit("laptop", "notes.txt", 1));
console.log("phone ", commit("phone", "notes.txt", 1));
console.log("phone ", commit("phone", "notes.txt", 2));
console.log(Object.entries(files).sort().map(([p, r]) => `${p}@${r}`).join(" | "));
```

## Interview check

**Q: Why split files into blocks?**
> Only changed blocks are uploaded, interrupted uploads resume per block, identical blocks are stored once across files and users, and versions are cheap lists of hashes. The metadata service stores block lists; block storage stores immutable content-addressed bytes.

**Q: What does content-defined chunking fix?**
> With fixed-size blocks an insertion shifts all later boundaries and every later block changes. Choosing boundaries from a rolling hash of the content keeps boundaries stable around edits, so only the edited chunk changes.

**Q: How do other devices learn about a change quickly and cheaply?**
> A per-namespace journal with monotonically increasing sequence numbers; devices hold a cursor and long-poll (or keep a WebSocket) for "changed" signals, then fetch only the delta since their cursor and download missing blocks.

**Q: Two devices edit the same file offline. What happens?**
> The first commit with the current base revision wins; the second has a stale base revision, so the server saves it as a conflicted copy instead of overwriting. Nothing is lost and the user merges; text formats could use automatic merging, but binary files cannot.

**Q: How do you reduce storage cost at 100 PB?**
> Dedupe blocks, compress, tier cold data to cheaper storage classes, erasure-code cold tiers instead of triple replication, and garbage-collect blocks of expired versions by refcount after a safety window.
