---
title: "Lab: bitmaps, HyperLogLog sizing and geo radius search"
description: Practise SETBIT bit addressing, BITCOUNT and BITOP retention, the HyperLogLog memory and error numbers, and what GEOSEARCH BYRADIUS returns, by modelling the server logic in JavaScript.
minutes: 14
objectives:
  - Predict which byte and bit SETBIT touches, and what BITOP replies
  - Compute DAU, retention and "active either day" from per-day bitmaps
  - Derive the 12 KB and 0.81% HyperLogLog numbers instead of memorising them
  - Reproduce a GEOSEARCH BYRADIUS ... ASC WITHDIST result
---

## Explain it like I'm 10

This is a hands-on practice lesson for bitmaps, HyperLogLog and geo search. The browser tool cannot run those commands, so you rebuild their logic in small JavaScript programs to really see how they work.

Think of building a toy model of a clock with cardboard to understand how the real one ticks. You are not using the real clock, but the gears move the same way.

Tiny example: bit 0 in Redis is the leftmost bit of the first byte, so setting bit 0 makes the byte 10000000, which is 128, not 1. A retention check with AND on two days' bitmaps 1101 and 1011 gives 1001, so 2 users came back. A full-size HyperLogLog uses about 12 KB (16,384 tiny counters), with an error near 0.81 percent; small ones start in a smaller "sparse" form.

**Words to know**
- **Lab**: an exercise lesson focused on practice.
- **Most significant bit**: the leftmost, biggest-value bit in a byte.
- **Bit addressing**: working out which byte and which bit an offset refers to.
- **Retention**: users who came back on a later day.
- **Standard error**: the typical size of an estimate's mistake.
- **GEOSEARCH BYRADIUS**: returns places within a distance of a point.
- **Model**: code that copies the rules of a real system.

## Why this lab is in JavaScript

The course emulator does **not** implement `SETBIT`, `BITCOUNT`, `BITOP`, `PFADD`/`PFCOUNT` or the
`GEO*` commands. Real Redis does. Each cell here reproduces the server's arithmetic, and the real
command is shown next to it.

## SETBIT addresses bits from the most significant end

Offset 0 is the **high** bit of byte 0. Offset 7 is the low bit of byte 0, and offset 8 is the high bit of byte 1.
The string grows (zero-filled) to cover the largest offset you set.

```js run
const bm = new Uint8Array(2);
const setbit = (b, off) => { b[off >> 3] |= 0x80 >> (off & 7); };
setbit(bm, 0);
setbit(bm, 7);
setbit(bm, 9);
console.log([...bm].map((x) => x.toString(16).padStart(2, "0")).join(" "));
```

Byte 0 is `0x81` (bits 0 and 7) and byte 1 is `0x40` (bit 9). On a real server, `GET` of that key in
redis-cli prints `"\x81@"`, because `0x40` is the printable character `@`. This byte layout is why
`BITCOUNT key start end` ranges are in **bytes** unless you pass `BIT` (Redis 7).

## Exercise: DAU and retention from bitmaps

User ids active on Monday: 1, 3, 5, 8. On Tuesday: 3, 8, 9. Real commands:

```redis
SETBIT dau:mon 1 1      # ... and 3, 5, 8
SETBIT dau:tue 3 1      # ... and 8, 9
BITCOUNT dau:mon
BITOP AND retained dau:mon dau:tue   # replies with the length in bytes of the result
BITCOUNT retained
BITOP OR either dau:mon dau:tue
```

