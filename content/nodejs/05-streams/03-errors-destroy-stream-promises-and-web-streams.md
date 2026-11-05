---
title: "Stream errors, destroy, stream/promises, object mode and Web Streams interop"
description: How errors and destroy() propagate (and do not) through pipe and pipeline, highWaterMark defaults by version and platform, object mode counting, and converting between Node and Web Streams.
minutes: 17
objectives:
  - Predict which streams are destroyed when one stage fails under pipe vs pipeline
  - Use destroy(err), finished() and the stream/promises API correctly
  - State highWaterMark defaults by Node version, platform and mode
  - Convert with Readable.fromWeb / Readable.toWeb / Writable.fromWeb and explain the backpressure mapping
---

## Explain it like I'm 10

A deeper look at what happens when streams go wrong. Calling destroy() stops a stream and frees its file or socket, and how errors spread depends on whether you used pipe or pipeline. finished() tells you whether a stream ended properly or was closed early, like a visitor leaving mid-download. The default buffer size depends on the Node version and even the operating system. In object mode, the limit counts objects, not bytes. And there are helpers to convert between Node streams and web streams.

Think of a row of garden hoses joined together. If one bursts, with pipe the others keep running and water sprays everywhere. With pipeline, every tap is turned off.

Example: in object mode with highWaterMark 16, the stream buffers up to 16 objects, whether each is 1 byte or 1 MB.

**Words to know**
- **destroy()**: stops a stream and releases resources, optionally with an error.
- **Error propagation**: how an error in one stream affects others.
- **stream/promises**: promise versions like await pipeline(...).
- **highWaterMark default**: the default buffer threshold, which varies by version.
- **Object mode counting**: the threshold counts items, not bytes.
- **Readable.toWeb / fromWeb**: converting between Node and Web Streams.

Every output quoted from "real Node" in this lesson came from Node 24.13 on the same machine. The runnable cells are models (the cell sandbox has no `node:stream`), and each says what it simplifies.

## highWaterMark defaults, precisely

| Stream | Default `highWaterMark` |
|---|---|
| byte streams, Node 22+ on Linux/macOS | **65536** bytes (64 KiB) |
| byte streams, Node 22+ on **Windows** | **16384** bytes (16 KiB): the bump in PR #52037 skipped win32 |
| byte streams, Node 21 and earlier | 16384 bytes |
| `fs.createReadStream` | 65536 bytes (it always had its own 64 KiB default) |
| object mode, every version | **16 objects** |

Do not memorise "64 KiB" without the caveat: on Windows, Node 24 prints `16384 16 16384` for `new Readable().readableHighWaterMark`, an object-mode readable, and `new Writable().writableHighWaterMark`. Read the real value with `stream.getDefaultHighWaterMark(objectMode)` and change the process default with `stream.setDefaultHighWaterMark(false, 16 * 1024)` (19.9+ / 18.17+), or better set `highWaterMark` per stream.

It is a threshold for `push()`/`write()` returning `false`, not a cap. Pushing 1000-byte chunks into a fresh byte readable on Windows returns `true` 16 times, and the 17th push returns `false` with `readableLength` 17000: the chunk that crossed the line is still buffered.

## Object mode

`objectMode: true` makes a stream carry any JS value except `null` (which means end). Every value counts as **1** towards `highWaterMark`, whatever its size, so 16 parsed rows of 1 MB each is 16 MB buffered. Size object-mode HWMs for the largest object you expect. Duplex and Transform can mix modes with `readableObjectMode` / `writableObjectMode` (a line splitter takes bytes in and emits strings out).

## Errors and destroy()

* `stream.destroy(err)` tears the stream down: it stops reading or writing, releases the resource (fd, socket), sets `destroyed = true` and `errored = err`, then emits `'error'` (if `err` was given) followed by `'close'`. Real Node prints `error:x,close true x` for `r.destroy(new Error("x"))` with both listeners attached.
* After `destroy`, `write()` fails with `ERR_STREAM_DESTROYED` and `push()` is ignored.
* `stream.finished(s)` (or `finished` from `node:stream/promises`) settles when the stream is done **or** fails; a stream destroyed before ending rejects with `ERR_STREAM_PREMATURE_CLOSE`. This is how you detect a client that disconnected mid-download.
* `'error'` without a listener is an uncaught exception (EventEmitter rule), so every stream you create by hand needs one, or must be inside `pipeline`.

### pipe does not propagate errors

Real Node: `src.pipe(transform).pipe(dst)` where the transform fails:

```text
pipe:     src.destroyed false   dst.destroyed false       (and the error crashes the process if transform has no 'error' listener)
pipeline: rejects "boom"        src, transform, dst all destroyed: true true true
```

`pipe()` only unpipes on error. The source keeps its file descriptor open and the destination never ends, so an HTTP response hangs. `pipeline` attaches `'error'` and `'close'` handlers to every stage, destroys them all on the first failure and reports that one error.

### stream/promises

