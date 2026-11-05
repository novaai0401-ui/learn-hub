---
title: Immutability and structural sharing
description: const vs frozen, shallow vs deep freeze, immutable updates of nested state, structuredClone and why React and Redux care.
minutes: 12
objectives:
  - Distinguish binding immutability (const) from value immutability (freeze)
  - Write immutable nested updates with spread and structural sharing
  - Know shallow vs deep copy tools and their limits
---

## Explain it like I'm 10

Immutability means not changing data in place. Instead, when something changes, you make a new version and leave the old one as it was. This makes it easy to spot changes (just check if it is a new object) and avoids surprises when two parts of the program share data.

Think of a drawing on paper. Instead of rubbing out and redrawing, you trace a fresh copy with the change. And instead of retracing every part, you reuse the untouched parts as they are, like reusing stickers.

Example: state holds user Ada, whose prefs say theme "light", plus two todos. To switch to "dark" and tick todo 2, you make a new state, a new user, new prefs and a new todo 2, but todo 1 is the very same object as before. Comparing old and new with === shows exactly which parts changed.

**Words to know**
- **Immutable**: cannot be changed after creation.
- **const**: stops a variable from being reassigned; it does not freeze the object.
- **Object.freeze**: makes an object's own properties unchangeable (shallowly).
- **Structural sharing**: new versions reusing unchanged parts of the old version.
- **Shallow vs deep copy**: copying only the top level versus copying everything nested.
- **structuredClone**: a built-in deep copy for most data types.

## const is not immutability

`const` prevents **reassigning the binding**; the object it points to can still change. `Object.freeze` makes an object's own properties non-writable and non-configurable, but only one level deep.

```js run
"use strict";
const cfg = Object.freeze({ api: "/v1", flags: { beta: false } });
try { cfg.api = "/v2"; } catch (e) { console.log(e.constructor.name); }   // strict mode throws
cfg.flags.beta = true;                                                    // nested is still mutable
console.log(`${cfg.api} ${cfg.flags.beta} ${Object.isFrozen(cfg)} ${Object.isFrozen(cfg.flags)}`);
```

| API | Add | Delete | Change |
|---|---|---|---|
| `Object.preventExtensions` | no | yes | yes |
| `Object.seal` | no | no | yes |
| `Object.freeze` | no | no | no |

## Immutable updates and structural sharing

Instead of mutating, build a new object that **reuses** unchanged branches. Cheap (only the path to the change is copied), and it makes change detection a reference comparison (`prev !== next`), which is what `React.memo`, `useMemo` deps and Redux `useSelector` rely on.

```js run
const state = {
  user: { name: "Ada", prefs: { theme: "light" } },
  todos: [{ id: 1, done: false }, { id: 2, done: false }],
};
const next = {
  ...state,
  user: { ...state.user, prefs: { ...state.user.prefs, theme: "dark" } },
  todos: state.todos.map(t => (t.id === 2 ? { ...t, done: true } : t)),
};
console.log(`${state.user.prefs.theme} ${next.user.prefs.theme}`);
console.log(`${next.todos[0] === state.todos[0]} ${next.todos[1] === state.todos[1]}`);   // shared vs copied
```

Immer lets you write `draft.user.prefs.theme = "dark"` against a Proxy and produces the same structurally shared result (Redux Toolkit uses it).

## Copying

* Shallow: `{...obj}`, `Object.assign({}, obj)`, `[...arr]`, `arr.slice()`.
* Deep: `structuredClone(obj)` handles Dates, Maps, Sets, typed arrays and cycles; it throws on functions, DOM nodes and class prototypes are lost.
* `JSON.parse(JSON.stringify(x))` drops `undefined`/functions/symbols, turns Dates into strings, and throws on cycles and BigInt.

