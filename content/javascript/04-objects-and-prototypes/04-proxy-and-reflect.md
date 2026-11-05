---
title: Proxy and Reflect
description: Intercepting property access with traps, forwarding with Reflect, and the validation/observable patterns behind Vue and MobX.
minutes: 13
objectives:
  - Write get/set/has/deleteProperty traps
  - Forward default behaviour correctly with Reflect and the receiver
  - Build validation, default-value and change-tracking proxies
---

## Explain it like I'm 10

A Proxy is a wrapper around an object that lets you step in whenever someone reads, writes, checks, or deletes something on it. Reflect is a toolbox of the normal default actions, so after stepping in you can still do the usual thing.

Think of a receptionist in front of an office. Every visitor asking for someone goes through the receptionist, who can check ID, log the visit, or say "sorry, not allowed", then walk them in the normal way.

Example: a proxy around a person object refuses to set age to "ten" because it is not a number, but allows age = 10. Another proxy notes every change, which is how some tools know when to redraw the screen.

**Words to know**
- **Proxy**: an object that wraps a target and intercepts operations on it.
- **Target**: the real object being wrapped.
- **Handler**: the object holding your intercepting functions.
- **Trap**: one intercepting function, such as get, set, has, or deleteProperty.
- **Reflect**: built-in functions that perform the default version of each operation.
- **Receiver**: the object the operation was originally made on, needed for getters to work correctly.

## A Proxy wraps a target with a handler

Each **trap** in the handler intercepts one internal operation (`[[Get]]`, `[[Set]]`, `[[HasProperty]]`, ...). Missing traps fall through to the target. `Reflect` has one method per trap with the same signature, so `Reflect.get(...arguments)` is "do the default".

```js run
const log = [];
const user = new Proxy({ name: "Ada" }, {
  get(target, key, receiver) {
    log.push(`get ${String(key)}`);
    return Reflect.get(target, key, receiver);
  },
  set(target, key, value, receiver) {
    log.push(`set ${String(key)}=${value}`);
    return Reflect.set(target, key, value, receiver); // must return true, or strict code throws
  },
  has(target, key) { return key.startsWith("_") ? false : key in target; },
});
user.age = 36;
console.log(user.name);
console.log(`${"_secret" in user} ${"name" in user}`);
console.log(log);
```

## Why pass `receiver`?

If the target has a **getter** that uses `this`, `Reflect.get(target, key, receiver)` runs it with `this = proxy`, so nested reads are also trapped. `target[key]` would run it with `this = target` and silently skip the trap.

```js run
const reads = [];
const target = { first: "Ada", last: "Lovelace", get full() { return `${this.first} ${this.last}`; } };
const p = new Proxy(target, {
  get(t, k, r) { reads.push(String(k)); return Reflect.get(t, k, r); },
});
p.full;
console.log(reads.join(","));   // full,first,last
```

## Common patterns

```js run
// 1. Defaults for missing keys
const withDefault = (obj, d) => new Proxy(obj, { get: (t, k) => (k in t ? t[k] : d) });
const counts = withDefault({}, 0);
counts.a++; counts.a++; counts.b++;
console.log(counts);

// 2. Negative array indexes
const arr = new Proxy([10, 20, 30], {
  get: (t, k, r) => Reflect.get(t, typeof k === "string" && /^-\d+$/.test(k) ? t.length + Number(k) : k, r),
});
console.log(`${arr[-1]} ${arr.length}`);
```

> **Invariants**: traps cannot lie about non-configurable properties (e.g. `get` must return the real value of a non-writable, non-configurable property) or the engine throws `TypeError`. Proxies also do not see `#private` fields of class instances.

## Exercise: validating proxy

Write `typed(schema)` returning a proxy over an empty object where `set` throws `TypeError("age must be number")` (generically: `` `${key} must be ${type}` ``) if `typeof value !== schema[key]`, and throws `TypeError("unknown field x")` for keys not in the schema.

```js exercise id=validating-proxy
function typed(schema) {
  // TODO
  return {};
}
const person = typed({ name: "string", age: "number" });
person.name = "Ada";
person.age = 36;
for (const [k, v] of [["age", "36"], ["email", "a@b.c"]]) {
  try { person[k] = v; } catch (e) { console.log(`${e.name}: ${e.message}`); }
}
console.log(person);
```

```text expect id=validating-proxy
TypeError: age must be number
TypeError: unknown field email
{
  "name": "Ada",
  "age": 36
}
```

```js solution id=validating-proxy
function typed(schema) {
  return new Proxy({}, {
    set(target, key, value, receiver) {
      if (!(key in schema)) throw new TypeError(`unknown field ${String(key)}`);
      if (typeof value !== schema[key]) throw new TypeError(`${String(key)} must be ${schema[key]}`);
      return Reflect.set(target, key, value, receiver);
    },
  });
}
const person = typed({ name: "string", age: "number" });
person.name = "Ada";
person.age = 36;
for (const [k, v] of [["age", "36"], ["email", "a@b.c"]]) {
  try { person[k] = v; } catch (e) { console.log(`${e.name}: ${e.message}`); }
}
console.log(person);
```

## Exercise: change tracking (mini reactivity)

Write `observe(obj, onChange)`: setting a property calls `onChange(key, oldValue, newValue)` only when the value actually changes (`Object.is`). Deleting calls `onChange(key, oldValue, undefined)`.

```js exercise id=observe-proxy
function observe(obj, onChange) {
  // TODO
  return obj;
}
const state = observe({ count: 0 }, (k, a, b) => console.log(`${k}: ${a} -> ${b}`));
state.count = 1;
state.count = 1;      // no change, no log
state.label = "x";
delete state.label;
```

```text expect id=observe-proxy
count: 0 -> 1
label: undefined -> x
label: x -> undefined
```

```js solution id=observe-proxy
function observe(obj, onChange) {
  return new Proxy(obj, {
    set(t, k, v, r) {
      const old = t[k];
      const ok = Reflect.set(t, k, v, r);
      if (!Object.is(old, v)) onChange(k, old, v);
      return ok;
    },
    deleteProperty(t, k) {
      const old = t[k];
      const ok = Reflect.deleteProperty(t, k);
      onChange(k, old, undefined);
      return ok;
    },
  });
}
const state = observe({ count: 0 }, (k, a, b) => console.log(`${k}: ${a} -> ${b}`));
state.count = 1;
state.count = 1;
state.label = "x";
delete state.label;
```

## Interview check

**Q: What is `Reflect` for?**
> A namespace of functions mirroring every Proxy trap with the same arguments, returning booleans instead of throwing (e.g. `Reflect.set`, `Reflect.defineProperty`). Inside traps it is the correct way to forward the default behaviour, including the `receiver`.

**Q: How does Vue 3 reactivity use Proxies?**
> `reactive()` wraps state in a Proxy: `get` records which effect read which key (track), `set` re-runs the effects that depend on that key (trigger). Unlike Vue 2's `defineProperty`, it sees added/deleted keys and array index writes.

**Q: Limitations of Proxy?**
> Identity differs (`proxy !== target`), `#private` and some built-in internal slots (Map, Date) break unless methods are bound to the target, it adds overhead on hot paths, and it cannot be polyfilled.

**Q: `Object.defineProperty` getters vs Proxy?**
> `defineProperty` intercepts one known key; Proxy intercepts every operation on any key, including `in`, `delete`, enumeration and function calls (`apply`/`construct` traps).
