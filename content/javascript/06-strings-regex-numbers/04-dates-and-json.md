---
title: Dates, time zones and JSON
description: Date pitfalls (months from 0, local vs UTC, parsing), JSON.stringify/parse with replacers, revivers and toJSON.
minutes: 12
objectives:
  - Avoid the classic Date bugs around months, parsing and time zones
  - Serialize and revive non-JSON types with replacer, reviver and toJSON
  - Know what JSON.stringify drops or throws on
---

## Explain it like I'm 10

Dates are tricky because the same moment looks different in different time zones, and JavaScript's Date has some old quirks, like counting months from 0. JSON is the plain-text format used to send data around; it only understands a few simple types, so other things must be converted on the way out and rebuilt on the way in.

Think of mailing a toy castle. JSON is the flat box: you take the castle apart, write instructions, and the other person rebuilds it. Some pieces, like a working clock, do not fit and get left out unless you add special instructions.

Example: new Date(2024, 0, 15) is 15 January, because month 0 is January. Turning a Date into JSON gives a text like "2024-01-15T...", and you need a reviver to turn it back into a Date.

**Words to know**
- **UTC**: the world's reference time, with no time zone offset.
- **Time zone**: a region's local clock offset from UTC.
- **JSON**: a text format for objects, lists, strings, numbers, true/false and null.
- **Replacer**: a function that changes values while turning data into JSON.
- **Reviver**: a function that rebuilds values while reading JSON.
- **toJSON**: a method an object can have to control how it is saved to JSON.

## Date essentials

A `Date` is a single number: milliseconds since 1970-01-01T00:00:00Z. Getters like `getHours()` interpret it in the **local** time zone; `getUTCHours()` in UTC. Months are **0-based**, days of month 1-based.

```js run
const d = new Date(Date.UTC(2024, 0, 31, 12));        // Jan 31 2024 12:00 UTC
console.log(d.toISOString());
const plusMonth = new Date(d);
plusMonth.setUTCMonth(plusMonth.getUTCMonth() + 1);    // Feb 31 -> rolls over to Mar 2
console.log(plusMonth.toISOString().slice(0, 10));
console.log(`${new Date("2024-03-10").toISOString()}`);   // date-only ISO = UTC midnight
console.log(`${Number.isNaN(new Date("31/12/2024").getTime())}`); // non-ISO formats are unreliable
const days = (a, b) => Math.round((b - a) / 86_400_000);
console.log(days(Date.UTC(2024, 1, 1), Date.UTC(2024, 2, 1)));   // 29: leap year
```

> Rules of thumb: store and transmit ISO 8601 UTC strings (or epoch ms), convert to local only for display with `Intl.DateTimeFormat` and an explicit `timeZone`. `"2024-03-10T00:00"` (no `Z`) parses as **local** time, which shifts by zone. `Temporal` (shipping in Firefox 139+ and Chrome 144+, not yet in Node 24, and slated for the 2027 edition of the spec) fixes most of this with immutable, zone-aware types.

## JSON.stringify rules

* Drops object properties whose value is `undefined`, a function or a symbol; in arrays they become `null`.
* `NaN` and `Infinity` become `null`. Dates call their `toJSON` and become ISO strings.
* Throws on BigInt and on circular structures.
* `replacer` (function or key allow-list) and `space` arguments; any object's `toJSON()` is used if present.

```js run
const data = { a: undefined, f() {}, n: NaN, list: [undefined, () => 1], when: new Date(0), id: 10n };
const replacer = (key, value) => (typeof value === "bigint" ? `${value}n` : value);
console.log(JSON.stringify(data, replacer));
console.log(JSON.stringify({ a: 1, b: 2, c: 3 }, ["a", "c"]));
const cyc = {}; cyc.self = cyc;
try { JSON.stringify(cyc); } catch (e) { console.log(e.constructor.name); }
```

## Revivers

`JSON.parse(text, reviver)` calls `reviver(key, value)` bottom-up; return the replacement value (or `undefined` to delete the key).

```js run
const text = '{"name":"ada","born":"1815-12-10T00:00:00.000Z","tags":["x"]}';
const isoDate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const obj = JSON.parse(text, (k, v) => (typeof v === "string" && isoDate.test(v) ? new Date(v) : v));
console.log(`${obj.born instanceof Date} ${obj.born.getUTCFullYear()}`);
```

