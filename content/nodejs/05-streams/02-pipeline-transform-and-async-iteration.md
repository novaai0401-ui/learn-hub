---
title: "pipeline, Transform, object mode and async iteration"
description: Why pipeline replaced pipe, writing Transforms correctly, object-mode streams, async generators as stream stages, and Web Streams interop.
minutes: 15
objectives:
  - Use stream.pipeline (promise form) and explain what it does that pipe does not
  - Write a correct Transform, including flush and async work
  - Build object-mode pipelines with async generators
  - Convert between Node streams and Web Streams
---

## Explain it like I'm 10

pipeline connects several streams in a row and, unlike the older pipe, cleans up everything and reports errors if any step fails. Transform streams change data as it flows. Streams can carry objects instead of bytes. You can also write a stream step as an async generator, and read streams with for await. Node streams can be converted to the web standard streams too.

Think of a factory line: raw material, cutter, painter, packer. If the painter breaks down, a good supervisor (pipeline) stops the whole line and tidies up, instead of leaving the cutter piling up parts.

Example: pipeline(createReadStream("log.gz"), createGunzip(), splitLines, createWriteStream("out.txt")). If gunzip finds bad data, every stream in the line is destroyed and you get one error. With .pipe() the other streams would stay open.

**Words to know**
- **pipe**: connects streams but does not forward errors or clean up.
- **pipeline**: connects streams with error handling and cleanup.
- **Transform**: a stream that receives chunks and pushes modified ones.
- **Object mode**: streams whose chunks are JavaScript objects.
- **Async iteration**: reading a stream with for await.
- **Web Streams**: the browser standard ReadableStream and WritableStream.

## pipe vs pipeline

```js
// Leaks on error: if gzip fails, the file streams are not destroyed and fds stay open
src.pipe(gzip).pipe(dest);

// Correct (Node 15+ promise API)
import { pipeline } from "node:stream/promises";
await pipeline(
  fs.createReadStream("access.log"),
  zlib.createGzip(),
  fs.createWriteStream("access.log.gz"),
  { signal: AbortSignal.timeout(30_000) },
);
```

`pipeline`:

* handles backpressure between every pair;
* on any error (or abort) **destroys every stream** in the chain and rejects with the first error;
* waits for the last stream to finish (`'finish'`/`'close'`), not just for the first to end;
* accepts **async generator functions** as stages and async iterables as the source.

`stream.finished(stream)` (also in `stream/promises`) waits for one stream to end or fail.

## Transform

```js
import { Transform } from "node:stream";

class LineSplitter extends Transform {
  constructor() { super({ readableObjectMode: true }); this.tail = ""; }
  _transform(chunk, encoding, callback) {
    const lines = (this.tail + chunk.toString("utf8")).split("\n");
    this.tail = lines.pop();                 // incomplete last line waits for the next chunk
    for (const l of lines) this.push(l);
    callback();                              // signal "ready for the next chunk" (only after the work)
  }
  _flush(callback) {                         // input ended: emit what is left
    if (this.tail) this.push(this.tail);
    callback();
  }
}
```

Rules: call `callback()` exactly once per chunk, **after** async work completes (or `callback(err)` to fail the pipeline); never `throw` from `_transform`; push in `_flush` for trailing data. Note `chunk.toString()` per chunk here is only correct for ASCII; for UTF-8 use `setEncoding` upstream or a `StringDecoder` (see the Buffers lesson).

## Async generators as stages

In modern code, most custom transforms are just async generators. They get backpressure for free because generators are pull-based.

```js
await pipeline(
  fs.createReadStream("events.ndjson"),
  split2(),                                            // or the LineSplitter above
  async function* (lines) { for await (const l of lines) yield JSON.parse(l); },
  async function* (events) { for await (const e of events) if (e.type === "purchase") yield `${e.userId},${e.amount}\n`; },
  fs.createWriteStream("purchases.csv"),
);
```

The model below implements the same shape with plain async generators: a line splitter that handles chunk boundaries, an object-mode parse/filter stage, and a sink. It simplifies by using strings rather than Buffers and an in-memory sink.

