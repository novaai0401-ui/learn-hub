---
title: ES2020+ features
description: Optional chaining, nullish coalescing and logical assignment, at/hasOwn/groupBy, top-level await, and other modern additions worth knowing.
minutes: 12
objectives:
  - Use ?. ?? ||= &&= ??= correctly and know how they differ from ||
  - Recognize ES2020 to ES2026 additions and what they replace
  - Spot the precedence and short-circuit gotchas
---

## Explain it like I'm 10

JavaScript gets new features every year. This lesson collects the most useful recent ones: safely reading deep properties that might not exist, choosing defaults only when a value is truly missing, short ways to assign conditionally, and handy methods for reading lists and grouping items.

Think of opening nested boxes to find a toy. Optional chaining is peeking carefully: if any box is missing, you just say "nothing here" instead of tripping over.

Example: user?.address?.city gives undefined instead of crashing when address is missing. count ?? 10 keeps a count of 0 but replaces a missing one with 10. list.at(-1) gets the last item.

**Words to know**
- **Optional chaining (?.)**: stop and return undefined if the left side is null or undefined.
- **Nullish coalescing (??)**: use the right side only if the left is null or undefined.
- **Logical assignment (||=, &&=, ??=)**: assign only when the matching condition holds.
- **Object.hasOwn**: a safe check that an object has its own property.
- **groupBy**: split a list into groups by a key.
- **Top-level await**: using await directly at the top of a module.

## At a glance

| Year | Feature | Replaces |
|---|---|---|
| 2020 | `?.`, `??`, `BigInt`, `Promise.allSettled`, `globalThis`, `import()`, `matchAll` | `a && a.b`, `x \|\| def` |
| 2021 | `\|\|=`, `&&=`, `??=`, `replaceAll`, `Promise.any`, numeric separators `1_000`, `WeakRef` | `x = x \|\| y` |
| 2022 | `#private`, static blocks, `at()`, `Object.hasOwn`, `Error` `cause`, top-level await | `arr[arr.length-1]`, `hasOwnProperty.call` |
| 2023 | `findLast`, `toSorted`/`toReversed`/`toSpliced`/`with`, hashbang | copy-then-mutate |
| 2024 | `Object.groupBy`, `Map.groupBy`, `Promise.withResolvers`, `/v` flag, `Atomics.waitAsync`, resizable `ArrayBuffer` | reduce-based grouping |
| 2025 | Iterator helpers (`.map/.filter/.take` on iterators), new `Set` methods (`union`, `intersection`...), `Promise.try` | generator helpers |
| 2026 | `Array.fromAsync` (already shipping in engines since 2024) | `for await` collect loops |

## ?. and ??

`?.` short-circuits the **whole chain** to `undefined` if the left side is `null`/`undefined`. `??` falls back only on `null`/`undefined`, unlike `||` which also replaces `0`, `""`, `false` and `NaN`.

```js run
const res = { data: { items: [], count: 0, title: "" }, fn: null };
console.log(`${res.data?.items?.[0]?.name} ${res.missing?.deep.deeper} ${res.fn?.()}`);
console.log(`${res.data.count || 10} ${res.data.count ?? 10}`);
console.log(`[${res.data.title || "Untitled"}] [${res.data.title ?? "Untitled"}]`);
// Mixing ?? with || or && without parentheses is a SyntaxError:
// const bad = a || b ?? c;
```

## Logical assignment

`a ||= b` assigns only if `a` is falsy; `a &&= b` only if truthy; `a ??= b` only if nullish. They short-circuit: no assignment (and no setter call) when not needed.

```js run
const opts = { retries: 0, name: "", cache: null };
opts.retries ||= 3;    // 0 is falsy -> 3 (often a bug)
opts.name ??= "anon";  // "" is not nullish -> stays ""
opts.cache ??= new Map();
const counts = {};
for (const w of ["a", "b", "a"]) counts[w] = (counts[w] ?? 0) + 1;
console.log(JSON.stringify({ retries: opts.retries, name: opts.name, hasCache: opts.cache instanceof Map, counts }));
```

## Other everyday additions

```js run
const items = [{ t: "fruit", n: "apple" }, { t: "veg", n: "kale" }, { t: "fruit", n: "fig" }];
const grouped = Object.groupBy(items, i => i.t);
console.log(JSON.stringify(Object.fromEntries(Object.entries(grouped).map(([k, v]) => [k, v.map(i => i.n)]))));
console.log(`${[1, 2, 3].at(-1)} ${Object.hasOwn({ a: 1 }, "a")} ${1_000_000 + 1}`);
const { promise, resolve } = Promise.withResolvers();
setTimeout(resolve, 0, "resolved externally");
console.log(await promise);
```

## Exercise: safe config reader

Rewrite `getPort` and `getRetries` with `?.` and `??` so that `0` and empty strings from config are respected and missing branches do not throw. Defaults: port 8080, retries 3, host `"localhost"`.

