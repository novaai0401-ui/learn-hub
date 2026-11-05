---
title: The iteration protocols
description: Symbol.iterator, the next() contract, what for...of and spread actually call, and Map/Set iteration.
minutes: 12
objectives:
  - Implement the iterable and iterator protocols by hand
  - Explain what consumes iterables (for...of, spread, destructuring, Array.from)
  - Use Map and Set iteration order and early-exit return()
---

## Explain it like I'm 10

Many things can be stepped through one item at a time: lists, text, maps, sets. JavaScript has an agreed handshake for this. An iterable is something that can hand you a stepper; the stepper (iterator) gives you the next item each time you ask, and says when it is done.

Think of a gumball machine. The machine is the iterable. Each turn of the knob is asking the iterator for "next", and you get one gumball, until it says "empty".

Example: for each letter of "cat", JavaScript asks for next three times and gets c, a, t, then a "done" signal. Your own linked list can join in by following the same handshake.

**Words to know**
- **Iterable**: an object with a Symbol.iterator method that returns an iterator.
- **Iterator**: an object with a next() method that returns the next value and a done flag.
- **Symbol.iterator**: the special agreed name for "give me an iterator".
- **for...of / spread**: language features that use the handshake to read every item.
- **return()**: an optional iterator method called when a loop stops early, for clean-up.

## Two protocols

* **Iterable**: has a `[Symbol.iterator]()` method that returns an iterator.
* **Iterator**: has `next()` returning `{ value, done }`. Optionally `return()` (called on early exit like `break`).

Consumers: `for...of`, spread `[...x]`, array destructuring, `Array.from`, `new Map(x)`, `Promise.all(x)`, `yield*`.

```js run
const range = {
  from: 1, to: 4,
  [Symbol.iterator]() {
    let cur = this.from;
    const last = this.to;
    return {
      next: () => (cur <= last ? { value: cur++, done: false } : { value: undefined, done: true }),
      return: () => { console.log("cleanup"); return { done: true }; },
    };
  },
};
console.log(JSON.stringify([...range]));
for (const n of range) { if (n === 2) break; }      // triggers return()
const [first, second] = range;                       // destructuring also closes it
console.log(`${first} ${second}`);
```

> Plain objects are **not** iterable: `for (const x of {a:1})` throws. Use `Object.entries(obj)`. `for...in` iterates enumerable string keys including inherited ones, which is why it is avoided for arrays.

## Built-in iterables

```js run
const m = new Map([["b", 2], ["a", 1]]);
m.set("c", 3);
console.log(JSON.stringify([...m.keys()]));   // insertion order
const s = new Set("hello");
console.log([...s].join(""));                  // helo — strings iterate by code point
console.log(JSON.stringify(Array.from({ length: 3 }, (_, i) => i * i)));
const it = [10, 20][Symbol.iterator]();
console.log(JSON.stringify([it.next(), it.next(), it.next()]));
```

## Exercise: iterable linked list

Make `LinkedList` iterable so spread and `for...of` work, yielding values head to tail.

```js exercise id=iterable-list
class LinkedList {
  constructor(...vals) {
    this.head = null;
    for (const v of vals.reverse()) this.head = { value: v, next: this.head };
  }
  // TODO: [Symbol.iterator]
}
const list = new LinkedList("a", "b", "c");
console.log([...list].join("->"));
let n = 0;
for (const _ of list) n++;
console.log(n);
```

```text expect id=iterable-list
a->b->c
3
```

```js solution id=iterable-list
class LinkedList {
  constructor(...vals) {
    this.head = null;
    for (const v of vals.reverse()) this.head = { value: v, next: this.head };
  }
  [Symbol.iterator]() {
    let node = this.head;
    return {
      next() {
        if (!node) return { value: undefined, done: true };
        const value = node.value;
        node = node.next;
        return { value, done: false };
      },
    };
  }
}
const list = new LinkedList("a", "b", "c");
console.log([...list].join("->"));
let n = 0;
for (const _ of list) n++;
console.log(n);
```

## Exercise: take and zip over any iterable

Write `take(iterable, n)` returning an array of the first `n` values (must work on an infinite iterable, so do not spread it), and `zip(a, b)` returning pairs until either runs out.

```js exercise id=take-zip
function take(iterable, n) { /* TODO */ return []; }
function zip(a, b) { /* TODO */ return []; }
const naturals = { *[Symbol.iterator]() { let i = 0; while (true) yield i++; } };
console.log(JSON.stringify(take(naturals, 4)));
console.log(JSON.stringify(zip("abc", [1, 2])));
```

```text expect id=take-zip
[0,1,2,3]
[["a",1],["b",2]]
```

```js solution id=take-zip
function take(iterable, n) {
  const out = [];
  if (n <= 0) return out;
  for (const v of iterable) {
    out.push(v);
    if (out.length >= n) break;
  }
  return out;
}
function zip(a, b) {
  const ia = a[Symbol.iterator](), ib = b[Symbol.iterator]();
  const out = [];
  while (true) {
    const x = ia.next(), y = ib.next();
    if (x.done || y.done) break;
    out.push([x.value, y.value]);
  }
  return out;
}
const naturals = { *[Symbol.iterator]() { let i = 0; while (true) yield i++; } };
console.log(JSON.stringify(take(naturals, 4)));
console.log(JSON.stringify(zip("abc", [1, 2])));
```

## Interview check

**Q: Iterable vs iterator?**
> An iterable can produce iterators (`[Symbol.iterator]()`); an iterator is the stateful cursor with `next()`. Arrays are iterables; `arr.values()` is an iterator that is also iterable (returns itself).

**Q: `for...in` vs `for...of`?**
> `for...in` enumerates enumerable string keys, including inherited ones, in property order. `for...of` uses the iterator protocol and yields values. Use `for...of` for arrays, Maps, Sets and strings.

**Q: Why use a Map over an object for a dictionary?**
> Any key type, guaranteed insertion order, `size`, direct iteration, no prototype key collisions, and better performance for frequent add/delete.

**Q: When is an iterator's `return()` called?**
> When a consumer stops early: `break`, `return` or `throw` inside `for...of`, or destructuring that takes fewer items. Use it to release resources.