```js run
async function* source() {            // chunks split lines (and JSON) at arbitrary points
  yield '{"type":"view","u":1}\n{"type":"purch';
  yield 'ase","u":2,"amt":30}\n{"type":"purchase","u":3,';
  yield '"amt":12}\n{"type":"view","u":4}';
}
async function* splitLines(chunks) {
  let tail = "";
  for await (const c of chunks) {
    const parts = (tail + c).split("\n");
    tail = parts.pop();
    yield* parts;
  }
  if (tail) yield tail;                  // the _flush equivalent
}
async function* parse(lines) { for await (const l of lines) yield JSON.parse(l); }
async function* purchases(events) { for await (const e of events) if (e.type === "purchase") yield e; }
async function pipelineModel(src, ...stages) {
  let it = src;
  for (const s of stages.slice(0, -1)) it = s(it);
  return stages.at(-1)(it);
}
const rows = [];
await pipelineModel(source(), splitLines, parse, purchases, async (it) => { for await (const p of it) rows.push(`${p.u},${p.amt}`); });
console.log(rows.join("\n"));
```

```js exercise id=stream-batch
// Write an object-mode stage batch(size) that groups items into arrays of `size`,
// emitting a final partial batch. Then sum each batch. Expected output:
// [1,2,3] sum=6
// [4,5,6] sum=15
// [7] sum=7
async function* numbers() { for (let i = 1; i <= 7; i++) yield i; }
function batch(size) {
  return async function* (items) {
    // TODO
    for await (const x of items) yield [x];
  };
}
for await (const b of batch(3)(numbers())) console.log(`${JSON.stringify(b)} sum=${b.reduce((a, c) => a + c, 0)}`);
```

```text expect id=stream-batch
[1,2,3] sum=6
[4,5,6] sum=15
[7] sum=7
```

```js solution id=stream-batch
async function* numbers() { for (let i = 1; i <= 7; i++) yield i; }
function batch(size) {
  return async function* (items) {
    let buf = [];
    for await (const x of items) {
      buf.push(x);
      if (buf.length === size) { yield buf; buf = []; }
    }
    if (buf.length) yield buf;
  };
}
for await (const b of batch(3)(numbers())) console.log(`${JSON.stringify(b)} sum=${b.reduce((a, c) => a + c, 0)}`);
```

Batching like this is how you turn a 5-million-row stream into bulk DB inserts of 1,000 rows each with bounded memory.

## Readable helpers and async iteration

* `for await (const chunk of readable)` reads with backpressure; `break` or a thrown error **destroys** the stream.
* `Readable.from(iterable)` turns an array or generator into an object-mode readable.
* Readable has iterator-helper-like methods (`map`, `filter`, `take`, `toArray`, with a `concurrency` option for `map`): experimental in Node 17+, still marked experimental, so prefer generators in production.

## Web Streams interop

`fetch` bodies are **Web Streams** (`ReadableStream`), not Node streams.

```js
import { Readable, Writable } from "node:stream";
const res = await fetch(url);
await pipeline(Readable.fromWeb(res.body), fs.createWriteStream("file.bin"));
const web = Readable.toWeb(fs.createReadStream("big.csv"));   // for Response bodies in Next.js route handlers
```

Web Streams use `highWaterMark` plus a queuing strategy and pull-based `desiredSize` for backpressure: same idea, different API.

## Interview check

**Q: Why use `pipeline` instead of `.pipe()`?**
> `pipe` does not propagate errors or destroy the other streams, so an error leaks file descriptors and can leave requests hanging. `pipeline` destroys all streams on error or abort, reports a single error, and resolves only when the destination has finished.

**Q: How do you write a Transform that does async work per chunk?**
> Do the work, then call `callback()` (or `callback(err)`); the stream will not deliver the next chunk until then, which preserves backpressure. Or write the stage as an async generator inside `pipeline`.

**Q: What is object mode?**
> Streams that carry arbitrary JS values instead of Buffers/strings; `highWaterMark` then counts objects (default 16). Used for parsed rows, events and DB records.

**Q: Process a 20 GB NDJSON file and insert into Postgres. How?**
> `pipeline(createReadStream, line splitter, parse generator, batch(1000) generator, async sink that awaits a bulk insert)`. Memory stays bounded because each stage pulls only when the next is ready; add an `AbortSignal` and checkpoint the byte offset for resumability.

**Q: How do Node streams relate to `fetch` bodies?**
> `fetch` returns Web `ReadableStream`s. Convert with `Readable.fromWeb` / `Readable.toWeb` (and `Writable.fromWeb`/`toWeb`) to use them in `pipeline` or return them from web-standard handlers.