```js exercise id=nullish-config
function read(cfg) {
  const port = cfg.server.port || 8080;      // TODO
  const retries = cfg.http.retries || 3;     // TODO
  const host = cfg.server.host || "localhost"; // TODO
  return `${host}:${port} retries=${retries}`;
}
console.log(read({ server: { port: 0, host: "" }, http: { retries: 0 } }));
console.log(read({}));
console.log(read({ server: { port: 3000 } }));
```

```text expect id=nullish-config
:0 retries=0
localhost:8080 retries=3
localhost:3000 retries=3
```

```js solution id=nullish-config
function read(cfg) {
  const port = cfg?.server?.port ?? 8080;
  const retries = cfg?.http?.retries ?? 3;
  const host = cfg?.server?.host ?? "localhost";
  return `${host}:${port} retries=${retries}`;
}
console.log(read({ server: { port: 0, host: "" }, http: { retries: 0 } }));
console.log(read({}));
console.log(read({ server: { port: 3000 } }));
```

## Exercise: implement groupBy

Write `groupBy(items, keyFn)` returning a plain object (like `Object.groupBy`), preserving item order within groups, using `??=`.

```js exercise id=impl-groupby
function groupBy(items, keyFn) {
  // TODO
  return {};
}
const people = [{ n: "ada", age: 36 }, { n: "bo", age: 17 }, { n: "cy", age: 52 }, { n: "di", age: 12 }];
const g = groupBy(people, p => (p.age >= 18 ? "adult" : "minor"));
console.log(JSON.stringify({ adult: g.adult.map(p => p.n), minor: g.minor.map(p => p.n) }));
```

```text expect id=impl-groupby
{"adult":["ada","cy"],"minor":["bo","di"]}
```

```js solution id=impl-groupby
function groupBy(items, keyFn) {
  const out = {};
  items.forEach((item, i) => { (out[keyFn(item, i)] ??= []).push(item); });
  return out;
}
const people = [{ n: "ada", age: 36 }, { n: "bo", age: 17 }, { n: "cy", age: 52 }, { n: "di", age: 12 }];
const g = groupBy(people, p => (p.age >= 18 ? "adult" : "minor"));
console.log(JSON.stringify({ adult: g.adult.map(p => p.n), minor: g.minor.map(p => p.n) }));
```

## Exercise: lodash-style get

`?.` needs the path at write time. When the path arrives as data (a form schema, a column config), interviewers ask for `get(obj, path, defaultValue)`. Accept a string path with dots and bracket indexes (`"a.b[0].c"`) or an array of keys. Return `defaultValue` only when the result is `undefined`, so stored `null`, `0` and `""` come back as they are.

```js exercise id=get-path
function get(obj, path, defaultValue) {
  // TODO
  return defaultValue;
}
const data = { user: { tags: ["x", { name: "deep" }], zero: 0, nil: null }, "a.b": "literal" };
console.log(get(data, "user.tags[1].name"));
console.log(get(data, ["user", "tags", "0"]));
console.log(`${get(data, "user.zero", 5)} ${get(data, "user.nil", "dflt")}`);
console.log(get(data, "user.missing.deeper", "fallback"));
console.log(get(data, ["a.b"]));
console.log(`${get(null, "x", "null root")}`);
```

```text expect id=get-path
deep
x
0 null
fallback
literal
null root
```

```js solution id=get-path
function get(obj, path, defaultValue) {
  const keys = Array.isArray(path) ? path : path.replace(/\[(\w+)\]/g, ".$1").split(".").filter(Boolean);
  let cur = obj;
  for (const key of keys) {
    if (cur == null) return defaultValue;
    cur = cur[key];
  }
  return cur === undefined ? defaultValue : cur;
}
const data = { user: { tags: ["x", { name: "deep" }], zero: 0, nil: null }, "a.b": "literal" };
console.log(get(data, "user.tags[1].name"));
console.log(get(data, ["user", "tags", "0"]));
console.log(`${get(data, "user.zero", 5)} ${get(data, "user.nil", "dflt")}`);
console.log(get(data, "user.missing.deeper", "fallback"));
console.log(get(data, ["a.b"]));
console.log(`${get(null, "x", "null root")}`);
```

The array form exists for keys that contain dots. That is why lodash accepts both.

## Interview check

**Q: `??` vs `||`?**
> `||` falls back on any falsy value (`0`, `""`, `false`, `NaN`, null, undefined); `??` only on `null`/`undefined`. Use `??` for defaults where `0` or `""` are valid.

**Q: Does `a?.b.c` throw if `a` is null?**
> No: optional chaining short-circuits the entire rest of the chain. It throws only if `a` exists and `a.b` is nullish, because `.c` is not optional.

**Q: What does `x ??= y` do differently from `x = x ?? y`?**
> It only assigns when `x` is nullish; otherwise there is no write at all, so setters and Proxy `set` traps are not triggered and frozen objects do not throw.

**Q: What does top-level await change?**
> ES modules can `await` at the top level; importing modules wait for it to settle. Useful for config/WASM loading, but it blocks dependents, so avoid slow awaits in shared modules.