## Exercise: round-trip Map, Set and Date

Write `serialize(value)` and `deserialize(text)` so that Maps, Sets and Dates survive a JSON round trip. Encode them as `{ "$type": "Map", "value": [...] }` style tags. (Hint: in the replacer, `this[key]` is the raw value, because `Date.prototype.toJSON` has already converted `value` to a string.)

```js exercise id=json-roundtrip
function serialize(value) {
  // TODO
  return JSON.stringify(value);
}
function deserialize(text) {
  // TODO
  return JSON.parse(text);
}
const original = { m: new Map([["a", 1]]), s: new Set([1, 2]), d: new Date(Date.UTC(2020, 5, 1)), n: 5 };
const back = deserialize(serialize(original));
console.log(`${back.m instanceof Map} ${back.m.get("a")} ${back.s instanceof Set} ${back.s.has(2)} ${back.d instanceof Date} ${back.d.toISOString()} ${back.n}`);
```

```text expect id=json-roundtrip
true 1 true true true 2020-06-01T00:00:00.000Z 5
```

```js solution id=json-roundtrip
function serialize(value) {
  return JSON.stringify(value, function (key, v) {
    const raw = this[key];
    if (raw instanceof Map) return { $type: "Map", value: [...raw] };
    if (raw instanceof Set) return { $type: "Set", value: [...raw] };
    if (raw instanceof Date) return { $type: "Date", value: raw.toISOString() };
    return v;
  });
}
function deserialize(text) {
  return JSON.parse(text, (key, v) => {
    if (v && typeof v === "object" && "$type" in v) {
      if (v.$type === "Map") return new Map(v.value);
      if (v.$type === "Set") return new Set(v.value);
      if (v.$type === "Date") return new Date(v.value);
    }
    return v;
  });
}
const original = { m: new Map([["a", 1]]), s: new Set([1, 2]), d: new Date(Date.UTC(2020, 5, 1)), n: 5 };
const back = deserialize(serialize(original));
console.log(`${back.m instanceof Map} ${back.m.get("a")} ${back.s instanceof Set} ${back.s.has(2)} ${back.d instanceof Date} ${back.d.toISOString()} ${back.n}`);
```

## Exercise: add days safely

Write `addDaysUTC(isoDate, n)` taking `"YYYY-MM-DD"` and returning the date `n` days later as `"YYYY-MM-DD"`, independent of the machine's time zone.

```js exercise id=add-days
function addDaysUTC(isoDate, n) {
  // TODO
  return isoDate;
}
console.log(addDaysUTC("2024-02-28", 1));
console.log(addDaysUTC("2024-02-28", 2));
console.log(addDaysUTC("2023-12-31", 1));
console.log(addDaysUTC("2024-03-01", -1));
```

```text expect id=add-days
2024-02-29
2024-03-01
2024-01-01
2024-02-29
```

```js solution id=add-days
function addDaysUTC(isoDate, n) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + n));   // Date.UTC normalizes overflow
  return date.toISOString().slice(0, 10);
}
console.log(addDaysUTC("2024-02-28", 1));
console.log(addDaysUTC("2024-02-28", 2));
console.log(addDaysUTC("2023-12-31", 1));
console.log(addDaysUTC("2024-03-01", -1));
```

## Interview check

**Q: Why does `new Date(2024, 1, 30)` give March 1st?**
> Months are 0-based (1 = February) and out-of-range values overflow into the next unit. February 30 2024 normalizes to March 1.

**Q: Why might a date show as the previous day for some users?**
> A date-only ISO string parses as UTC midnight, then local getters/formatting in a negative-offset zone (Americas) show the previous day. Format with `timeZone: "UTC"` or store date-only values as plain strings.

**Q: What does `JSON.stringify` do with `undefined`, functions and Dates?**
> Omits them as object properties (becomes `null` in arrays); Dates become ISO strings via `toJSON`. BigInt and cycles throw.

**Q: How do you serialize custom classes?**
> Give the class a `toJSON()` method (or use a replacer) that emits a tagged plain object, and a reviver in `JSON.parse` that recognizes the tag and reconstructs the instance.
