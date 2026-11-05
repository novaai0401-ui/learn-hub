---
title: Generators
description: function*, yield as two-way communication, lazy pipelines, yield* delegation and async generators.
minutes: 13
objectives:
  - Explain how a generator pauses and resumes
  - Build lazy, infinite pipelines with generators
  - Use next(value), return(), yield* and for await
---

## Explain it like I'm 10

A generator is a function that can pause in the middle, hand back a value, and later continue right where it stopped. That makes it easy to produce a long, or even endless, series of values one at a time, only when someone asks.

Think of reading a bedtime story in chapters. You read one chapter (yield), put a bookmark in, and stop. Tomorrow night you open at the bookmark and read the next one.

Example: a counting generator yields 1, then pauses; ask again and it yields 2, then 3, forever. You can take just the first five without ever making an endless list.

**Words to know**
- **Generator function (function*)**: a function that returns a pausable generator object.
- **yield**: pause and hand out a value; it can also receive a value back on resume.
- **next()**: resume the generator until the next yield.
- **Lazy**: values are produced only when needed.
- **yield***: hand control to another generator or iterable until it finishes.
- **Async generator**: a generator that can wait for promises, read with for await.

## Pausable functions

Calling a `function*` runs nothing; it returns a generator object (an iterator *and* iterable). Each `next()` runs until the next `yield`.

```js run
function* steps() {
  console.log("start");
  const x = yield 1;          // value passed to the NEXT next() call lands here
  console.log(`got ${x}`);
  yield x * 2;
  return "end";
}
const g = steps();
console.log("created");
console.log(JSON.stringify(g.next()));      // runs to first yield
console.log(JSON.stringify(g.next(21)));    // x = 21
console.log(JSON.stringify(g.next()));      // return value, done: true
console.log(JSON.stringify([...steps()].length)); // spread ignores the return value
```

> The first `next(arg)` argument is discarded: there is no `yield` waiting yet. That is why redux-saga-like runners always call `next()` once to "prime" the generator.

## Lazy pipelines

Generators compute on demand, so you can transform infinite sequences and only pay for what you take.

```js run
function* naturals() { let n = 1; while (true) yield n++; }
function* map(it, f) { for (const x of it) yield f(x); }
function* filter(it, p) { for (const x of it) if (p(x)) yield x; }
function* take(it, n) { if (n <= 0) return; for (const x of it) { yield x; if (--n <= 0) return; } }

const result = take(filter(map(naturals(), x => x * x), x => x % 2 === 1), 4);
console.log(JSON.stringify([...result]));
```

## Delegation and async generators

`yield*` forwards to another iterable. `async function*` yields promises consumed with `for await...of`: perfect for paginated APIs and streams.

```js run
function* inner() { yield "a"; yield "b"; }
function* outer() { yield 0; yield* inner(); yield* [1, 2]; }
console.log([...outer()].join(","));

async function* pages() {
  for (let p = 1; p <= 3; p++) {
    await null;                       // pretend fetch
    yield [`item${p}a`, `item${p}b`];
  }
}
const all = [];
for await (const page of pages()) all.push(...page);
console.log(all.length);
```

## Exercise: fibonacci generator

Write an infinite `fib()` generator (0, 1, 1, 2, ...) and print the first 10 values.

```js exercise id=fib-generator
function* fib() {
  // TODO
}
const out = [];
for (const n of fib()) { if (out.length === 10) break; out.push(n); }
console.log(out.join(" "));
```

```text expect id=fib-generator
0 1 1 2 3 5 8 13 21 34
```

```js solution id=fib-generator
function* fib() {
  let [a, b] = [0, 1];
  while (true) {
    yield a;
    [a, b] = [b, a + b];
  }
}
const out = [];
for (const n of fib()) { if (out.length === 10) break; out.push(n); }
console.log(out.join(" "));
```

## Exercise: flatten a tree with yield*

Write a generator `walk(node)` that yields node names depth-first, pre-order, using `yield*` for children.

```js exercise id=tree-walk
const tree = { name: "root", children: [
  { name: "a", children: [{ name: "a1", children: [] }] },
  { name: "b", children: [] },
] };
function* walk(node) {
  // TODO
}
console.log([...walk(tree)].join(" "));
```

```text expect id=tree-walk
root a a1 b
```

```js solution id=tree-walk
const tree = { name: "root", children: [
  { name: "a", children: [{ name: "a1", children: [] }] },
  { name: "b", children: [] },
] };
function* walk(node) {
  yield node.name;
  for (const child of node.children) yield* walk(child);
}
console.log([...walk(tree)].join(" "));
```

## Interview check

**Q: How does a generator differ from a normal function?**
> It returns an iterator immediately and runs lazily; each `yield` suspends its execution context (locals preserved) until the next `next()`. It is a coroutine, not a thread.

**Q: How were generators used to implement async/await?**
> A runner (co, Babel's regenerator) calls `next()`, and when the generator yields a promise it waits and resumes with `next(result)` or `throw(err)`. `async/await` is that pattern built in.

**Q: What does `return()` on a generator do?**
> Finishes it immediately with `{ value, done: true }`, running any `finally` blocks. `throw(e)` injects an exception at the paused `yield`.

**Q: When would you use an async generator in a front-end?**
> Paginated or cursor-based API fetching, reading a `ReadableStream`, or consuming server-sent events: callers write `for await (const item of source)` and stop whenever they want.
