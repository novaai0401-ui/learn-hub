---
title: "Buffers and encodings"
description: What a Buffer is, UTF-8 byte lengths, splitting multi-byte characters across chunks, base64 vs base64url, and Buffer safety.
minutes: 13
objectives:
  - Explain Buffer as a Uint8Array subclass with off-heap pooled memory
  - Compute UTF-8 byte lengths and avoid corrupting characters split across chunks
  - Choose encodings (utf8, base64, base64url, hex, latin1) correctly
  - Avoid Buffer.allocUnsafe leaks and timing-unsafe comparisons
---

## Explain it like I'm 10

A Buffer is a container of raw bytes, the small numbers computers store data as. Text has to be encoded into bytes and decoded back, and different encodings do it differently. In UTF-8 some characters take more than one byte, so if data arrives in chunks, a character can be split between two chunks and print as garbage unless handled carefully.

Think of sending a long word through a letterbox one letter tile at a time. Some letters are on two tiles. If you read each batch separately, you might see half a letter.

Example: "é" is 2 bytes in UTF-8. If chunk 1 ends with the first byte and chunk 2 starts with the second, decoding each chunk alone shows a broken character. A StringDecoder keeps the half until the rest arrives.

**Words to know**
- **Byte**: a number from 0 to 255; the basic unit of data.
- **Buffer**: Node's fixed-length byte container.
- **Encoding**: the rule mapping text to bytes, like UTF-8.
- **Multi-byte character**: a character that needs several bytes.
- **base64 / base64url**: encodings of bytes as text; the url version is safe in URLs.
- **Buffer.alloc vs allocUnsafe**: zero-filled memory versus possibly old memory.

## What a Buffer is

`Buffer` is a subclass of `Uint8Array` with Node-specific helpers (`toString(encoding)`, `readUInt32BE`, `equals`, `indexOf`). Bytes, not characters. Large buffers live outside the V8 heap (counted in `process.memoryUsage().arrayBuffers` / `external`), which is why a process can be OOM-killed while the JS heap looks small.

```js
Buffer.from("héllo", "utf8");     // <Buffer 68 c3 a9 6c 6c 6f>  6 bytes for 5 characters
Buffer.alloc(16);                 // zero-filled
Buffer.allocUnsafe(16);           // NOT zeroed: may contain old memory (passwords, tokens)
Buffer.byteLength("€");           // 3
buf.subarray(0, 4);               // a VIEW sharing memory, not a copy (buf.slice is deprecated alias)
```

Small `allocUnsafe` and `Buffer.from` allocations (< 4 KiB) are carved out of a shared 8 KiB pool, so `buf.buffer` may be much larger than `buf` and contain other data: always use `buf.byteOffset` and `buf.length` when touching the underlying `ArrayBuffer`.

## UTF-8 in one table

| Code points | Bytes | Example |
|---|---|---|
| U+0000 to U+007F | 1 | `a` |
| U+0080 to U+07FF | 2 | `é` |
| U+0800 to U+FFFF | 3 | `€`, most CJK |
| U+10000 and up | 4 | emoji `😀` (2 UTF-16 code units, so `"😀".length === 2`) |

Three different "lengths" of the same string: `str.length` (UTF-16 code units), `[...str].length` (code points), `Buffer.byteLength(str)` (UTF-8 bytes). `Content-Length` must be the byte length.

```js run
const enc = new TextEncoder();             // Node and browsers: UTF-8 only
for (const s of ["a", "é", "€", "😀", "héllo"]) {
  const bytes = enc.encode(s);
  console.log(`${s}  .length=${s.length}  codepoints=${[...s].length}  utf8 bytes=${bytes.length}  hex=${[...bytes].map(b => b.toString(16).padStart(2, "0")).join(" ")}`);
}
```

## Chunk boundaries split characters

Network and file chunks are arbitrary byte ranges. Decoding each chunk separately corrupts any character that straddles a boundary into U+FFFD replacement characters. Fix: `readable.setEncoding("utf8")`, `string_decoder.StringDecoder`, or `TextDecoder` with `{ stream: true }`, all of which hold back incomplete trailing bytes.

