---
title: Objects and property descriptors
description: Keys, property order, Object.defineProperty, writable/enumerable/configurable, freeze vs seal vs preventExtensions.
minutes: 12
objectives:
  - Explain property key coercion and enumeration order
  - Read and set property descriptors
  - Compare freeze, seal and preventExtensions
---

## Explain it like I'm 10

An object is a collection of named slots, each holding a value. Each slot also has hidden settings: can it be changed, does it show up when you list the slots, and can it be deleted or reconfigured. You can also lock a whole object at different strengths.

Think of a set of labelled drawers. Each drawer has small switches on the back: "can be refilled", "shows in the inventory list", "can be removed". Locking the whole cabinet can mean no new drawers, no removing drawers, or nothing changes at all.

Example: a user object has name "Zoe". Set the name slot to not writable and trying to change it to "Max" does nothing (or errors in strict mode). Freeze the object and nothing in it can change.

**Words to know**
- **Property**: one named slot on an object.
- **Property descriptor**: the hidden settings of a slot: value, writable, enumerable, configurable.
- **Enumerable**: whether the slot appears when you list or loop over keys.
- **Object.defineProperty**: the tool to create or change a slot with exact settings.
- **freeze / seal / preventExtensions**: three lock levels, from "no changes at all" down to "no new slots".

## Keys are strings or symbols

Any other key is converted with `ToString`: `obj[1]` and `obj["1"]` are the same property; `obj[{}]` is `obj["[object Object]"]`. Use `Map` when keys must be arbitrary values.

Enumeration order (`Object.keys`, `for…in`, `JSON.stringify`) is defined since ES2015: **integer-like keys ascending first**, then string keys in insertion order, then symbols (which `Object.keys` skips).

```js run
const o = { b: 1, 2: "two", a: 2, 1: "one", [Symbol("s")]: 3 };
console.log(Object.keys(o));                     // ["1","2","b","a"]
console.log(`${Object.getOwnPropertySymbols(o).length} symbol key(s)`);
const k = {};
k[{}] = "x";
console.log(Object.keys(k));                     // ["[object Object]"]
```

## Descriptors

Every property has either a **data descriptor** `{ value, writable, enumerable, configurable }` or an **accessor descriptor** `{ get, set, enumerable, configurable }`. Literals create `true/true/true`; `defineProperty` defaults everything to `false`.

```js run
const user = { name: "ann" };
Object.defineProperty(user, "id", { value: 7 });            // non-writable, non-enumerable, non-configurable
console.log(Object.getOwnPropertyDescriptor(user, "name"));
console.log(Object.getOwnPropertyDescriptor(user, "id"));
console.log(Object.keys(user));                              // ["name"] — id hidden from enumeration
user.id = 99;                                                // silently ignored (TypeError in strict mode)
console.log(`${user.id} ${JSON.stringify(user)}`);           // 7 {"name":"ann"}
console.log(`${delete user.id}`);                            // false — non-configurable
```

| Flag | false means |
|---|---|
| `writable` | assignment is ignored / throws in strict mode |
| `enumerable` | hidden from `for…in`, `Object.keys`, spread, `JSON.stringify` |
| `configurable` | cannot delete, cannot change flags (except writable → false), cannot switch data ↔ accessor |

Class methods are non-enumerable by default — that is why spreading a class instance copies only its fields.

## Freeze, seal, preventExtensions

```js run
const a = Object.preventExtensions({ x: 1 });   // no new props; existing still writable/deletable
const b = Object.seal({ x: 1 });                // + non-configurable: no delete, no flag changes
const c = Object.freeze({ x: 1 });              // + non-writable: fully immutable (shallow)
a.y = 1; b.y = 1; c.y = 1;
a.x = 2; b.x = 2; c.x = 2;
delete a.x; delete b.x; delete c.x;
console.log(`${JSON.stringify(a)} ${JSON.stringify(b)} ${JSON.stringify(c)}`);
console.log(`${Object.isExtensible(a)} ${Object.isSealed(b)} ${Object.isFrozen(c)}`);
```

## Copying objects

`{...obj}` and `Object.assign` copy **own enumerable** properties (including symbols) shallowly, and they *invoke getters* and assign plain values — accessors are flattened. To copy descriptors exactly use `Object.defineProperties(target, Object.getOwnPropertyDescriptors(src))`.

```js run
const src = { get now() { return "computed"; } };
const spread = { ...src };
const exact = Object.defineProperties({}, Object.getOwnPropertyDescriptors(src));
console.log(`${typeof Object.getOwnPropertyDescriptor(spread, "now").get} ${typeof Object.getOwnPropertyDescriptor(exact, "now").get}`);
```

## Exercise: hidden metadata

Attach a non-enumerable, non-writable `__meta` property to `record` so that `JSON.stringify(record)` does not include it, `record.__meta.version` reads `2`, and assignment to `record.__meta` is ignored.

```js exercise id=hidden-meta
const record = { id: 1, title: "Spec" };
// TODO: define __meta
console.log(JSON.stringify(record));
console.log(`${record.__meta.version}`);
record.__meta = null;
console.log(`${record.__meta.version} ${Object.keys(record).length}`);
```

```text expect id=hidden-meta
{"id":1,"title":"Spec"}
2
2 2
```

```js solution id=hidden-meta
const record = { id: 1, title: "Spec" };
Object.defineProperty(record, "__meta", {
  value: { version: 2 },
  writable: false,
  enumerable: false,
  configurable: false,
});
console.log(JSON.stringify(record));
console.log(`${record.__meta.version}`);
record.__meta = null;
console.log(`${record.__meta.version} ${Object.keys(record).length}`);
```

## Exercise: read-only view

Write `readOnlyView(obj)` returning a **new** object whose properties mirror `obj` live (changes to `obj` show through) but cannot be assigned. Use accessor descriptors with getters only.

```js exercise id=readonly-view
function readOnlyView(obj) {
  // TODO
  return obj;
}
const state = { count: 1 };
const view = readOnlyView(state);
view.count = 100;                     // ignored
state.count = 5;
console.log(`${view.count} ${view === state} ${Object.keys(view)}`);
```

```text expect id=readonly-view
5 false count
```

```js solution id=readonly-view
function readOnlyView(obj) {
  const view = {};
  for (const key of Object.keys(obj)) {
    Object.defineProperty(view, key, {
      get: () => obj[key],
      enumerable: true,
      configurable: false,
    });
  }
  return view;
}
const state = { count: 1 };
const view = readOnlyView(state);
view.count = 100;
state.count = 5;
console.log(`${view.count} ${view === state} ${Object.keys(view)}`);
```

## Interview check

**Q: In what order does `Object.keys` return keys?**
> Integer-like keys ascending, then strings in insertion order; symbols are excluded (`Reflect.ownKeys` includes them, after the strings).

**Q: What do `writable`, `enumerable`, `configurable` control?**
> Assignment, visibility to enumeration/serialization/spread, and the ability to delete or redefine the property respectively.

**Q: Difference between `Object.freeze` and `Object.seal`?**
> Both prevent adding/removing properties; freeze also makes existing properties non-writable. Both are shallow.

**Q: Why does spreading a class instance lose its methods?**
> Methods live on the prototype, and spread copies only *own enumerable* properties.

**Q: How do you clone an object including getters and non-enumerable props?**
> `Object.defineProperties(Object.create(Object.getPrototypeOf(o)), Object.getOwnPropertyDescriptors(o))`.