Implement `setbit`, `bitcount` and `bitop` (AND/OR over byte arrays, with the shorter input
zero-padded, and the reply is the result's length in bytes) and print the five lines.

```js exercise id=dau-bitmap
const keys = new Map();
// TODO: grow the byte array to cover off, set the bit (offset 0 = high bit of byte 0)
function setbit(key, off) {}
// TODO: count set bits (0 for a missing key)
function bitcount(key) { return 0; }
// TODO: AND / OR byte by byte, store in dest, return the length in bytes
function bitop(op, dest, a, b) { return 0; }

for (const id of [1, 3, 5, 8]) setbit("dau:mon", id);
for (const id of [3, 8, 9]) setbit("dau:tue", id);
console.log(`dau mon: ${bitcount("dau:mon")}`);
console.log(`dau tue: ${bitcount("dau:tue")}`);
console.log(`BITOP AND reply: ${bitop("AND", "retained", "dau:mon", "dau:tue")}`);
console.log(`retained: ${bitcount("retained")}`);
bitop("OR", "either", "dau:mon", "dau:tue");
console.log(`active either day: ${bitcount("either")}`);
```

```text expect id=dau-bitmap
dau mon: 4
dau tue: 3
BITOP AND reply: 2
retained: 2
active either day: 5
```

```js solution id=dau-bitmap
const keys = new Map();
function setbit(key, off) {
  let b = keys.get(key) ?? new Uint8Array(0);
  const need = (off >> 3) + 1;
  if (b.length < need) {
    const g = new Uint8Array(need);
    g.set(b);
    b = g;
  }
  b[off >> 3] |= 0x80 >> (off & 7);
  keys.set(key, b);
}
function bitcount(key) {
  let n = 0;
  for (const byte of keys.get(key) ?? []) for (let i = 0; i < 8; i++) n += (byte >> i) & 1;
  return n;
}
function bitop(op, dest, a, b) {
  const x = keys.get(a) ?? new Uint8Array(0);
  const y = keys.get(b) ?? new Uint8Array(0);
  const len = Math.max(x.length, y.length);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    const p = x[i] ?? 0, q = y[i] ?? 0;
    out[i] = op === "AND" ? p & q : p | q;
  }
  keys.set(dest, out);
  return len;
}

for (const id of [1, 3, 5, 8]) setbit("dau:mon", id);
for (const id of [3, 8, 9]) setbit("dau:tue", id);
console.log(`dau mon: ${bitcount("dau:mon")}`);
console.log(`dau tue: ${bitcount("dau:tue")}`);
console.log(`BITOP AND reply: ${bitop("AND", "retained", "dau:mon", "dau:tue")}`);
console.log(`retained: ${bitcount("retained")}`);
bitop("OR", "either", "dau:mon", "dau:tue");
console.log(`active either day: ${bitcount("either")}`);
```

Retained users are 3 and 8. The reply of `BITOP` is 2 because both inputs are 2 bytes long (offsets 8
and 9 live in byte 1). One warning: a single `SETBIT dau 100000000 1` allocates about 12.5 MB
at once, so bitmaps need dense integer ids.

## Exercise: where 12 KB and 0.81% come from

A Redis HyperLogLog uses 2^14 registers of 6 bits each in its dense form, plus a 16-byte header. The
standard error is `1.04 / sqrt(m)`. Small sets start in a **sparse** encoding that is much
smaller and switch to dense past `hll-sparse-max-bytes` (default 3000). Print the register count,
the dense size in bytes, the standard error as a percentage with 2 decimals, and the one-sigma error
band at 100 million uniques (rounded to an integer).

```js exercise id=hll-sizing
const p = 14;
// TODO: compute m, dense bytes, error %, and the band at 100M
console.log(`registers: ?`);
```

```text expect id=hll-sizing
registers: 16384
dense bytes: 12304
standard error: 0.81%
1-sigma band at 100M: ±812500
```

```js solution id=hll-sizing
const p = 14;
const m = 2 ** p;
const dense = (m * 6) / 8 + 16;
const err = 1.04 / Math.sqrt(m);
console.log(`registers: ${m}`);
console.log(`dense bytes: ${dense}`);
console.log(`standard error: ${(err * 100).toFixed(2)}%`);
console.log(`1-sigma band at 100M: ±${Math.round(100e6 * err)}`);
```

So `PFCOUNT` on 100 M real uniques usually lands within about 0.8 M of the truth. That is fine for a
dashboard and wrong for billing. `MEMORY USAGE` of a dense HLL key reports a little more than 12304
because of the key and object overhead.

## Exercise: GEOSEARCH by radius

Geo commands store each point in a sorted set whose score is a 52-bit geohash. Distances use the
haversine formula with Redis's Earth radius, 6372797.560856 m. Real commands:

```redis
GEOADD shops 77.6408 12.9784 indiranagar 77.6245 12.9352 koramangala 77.6070 12.9756 mg-road 77.7500 12.9698 whitefield
GEOSEARCH shops FROMLONLAT 77.60 12.97 BYRADIUS 5 km ASC WITHDIST
```

Note the argument order: **longitude first**. Implement `dist` and print the shops within 5 km of
(77.60, 12.97), nearest first, with the distance in km to 4 decimals (the `WITHDIST` format).

```js exercise id=geo-radius
const R = 6372797.560856;
const shops = [
  ["indiranagar", 77.6408, 12.9784],
  ["koramangala", 77.6245, 12.9352],
  ["mg-road", 77.607, 12.9756],
  ["whitefield", 77.75, 12.9698],
];
// TODO: haversine distance in metres
function dist(lon1, lat1, lon2, lat2) { return 0; }
// TODO: filter <= 5 km, sort ascending, print "name km"
```

```text expect id=geo-radius
mg-road 0.9816
indiranagar 4.5198
koramangala 4.6941
```

```js solution id=geo-radius
const R = 6372797.560856;
const shops = [
  ["indiranagar", 77.6408, 12.9784],
  ["koramangala", 77.6245, 12.9352],
  ["mg-road", 77.607, 12.9756],
  ["whitefield", 77.75, 12.9698],
];
const rad = (d) => (d * Math.PI) / 180;
function dist(lon1, lat1, lon2, lat2) {
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
shops
  .map(([n, lo, la]) => [n, dist(77.6, 12.97, lo, la) / 1000])
  .filter(([, km]) => km <= 5)
  .sort((x, y) => x[1] - y[1])
  .forEach(([n, km]) => console.log(`${n} ${km.toFixed(4)}`));
```

Whitefield (about 16.26 km away) is filtered out. A real server stores each coordinate as a 52-bit geohash,
so a point read back with `GEOPOS` is off by up to roughly a metre, and the last digit of `WITHDIST` can
differ from this exact calculation.

## Interview check

- **Which bit does `SETBIT k 0 1` set?**
  > The most significant bit of the first byte. Offsets count from the high bit, 8 per byte, and the string grows zero-filled up to the highest offset.
- **Why is a HyperLogLog 12 KB, and what is its error?**
  > 16384 six-bit registers is 12288 bytes, plus a 16-byte header. The standard error is 1.04/sqrt(16384), about 0.81%. Small HLLs use a sparse encoding until they pass about 3000 bytes.
- **Why can't a bitmap DAU use UUIDs directly?**
  > The bit offset is the id, so ids must be dense integers. Map UUIDs to a sequence first, or use a HyperLogLog if you only need the count.
- **How does GEOSEARCH work underneath?**
  > The points are a sorted set scored by geohash. The server scans the geohash boxes that cover the radius, then filters by exact haversine distance. Cost grows with the number of points in the searched area.
