---
title: EventEmitter and LRU cache
description: Two stateful classes asked in nearly every front-end loop, with once, off-during-emit safety and O(1) eviction.
minutes: 15
objectives:
  - Implement an EventEmitter with on/off/once/emit and safe iteration
  - Implement an O(1) LRU cache using Map insertion order
  - Explain the doubly-linked-list + hash map version
---

## Explain it like I'm 10

Two little machines interviewers love. An event emitter lets parts of a program subscribe to named events and be told when they happen. An LRU cache remembers a limited number of recent results and throws out the one used longest ago when it is full.

Think of a radio station (emitter): listeners tune in to a channel, and when the station broadcasts on that channel, all of them hear it. The LRU cache is a small fridge with three shelves: when a fourth item comes in, the item nobody has touched for the longest goes out.

Example: a cache of size 2 holds A and B. You use A, then add C. B is evicted, because A was used more recently.

**Words to know**
- **Event emitter**: an object with on, off, once and emit for named events.
- **Listener**: a function registered to run when an event is emitted.
- **once**: a listener that removes itself after running one time.
- **LRU (least recently used)**: the eviction rule that removes the item untouched the longest.
- **Eviction**: removing an item to make room.
- **Doubly linked list**: a chain where each item links to both neighbours, allowing quick moves.

## EventEmitter requirements

* `on(event, fn)` returns an unsubscribe function (nice API) and allows multiple listeners.
* `once` fires at most one time and can still be removed with `off(event, originalFn)`.
* `emit` passes arguments, returns whether anyone listened, and iterates over a **copy** so listeners that remove themselves (or others) mid-emit do not skip neighbors.

```js run
class MiniEmitter {
  #events = new Map();
  on(evt, fn) { (this.#events.get(evt) ?? this.#events.set(evt, []).get(evt)).push(fn); return () => this.off(evt, fn); }
  off(evt, fn) { this.#events.set(evt, (this.#events.get(evt) ?? []).filter(f => f !== fn)); }
  emit(evt, ...args) { for (const f of [...(this.#events.get(evt) ?? [])]) f(...args); }
}
const e = new MiniEmitter();
const off = e.on("x", v => console.log(`one ${v}`));
e.on("x", v => console.log(`two ${v}`));
e.emit("x", 1);
off();
e.emit("x", 2);
```

## Exercise: full EventEmitter

Implement `EventEmitter` with `on`, `off`, `once`, `emit` (returns `true` if there were listeners) and `listenerCount`. `off(evt, fn)` must also remove a `once` listener registered with `fn`.

```js exercise id=event-emitter
class EventEmitter {
  // TODO
  on() { return () => {}; }
  off() {}
  once() {}
  emit() { return false; }
  listenerCount() { return 0; }
}
const em = new EventEmitter();
const log = [];
const a = x => log.push(`a${x}`);
const b = x => { log.push(`b${x}`); em.off("tick", b); };   // removes itself mid-emit
const c = x => log.push(`c${x}`);
em.on("tick", a); em.on("tick", b); em.on("tick", c);
em.once("tick", x => log.push(`once${x}`));
const d = x => log.push(`d${x}`);
em.once("tick", d);
em.off("tick", d);
console.log(em.emit("tick", 1));
console.log(em.emit("tick", 2));
console.log(log.join(" "));
console.log(`${em.listenerCount("tick")} ${em.emit("nothing")}`);
```

```text expect id=event-emitter
true
true
a1 b1 c1 once1 a2 c2
2 false
```

```js solution id=event-emitter
class EventEmitter {
  #events = new Map();
  on(evt, fn) {
    if (!this.#events.has(evt)) this.#events.set(evt, []);
    this.#events.get(evt).push({ fn, orig: fn });
    return () => this.off(evt, fn);
  }
  off(evt, fn) {
    const list = this.#events.get(evt);
    if (!list) return;
    const i = list.findIndex(l => l.orig === fn);
    if (i !== -1) list.splice(i, 1);
  }
  once(evt, fn) {
    const wrapper = (...args) => { this.off(evt, fn); fn(...args); };
    if (!this.#events.has(evt)) this.#events.set(evt, []);
    this.#events.get(evt).push({ fn: wrapper, orig: fn });
    return () => this.off(evt, fn);
  }
  emit(evt, ...args) {
    const list = this.#events.get(evt);
    if (!list || list.length === 0) return false;
    for (const l of [...list]) l.fn(...args);
    return true;
  }
  listenerCount(evt) { return this.#events.get(evt)?.length ?? 0; }
}
const em = new EventEmitter();
const log = [];
const a = x => log.push(`a${x}`);
const b = x => { log.push(`b${x}`); em.off("tick", b); };
const c = x => log.push(`c${x}`);
em.on("tick", a); em.on("tick", b); em.on("tick", c);
em.once("tick", x => log.push(`once${x}`));
const d = x => log.push(`d${x}`);
em.once("tick", d);
em.off("tick", d);
console.log(em.emit("tick", 1));
console.log(em.emit("tick", 2));
console.log(log.join(" "));
console.log(`${em.listenerCount("tick")} ${em.emit("nothing")}`);
```