```js
import { pipeline, finished } from "node:stream/promises";

app.get("/export", async (req, res, next) => {
  try {
    await pipeline(
      db.queryStream("SELECT * FROM orders"),                        // object mode
      async function* (rows) { for await (const r of rows) yield `${r.id},${r.total}\n`; },
      zlib.createGzip(),
      res,                                                           // client disconnect -> pipeline rejects, DB cursor destroyed
      { signal: AbortSignal.timeout(60_000) },
    );
  } catch (err) {
    if (err.code === "ERR_STREAM_PREMATURE_CLOSE") return;          // client went away: not a server error
    next(err);
  }
});
```

A thrown error inside an async-generator stage rejects the pipeline with that error (real Node: `gen bad row 2`) and destroys the source, which for a DB cursor releases the connection back to the pool.

## A model of pipeline teardown

The model reproduces the rule: on the first error, `pipeline` destroys **every** stage; `pipe` leaves the others alone. It simplifies streams to objects with a `destroy` method and runs the stages synchronously.

```js run
function makeStage(name, failOn) {
  return { name, destroyed: false, log: [],
    process(x) { if (x === failOn) throw new Error(`${name} failed on ${x}`); return x; },
    destroy(err) { if (!this.destroyed) { this.destroyed = true; this.log.push(err ? `destroy(${err.message})` : "destroy()"); } } };
}
function runPipe(stages, items) {        // pipe(): errors are local to the failing stream
  for (const x of items) {
    let v = x;
    for (const s of stages) { try { v = s.process(v); } catch (e) { s.destroy(e); return `pipe: ${e.message}`; } }
  }
  return "pipe: ok";
}
function runPipeline(stages, items) {    // pipeline(): first error destroys everyone
  try { for (const x of items) stages.reduce((v, s) => s.process(v), x); return "pipeline: ok"; }
  catch (e) { for (const s of stages) s.destroy(e); return `pipeline rejected: ${e.message}`; }
}
for (const run of [runPipe, runPipeline]) {
  const stages = [makeStage("file"), makeStage("gzip", 3), makeStage("socket")];
  console.log(run(stages, [1, 2, 3, 4]));
  console.log(stages.map(s => `  ${s.name.padEnd(6)} destroyed=${s.destroyed}`).join("\n"));
}
```

```js exercise id=stream-finished
// Model finished(): given a stream's event log, return how finished() settles.
// Rules (Node semantics): an 'error' event rejects with that error's message;
// 'end' (readable) or 'finish' (writable) resolves "ok";
// 'close' BEFORE end/finish rejects "ERR_STREAM_PREMATURE_CLOSE"; the first deciding event wins.
// Print "<name>: <result>". Expected:
// download complete: ok
// client disconnected: ERR_STREAM_PREMATURE_CLOSE
// disk full: ENOSPC
// upload written: ok
function finishedModel(events) {
  // TODO
  return "pending";
}
const cases = {
  "download complete": ["data", "data", "end", "close"],
  "client disconnected": ["data", "close"],
  "disk full": ["data", "error:ENOSPC", "close"],
  "upload written": ["finish", "close"],
};
for (const [name, ev] of Object.entries(cases)) console.log(`${name}: ${finishedModel(ev)}`);
```

```text expect id=stream-finished
download complete: ok
client disconnected: ERR_STREAM_PREMATURE_CLOSE
disk full: ENOSPC
upload written: ok
```

```js solution id=stream-finished
function finishedModel(events) {
  for (const e of events) {
    if (e.startsWith("error:")) return e.slice(6);
    if (e === "end" || e === "finish") return "ok";
    if (e === "close") return "ERR_STREAM_PREMATURE_CLOSE";
  }
  return "pending";
}
const cases = {
  "download complete": ["data", "data", "end", "close"],
  "client disconnected": ["data", "close"],
  "disk full": ["data", "error:ENOSPC", "close"],
  "upload written": ["finish", "close"],
};
for (const [name, ev] of Object.entries(cases)) console.log(`${name}: ${finishedModel(ev)}`);
```

## Web Streams interop

Node has two stream APIs. Web Streams (`ReadableStream`, `WritableStream`, `TransformStream`, globals since Node 18) are what `fetch`, `Response`, `CompressionStream`, Next.js route handlers and edge runtimes use. Node streams are what `fs`, `http`, `zlib` and most npm packages use.

```js
import { Readable, Writable } from "node:stream";

// fetch body (Web) -> file (Node)
const res = await fetch(url);
await pipeline(Readable.fromWeb(res.body), fs.createWriteStream("file.bin"));

// file (Node) -> Response (Web), e.g. a Next.js route handler
export async function GET() {
  const nodeStream = fs.createReadStream("/data/report.csv");
  return new Response(Readable.toWeb(nodeStream), { headers: { "content-type": "text/csv" } });
}

const webWritable = Writable.toWeb(fs.createWriteStream("out.txt"));
const nodeWritable = Writable.fromWeb(someWritableStream);
```

