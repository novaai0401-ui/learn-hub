---
title: "Stream types, highWaterMark and backpressure"
description: Readable, Writable, Duplex and Transform; flowing vs paused mode; how write() and drain implement backpressure, modelled step by step.
minutes: 16
objectives:
  - Name the four stream types and real examples of each
  - Explain flowing vs paused readable modes and the events involved
  - Trace write() returning false, the 'drain' event and pause/resume through a pipe
  - Explain why ignoring backpressure ends in an OOM kill
---

## Explain it like I'm 10

A stream moves data in small pieces instead of all at once, so you can process a huge file without loading it fully into memory. There are streams you read from, write to, both, and ones that transform data as it passes. Backpressure is how a slow writer tells a fast reader to pause so memory does not overflow.

Think of filling a bathtub from a tap while it drains. When the water reaches a line on the side, you turn the tap off until it has drained, then turn it back on.

Example: copying a 2 GB file. The writable stream asks you to slow down once about 64 KB is waiting (its highWaterMark on Linux and macOS since Node 22; 16 KB on Windows and older Node). When write() returns false, the reader pauses; when "drain" fires, it resumes. Memory stays small the whole time. Ignore false and keep writing, and the waiting data grows until the process runs out of memory.

**Words to know**
- **Readable / Writable / Duplex / Transform**: read from / write to / both / modify as it passes.
- **Chunk**: one piece of streamed data.
- **highWaterMark**: the buffer size where the stream asks you to slow down.
- **Flowing vs paused mode**: data pushed automatically versus pulled on demand.
- **write() returning false**: the signal to stop writing.
- **drain**: the event saying it is safe to write again.

The JavaScript track's [Node event loop lesson](/learn/javascript/07-async/06-node-event-loop-libuv-and-streams) introduced backpressure with a bounded channel. Here is how Node streams actually implement it.

## Four types

| Type | You... | Examples |
|---|---|---|
| `Readable` | read from it | `fs.createReadStream`, `http.IncomingMessage` (req on server, res on client), `process.stdin` |
| `Writable` | write to it | `fs.createWriteStream`, `http.ServerResponse`, `process.stdout` |
| `Duplex` | both, independent sides | `net.Socket`, TLS socket, HTTP/2 stream |
| `Transform` | a Duplex whose output is computed from input | `zlib.createGzip()`, `crypto.createHash` (as a stream), a CSV parser |

All are EventEmitters. Byte streams carry Buffers (or strings with `setEncoding`); **object mode** streams carry any JS value and count `highWaterMark` in objects (default 16).

## Readable modes

* **Paused** (initial): data accumulates in an internal buffer up to `highWaterMark`; you pull with `read()` on `'readable'`.
* **Flowing**: entered by attaching a `'data'` listener, calling `resume()`, or `pipe()`. Data is pushed at you as fast as it arrives. `pause()` goes back.
* The source's `_read(size)` is called to refill; the implementation calls `this.push(chunk)` and stops pushing when `push` returns `false` (its buffer is at `highWaterMark`). `push(null)` signals end: `'end'` fires once the consumer has read everything.

A stream that is never read and never resumed simply stops: the source is paused at its high-water mark. That is backpressure working.

## Writable side

`writable.write(chunk)`:

1. If the stream is busy (a previous `_write` has not called back), the chunk is **buffered**.
2. It returns `buffered bytes < highWaterMark`. **`false` means "stop writing"**, though the chunk *was* accepted.
3. When the buffer fully drains, `'drain'` is emitted.

The defaults: `highWaterMark` is 64 KiB for byte streams since Node 22 on Linux and macOS, but still 16 KiB on Windows (the bump skipped win32) and on Node 21 and earlier; `fs.createReadStream` defaults to 64 KiB chunks. Details in lesson 03 of this module.

```js
// Correct manual producer
async function writeMany(ws, rows) {
  for (const row of rows) {
    if (!ws.write(row)) await once(ws, "drain");   // respect backpressure
  }
  ws.end();
  await finished(ws);
}
```

## A faithful model

The simulation below implements the writable buffer, the `false` return, `'drain'`, and a pipe that pauses the reader on `false` and resumes on `'drain'`. Simplifications: a virtual clock, sizes in abstract units, and `drain` emitted synchronously when the buffer empties (Node emits it from the write callback path, after the current tick).