## LRU cache

Least Recently Used: on `get` or `put`, the key becomes most recent; when over capacity, evict the least recent. Both operations must be **O(1)**.

A JS `Map` iterates in insertion order, so "touch" = delete + set, and the LRU key is `map.keys().next().value`. In languages without ordered maps (or to show you know the classic answer), use a hash map pointing into a **doubly linked list** with head/tail sentinels.

## Exercise: LRU with Map

```js exercise id=lru-cache
class LRUCache {
  constructor(capacity) {
    // TODO
  }
  get(key) {
    // TODO: return -1 when missing
    return -1;
  }
  put(key, value) {
    // TODO
  }
  keys() { return []; } // TODO: least -> most recent
}
const lru = new LRUCache(2);
lru.put("a", 1);
lru.put("b", 2);
console.log(lru.get("a"));     // a is now most recent
lru.put("c", 3);               // evicts b
console.log(`${lru.get("b")} ${lru.get("c")}`);
lru.put("a", 10);              // update refreshes a
lru.put("d", 4);               // evicts c
console.log(JSON.stringify(lru.keys()));
console.log(lru.get("a"));
```

```text expect id=lru-cache
1
-1 3
["a","d"]
10
```

```js solution id=lru-cache
class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.map = new Map();
  }
  get(key) {
    if (!this.map.has(key)) return -1;
    const value = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }
  put(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.capacity) this.map.delete(this.map.keys().next().value);
  }
  keys() { return [...this.map.keys()]; }
}
const lru = new LRUCache(2);
lru.put("a", 1);
lru.put("b", 2);
console.log(lru.get("a"));
lru.put("c", 3);
console.log(`${lru.get("b")} ${lru.get("c")}`);
lru.put("a", 10);
lru.put("d", 4);
console.log(JSON.stringify(lru.keys()));
console.log(lru.get("a"));
```

## Exercise: LRU with a doubly linked list

Same API and output, but implement it with a `Map` from key to node plus a doubly linked list (head = least recent, tail = most recent). Do not rely on Map ordering.

```js exercise id=lru-linked-list
class LRUCache {
  constructor(capacity) {
    // TODO: this.nodes = new Map(); sentinel head/tail nodes
  }
  get(key) { return -1; }
  put(key, value) {}
  keys() { return []; }
}
const lru = new LRUCache(2);
lru.put("a", 1); lru.put("b", 2);
console.log(lru.get("a"));
lru.put("c", 3);
console.log(`${lru.get("b")} ${lru.get("c")}`);
lru.put("a", 10); lru.put("d", 4);
console.log(JSON.stringify(lru.keys()));
console.log(lru.get("a"));
```

```text expect id=lru-linked-list
1
-1 3
["a","d"]
10
```

```js solution id=lru-linked-list
class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.nodes = new Map();
    this.head = { prev: null, next: null };   // sentinel: before least recent
    this.tail = { prev: this.head, next: null }; // sentinel: after most recent
    this.head.next = this.tail;
  }
  #unlink(node) { node.prev.next = node.next; node.next.prev = node.prev; }
  #append(node) {
    node.prev = this.tail.prev; node.next = this.tail;
    this.tail.prev.next = node; this.tail.prev = node;
  }
  get(key) {
    const node = this.nodes.get(key);
    if (!node) return -1;
    this.#unlink(node); this.#append(node);
    return node.value;
  }
  put(key, value) {
    let node = this.nodes.get(key);
    if (node) { node.value = value; this.#unlink(node); }
    else { node = { key, value }; this.nodes.set(key, node); }
    this.#append(node);
    if (this.nodes.size > this.capacity) {
      const lru = this.head.next;
      this.#unlink(lru);
      this.nodes.delete(lru.key);
    }
  }
  keys() {
    const out = [];
    for (let n = this.head.next; n !== this.tail; n = n.next) out.push(n.key);
    return out;
  }
}
const lru = new LRUCache(2);
lru.put("a", 1); lru.put("b", 2);
console.log(lru.get("a"));
lru.put("c", 3);
console.log(`${lru.get("b")} ${lru.get("c")}`);
lru.put("a", 10); lru.put("d", 4);
console.log(JSON.stringify(lru.keys()));
console.log(lru.get("a"));
```

## Interview check

**Q: Why copy the listener array before emitting?**
> A listener might call `off` (or `once` removes itself) during the loop; mutating the array being iterated shifts indexes and skips the next listener. Iterating a snapshot gives predictable semantics (Node does the same).

**Q: How does `once` remain removable by the original function?**
> Store the original alongside the wrapper (`{ fn: wrapper, orig: fn }`, or `wrapper.listener = fn` as Node does) and match `off` against the original.

**Q: Why is the Map-based LRU O(1)?**
> `Map` `get`/`set`/`delete` are O(1) average, and the first key from `keys()` is the oldest insertion. Re-inserting on access moves a key to the end.

**Q: What would you add for production?**
> Max listeners warning (leak detection), error events, async listeners; for caches: TTL, size by bytes, `has` without touching recency, and memory pressure handling.