```js exercise id=utf8-chunks
// The bytes of "€uro" arrive in two chunks that split the euro sign.
// Print whether naive per-chunk decoding round-trips, then do it correctly with a streaming decoder.
const bytes = new TextEncoder().encode("€uro");      // e2 82 ac 75 72 6f
const chunks = [bytes.subarray(0, 2), bytes.subarray(2)];
const naive = chunks.map(c => new TextDecoder().decode(c)).join("");
console.log(`naive length ${naive.length}, ok=${naive === "€uro"}`);
// TODO: decode with ONE TextDecoder using { stream: true } for each chunk, then a final decode()
const streamed = "";
console.log(`streamed length ${streamed.length}, ok=${streamed === "€uro"}`);
```

```text expect id=utf8-chunks
naive length 5, ok=false
streamed length 4, ok=true
```

```js solution id=utf8-chunks
const bytes = new TextEncoder().encode("€uro");
const chunks = [bytes.subarray(0, 2), bytes.subarray(2)];
const naive = chunks.map(c => new TextDecoder().decode(c)).join("");
console.log(`naive length ${naive.length}, ok=${naive === "€uro"}`);
const dec = new TextDecoder();
let streamed = "";
for (const c of chunks) streamed += dec.decode(c, { stream: true });
streamed += dec.decode();
console.log(`streamed length ${streamed.length}, ok=${streamed === "€uro"}`);
```

(Naive: the 2-byte prefix becomes one U+FFFD, the orphaned `ac` another, giving 2 + "uro".)

## Encodings

| Encoding | Use |
|---|---|
| `utf8` | text (default) |
| `base64` | binary in JSON/email/data URLs; `+` `/` and `=` padding |
| `base64url` | JWTs, URL params: `-` `_`, no padding (Node 15.7+) |
| `hex` | hashes, debugging |
| `latin1` / `binary` | one byte per char, legacy protocols |
| `utf16le` | Windows APIs |
| `ascii` | strips the high bit; rarely what you want |

```js
Buffer.from("hi?>").toString("base64");     // 'aGk/Pg=='
Buffer.from("hi?>").toString("base64url");  // 'aGk_Pg'
crypto.createHash("sha256").update(body).digest("hex");
```

## Security notes

* Never `Buffer.allocUnsafe(n)` and send it without overwriting every byte: old heap data leaks (this is how the 2016 `ws` and `request` advisories happened with the deprecated `new Buffer(number)`).
* Compare secrets (HMAC signatures, API keys) with `crypto.timingSafeEqual(a, b)` on equal-length buffers, not `===`, which returns early at the first differing byte.
* Cap body sizes before buffering (`express.json({ limit: "100kb" })`): `Buffer.concat` of an attacker-controlled stream is a memory DoS.

## Interview check

**Q: What is a Buffer and how does it relate to Uint8Array?**
> A `Uint8Array` subclass for raw bytes with Node helpers for encodings and binary reads. Large buffers are allocated outside the V8 heap; small ones come from a shared pre-allocated pool.

**Q: Why can `str.length` not be used for `Content-Length`?**
> It counts UTF-16 code units, not bytes. "é" is 1 unit but 2 UTF-8 bytes; emoji are 2 units and 4 bytes. Use `Buffer.byteLength(str)`.

**Q: How do you avoid garbled characters when concatenating chunks?**
> Concatenate bytes and decode once, or use a streaming decoder (`setEncoding('utf8')`, `StringDecoder`, `TextDecoder({stream:true})`) that buffers an incomplete trailing multi-byte sequence.

**Q: `Buffer.alloc` vs `Buffer.allocUnsafe`?**
> `alloc` zero-fills; `allocUnsafe` returns uninitialised (possibly pooled) memory, faster but it may contain previous data. Only use it when you immediately overwrite every byte.

**Q: base64 vs base64url?**
> Same bits; base64url replaces `+`/`/` with `-`/`_` and omits `=` padding so it is safe in URLs and JWT segments.