```js run
const orig = { when: new Date(0), tags: new Set(["a"]), n: undefined };
orig.self = orig;
const c = structuredClone(orig);
console.log(`${c.when instanceof Date} ${c.tags.has("a")} ${c.self === c} ${"n" in c}`);
console.log(JSON.stringify(JSON.parse(JSON.stringify({ when: new Date(0), n: undefined }))));
```

## Exercise: deep freeze

Write `deepFreeze(obj)` that freezes an object and all nested objects/arrays (guard against cycles) and returns it.

```js exercise id=deep-freeze
function deepFreeze(obj) {
  // TODO
  return obj;
}
const s = { a: { b: { c: 1 } }, list: [{ x: 1 }] };
s.a.self = s;
deepFreeze(s);
console.log(`${Object.isFrozen(s)} ${Object.isFrozen(s.a.b)} ${Object.isFrozen(s.list)} ${Object.isFrozen(s.list[0])}`);
```

```text expect id=deep-freeze
true true true true
```

```js solution id=deep-freeze
function deepFreeze(obj, seen = new WeakSet()) {
  if (obj === null || typeof obj !== "object" || seen.has(obj)) return obj;
  seen.add(obj);
  for (const key of Reflect.ownKeys(obj)) deepFreeze(obj[key], seen);
  return Object.freeze(obj);
}
const s = { a: { b: { c: 1 } }, list: [{ x: 1 }] };
s.a.self = s;
deepFreeze(s);
console.log(`${Object.isFrozen(s)} ${Object.isFrozen(s.a.b)} ${Object.isFrozen(s.list)} ${Object.isFrozen(s.list[0])}`);
```

## Exercise: setIn

Write `setIn(obj, path, value)` returning a new object with `value` at `path` (array of keys; numeric keys index arrays), sharing all untouched branches.

```js exercise id=set-in
function setIn(obj, path, value) {
  // TODO
  return obj;
}
const s = { a: { b: 1, c: { d: 2 } }, e: [10, 20], f: { g: 3 } };
const t = setIn(s, ["a", "c", "d"], 99);
const u = setIn(s, ["e", 1], 21);
console.log(`${t.a.c.d} ${s.a.c.d} ${t.f === s.f} ${t.a !== s.a}`);
console.log(`${JSON.stringify(u.e)} ${Array.isArray(u.e)} ${u.a === s.a}`);
```

```text expect id=set-in
99 2 true true
[10,21] true true
```

```js solution id=set-in
function setIn(obj, path, value) {
  if (path.length === 0) return value;
  const [key, ...rest] = path;
  const child = setIn(obj?.[key], rest, value);
  if (Array.isArray(obj)) return obj.with(key, child);
  return { ...obj, [key]: child };
}
const s = { a: { b: 1, c: { d: 2 } }, e: [10, 20], f: { g: 3 } };
const t = setIn(s, ["a", "c", "d"], 99);
const u = setIn(s, ["e", 1], 21);
console.log(`${t.a.c.d} ${s.a.c.d} ${t.f === s.f} ${t.a !== s.a}`);
console.log(`${JSON.stringify(u.e)} ${Array.isArray(u.e)} ${u.a === s.a}`);
```

## Interview check

**Q: Does `const` make an object immutable?**
> No. It only prevents rebinding the variable. Use `Object.freeze` (shallow) or a deep freeze / immutable data structures for value immutability.

**Q: Why does React want immutable state updates?**
> React decides whether to re-render (and `memo`/`useMemo`/`useEffect` decide whether deps changed) by reference equality. Mutating in place keeps the same reference, so updates are missed or effects misfire.

**Q: What is structural sharing?**
> A new version of a data structure reuses unchanged subtrees from the old version, copying only the path to the change. Updates are O(depth) and unchanged parts remain `===`.

**Q: `structuredClone` vs JSON round trip?**
> `structuredClone` preserves Dates, Maps, Sets, RegExps, typed arrays and cycles; JSON loses types and throws on cycles. Neither clones functions or preserves class prototypes.