* `Readable.fromWeb(rs, { objectMode, highWaterMark, encoding, signal })`: real Node returns a byte-mode readable by default (`readableObjectMode === false`), so chunks are Buffers built from the Uint8Arrays.
* `Readable.toWeb(readable)` gives a `ReadableStream` whose chunks are whatever the Node stream produced (strings stay strings).
* Both directions **keep backpressure**: the adapter only `pull`s from Node when the Web side's `desiredSize > 0`, and only `read()`s from the Web reader when the Node side asks via `_read`.
* `Readable.from(asyncIterable)` and `for await` work on both kinds, because a `ReadableStream` is async iterable in Node.

### Web Streams backpressure: desiredSize

A Web `ReadableStream` has a queue and a strategy: `desiredSize = highWaterMark - queued size`. The underlying source's `pull()` is called while `desiredSize > 0`. Same idea as Node's `push()` returning `false`, expressed as a number. The model below implements that rule for a source that produces one chunk per pull and a consumer that reads slower than the source. Simplified: count strategy (each chunk is size 1), synchronous steps.

```js run
function webStreamModel({ hwm, produce, consumeEvery, steps }) {
  const queue = []; let produced = 0, pulls = 0, maxQueued = 0; const log = [];
  for (let t = 0; t < steps; t++) {
    while (hwm - queue.length > 0 && produced < produce) { queue.push(++produced); pulls++; }   // pull while desiredSize > 0
    maxQueued = Math.max(maxQueued, queue.length);
    if (t % consumeEvery === 0 && queue.length) log.push(`t=${t} read ${queue.shift()} desiredSize=${hwm - queue.length}`);
  }
  return { log, pulls, maxQueued };
}
const r = webStreamModel({ hwm: 3, produce: 6, consumeEvery: 2, steps: 12 });
console.log(r.log.join("\n"));
console.log(`pulls=${r.pulls} maxQueued=${r.maxQueued}`);
```

The queue never exceeds `highWaterMark` (3) however slow the reader is.

```js exercise id=web-node-bridge
// Write toNodeChunks(webChunks, { objectMode }) modelling Readable.fromWeb's output:
// in byte mode (default) every Uint8Array chunk is delivered as bytes and you should
// return the concatenated UTF-8 text plus the chunk count; in object mode chunks are
// passed through untouched and you return them as an array. Expected:
// bytes: "hello" from 2 chunks
// objects: [{"id":1},{"id":2}]
const enc = new TextEncoder();
function toNodeChunks(webChunks, { objectMode = false } = {}) {
  // TODO
  return null;
}
const b = toNodeChunks([enc.encode("he"), enc.encode("llo")]);
console.log(`bytes: "${b.text}" from ${b.chunks} chunks`);
console.log(`objects: ${JSON.stringify(toNodeChunks([{ id: 1 }, { id: 2 }], { objectMode: true }))}`);
```

```text expect id=web-node-bridge
bytes: "hello" from 2 chunks
objects: [{"id":1},{"id":2}]
```

```js solution id=web-node-bridge
const enc = new TextEncoder();
function toNodeChunks(webChunks, { objectMode = false } = {}) {
  if (objectMode) return [...webChunks];
  const dec = new TextDecoder();
  let text = "";
  for (const c of webChunks) text += dec.decode(c, { stream: true });   // like a Buffer concat + decode
  text += dec.decode();
  return { text, chunks: webChunks.length };
}
const b = toNodeChunks([enc.encode("he"), enc.encode("llo")]);
console.log(`bytes: "${b.text}" from ${b.chunks} chunks`);
console.log(`objects: ${JSON.stringify(toNodeChunks([{ id: 1 }, { id: 2 }], { objectMode: true }))}`);
```

## Interview check

**Q: What is the default highWaterMark?**
> 16 objects in object mode. For byte streams 64 KiB since Node 22 on Linux and macOS, but still 16 KiB on Windows and on Node 21 and earlier; `fs.createReadStream` uses 64 KiB. Check with `stream.getDefaultHighWaterMark()`.

**Q: A transform in the middle of `a.pipe(b).pipe(c)` errors. What happens?**
> `b` emits `'error'` (fatal if nobody listens); `a` is unpiped but not destroyed, so its fd stays open; `c` never ends, so an HTTP response hangs. With `pipeline`, all three are destroyed and the promise rejects with the error.

**Q: What does `destroy(err)` do and what does `finished` report?**
> It releases the resource, marks the stream destroyed and errored, and emits `'error'` then `'close'`. `finished` resolves on `end`/`finish`, rejects with the error, or rejects with `ERR_STREAM_PREMATURE_CLOSE` when the stream closed before ending, e.g. a client disconnect.

**Q: How do you return a Node stream from a Next.js route handler or pipe a fetch body to disk?**
> `new Response(Readable.toWeb(nodeStream))` for the first, `pipeline(Readable.fromWeb(res.body), fs.createWriteStream(path))` for the second. Both adapters preserve backpressure.

**Q: Why is object-mode highWaterMark dangerous with big objects?**
> It counts objects, not bytes: 16 is the default whatever each object weighs, so large parsed records can buffer hundreds of MB. Lower it, or batch with explicit size limits.