```js run
function simulatePipe({ chunks, chunkSize, hwm, writeCost, respectBackpressure }) {
  let now = 0, buffered = 0, maxBuffered = 0, busyUntil = 0, needDrain = false, paused = false;
  const queue = [], log = [];
  const write = (size) => {
    queue.push(size); buffered += size; maxBuffered = Math.max(maxBuffered, buffered);
    const ok = buffered < hwm;
    if (!ok) needDrain = true;
    return ok;
  };
  let produced = 0;
  while (produced < chunks || queue.length) {
    // producer side: the readable pushes one chunk per time unit unless paused
    if (produced < chunks && !paused) {
      produced++;
      const ok = write(chunkSize);
      if (!ok && respectBackpressure) { paused = true; log.push(`t=${now} write #${produced} -> false, pause (buffered ${buffered})`); }
    }
    // consumer side: the sink finishes one chunk every writeCost units
    if (queue.length && now >= busyUntil) {
      const size = queue.shift(); buffered -= size; busyUntil = now + writeCost;
      if (buffered === 0 && needDrain) { needDrain = false; if (paused) { paused = false; log.push(`t=${now} drain, resume`); } }
    }
    now++;
  }
  log.push(`done at t=${now}, max buffered ${maxBuffered}`);
  return log.join("\n");
}
console.log("-- with backpressure --");
console.log(simulatePipe({ chunks: 8, chunkSize: 16, hwm: 48, writeCost: 3, respectBackpressure: true }));
console.log("-- ignoring write() result --");
console.log(simulatePipe({ chunks: 8, chunkSize: 16, hwm: 48, writeCost: 3, respectBackpressure: false }));
```

Both finish at the same time: the sink is the bottleneck either way. The only difference is memory. With 8 chunks the gap is small; with a 10 GB file and a slow S3 upload, ignoring backpressure means buffering most of the 10 GB.

```js exercise id=bp-max-buffer
// Using the same simulatePipe, find the max buffered amount for 100 chunks of 16 with
// hwm 64 and writeCost 4, with and without backpressure. Print exactly:
// respect: <n>
// ignore: <n>
function simulatePipe({ chunks, chunkSize, hwm, writeCost, respectBackpressure }) {
  let now = 0, buffered = 0, maxBuffered = 0, busyUntil = 0, needDrain = false, paused = false;
  const queue = [];
  const write = (size) => { queue.push(size); buffered += size; maxBuffered = Math.max(maxBuffered, buffered); const ok = buffered < hwm; if (!ok) needDrain = true; return ok; };
  let produced = 0;
  while (produced < chunks || queue.length) {
    if (produced < chunks && !paused) { produced++; if (!write(chunkSize) && respectBackpressure) paused = true; }
    if (queue.length && now >= busyUntil) {
      const size = queue.shift(); buffered -= size; busyUntil = now + writeCost;
      if (buffered === 0 && needDrain) { needDrain = false; paused = false; }
    }
    now++;
  }
  return maxBuffered;
}
// TODO: print the two lines
```

```text expect id=bp-max-buffer
respect: 64
ignore: 1200
```

```js solution id=bp-max-buffer
function simulatePipe({ chunks, chunkSize, hwm, writeCost, respectBackpressure }) {
  let now = 0, buffered = 0, maxBuffered = 0, busyUntil = 0, needDrain = false, paused = false;
  const queue = [];
  const write = (size) => { queue.push(size); buffered += size; maxBuffered = Math.max(maxBuffered, buffered); const ok = buffered < hwm; if (!ok) needDrain = true; return ok; };
  let produced = 0;
  while (produced < chunks || queue.length) {
    if (produced < chunks && !paused) { produced++; if (!write(chunkSize) && respectBackpressure) paused = true; }
    if (queue.length && now >= busyUntil) {
      const size = queue.shift(); buffered -= size; busyUntil = now + writeCost;
      if (buffered === 0 && needDrain) { needDrain = false; paused = false; }
    }
    now++;
  }
  return maxBuffered;
}
const base = { chunks: 100, chunkSize: 16, hwm: 64, writeCost: 4 };
console.log(`respect: ${simulatePipe({ ...base, respectBackpressure: true })}`);
console.log(`ignore: ${simulatePipe({ ...base, respectBackpressure: false })}`);
```

With backpressure memory is bounded by `highWaterMark` (plus one chunk); without it, memory grows with the size of the input.

## Where backpressure breaks in real apps

* `readable.on("data", chunk => res.write(chunk))`: ignores `write()`'s return. Use `pipeline`.
* Pushing into an array in a `'data'` handler and processing later.
* A Transform that does async work but calls `callback()` immediately (before the work is done): the stream thinks it is free.
* `highWaterMark` set to huge values "for performance".
* WebSocket servers broadcasting to slow clients: check `ws.bufferedAmount` and drop or disconnect.

## Interview check

**Q: What does `write()` returning `false` mean?**
> The writable's internal buffer has reached `highWaterMark`. The chunk was accepted, but the producer should stop writing until `'drain'` fires. Continuing anyway works, but buffers unboundedly in memory.

**Q: How does `pipe` implement backpressure?**
> On `write() === false` it pauses the source readable; on the destination's `'drain'` it resumes it. The readable in turn stops calling `_read` when its own buffer is full, which propagates back to the OS (TCP window, file reads).

**Q: What is `highWaterMark` and its default?**
> The buffer threshold where backpressure kicks in: 64 KiB for byte streams since Node 22 on Linux/macOS (16 KiB on Windows and on older versions), 16 objects in object mode. It is a threshold, not a hard limit.

**Q: Flowing vs paused mode?**
> Paused: you pull with `read()`. Flowing: data is pushed through `'data'` events; entered via a `'data'` listener, `resume()` or `pipe()`. Attaching `'data'` without handling backpressure is the common mistake.

**Q: Why does ignoring backpressure cause OOM kills even though the heap looks fine?**
> Buffers live mostly off the V8 heap (`external`/`arrayBuffers`), so RSS grows past the container limit and the kernel OOM-kills the process before V8's heap limit is reached.
