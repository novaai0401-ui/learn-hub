---
title: Iterator and visitor
description: Iterator traverses a collection without exposing its structure (built into JS as the iteration protocol); visitor adds operations over a fixed set of node types.
minutes: 14
objectives:
  - Implement the iteration protocol and generators, including lazy and infinite sequences
  - Implement visitor with double dispatch and its TypeScript union equivalent
  - Explain the expression problem trade-off visitor makes
---

## Explain it like I'm 10

Iterator lets you walk through a collection one item at a time without knowing how it is stored. Visitor lets you add new operations over a fixed set of item types without editing those types.

**Picture it:** iterator: a "next please" queue at a bakery. You do not care whether customers are in a line or a room, you just call the next one. Visitor: a health inspector who visits a bakery, a café and a sweet shop. Each shop just lets the inspector in; the inspector knows what to check at each kind.

**Tiny example:** a paginated iterator fetches page 1, hands out its items one by one, then fetches page 2 quietly. A counting visitor walks a tree of numbers and plus signs and counts every node, numbers and plus signs alike; another visitor over the same tree works out its answer, and a third prints it, all without editing the node classes.

**Words to know:**
- **Iterator**: an object with `next()` returning each item and a done flag.
- **Iteration protocol**: JavaScript's built-in rules that make `for...of` work.
- **Generator**: a function that can pause and resume, making iterators easy.
- **Visitor**: an object with one method per node type.
- **Double dispatch**: choosing the method by both the visitor and the node's type.
- **Node**: one item in a tree.

## Iterator

Intent: access the elements of an aggregate sequentially without exposing its representation.
JavaScript bakes it in: an object is **iterable** if it has `[Symbol.iterator]()` returning an
**iterator** with `next(): { value, done }`. `for...of`, spread, destructuring, `Array.from`,
`Promise.all` and `new Map(iterable)` all consume it.

```typescript run
class Range implements Iterable<number> {
  constructor(private from: number, private to: number, private step = 1) {}
  [Symbol.iterator](): Iterator<number> {
    let cur = this.from; const { to, step } = this;
    return { next: () => (cur <= to ? { value: (cur += step) - step, done: false } : { value: undefined, done: true }) };
  }
}
console.log([...new Range(1, 9, 2)].join());

// Generators: iterators with less ceremony, lazy by construction
class Tree<T> {
  constructor(public value: T, public children: Tree<T>[] = []) {}
  *depthFirst(): Generator<T> { yield this.value; for (const c of this.children) yield* c.depthFirst(); }
}
const t = new Tree("root", [new Tree("a", [new Tree("a1")]), new Tree("b")]);
console.log([...t.depthFirst()].join(" "));

// Lazy pipeline over an infinite sequence: only computes what is pulled
function* naturals() { let n = 1; while (true) yield n++; }
function* map<A, B>(it: Iterable<A>, f: (a: A) => B) { for (const x of it) yield f(x); }
function* filter<A>(it: Iterable<A>, p: (a: A) => boolean) { for (const x of it) if (p(x)) yield x; }
function* take<A>(it: Iterable<A>, n: number) { if (n <= 0) return; for (const x of it) { yield x; if (--n <= 0) return; } }
console.log([...take(filter(map(naturals(), (n) => n * n), (n) => n % 2 === 1), 4)].join());
```

ES2025 adds **iterator helpers** (`Iterator.from` and `Iterator.prototype.map/filter/take/drop/
flatMap/reduce/toArray/forEach/some/every/find`), shipped in Chrome and Edge 122+, Firefox 131+,
Safari 18.4+ and Node 22+, so `naturals().map(...).take(4).toArray()` works natively there. They are
lazy like the generators above. Later proposals such as `Iterator.concat` and `Iterator.zip` are not part
of ES2025. Async iteration (`for await`, `Symbol.asyncIterator`) does the same for streams and
paginated APIs.

## Visitor

Intent: represent an operation to be performed on the elements of an object structure, letting you
add new operations **without changing the element classes**. Classic OO implementation uses
**double dispatch**: `node.accept(visitor)` calls `visitor.visitNumber(this)`, so the method chosen
depends on both the node type and the visitor type.

```typescript run
interface Visitor<R> { num(n: Num): R; add(a: Add): R; mul(m: Mul): R }
interface Expr { accept<R>(v: Visitor<R>): R }
class Num implements Expr { constructor(readonly value: number) {} accept<R>(v: Visitor<R>) { return v.num(this); } }
class Add implements Expr { constructor(readonly l: Expr, readonly r: Expr) {} accept<R>(v: Visitor<R>) { return v.add(this); } }
class Mul implements Expr { constructor(readonly l: Expr, readonly r: Expr) {} accept<R>(v: Visitor<R>) { return v.mul(this); } }

const evaluate: Visitor<number> = { num: (n) => n.value, add: (a) => a.l.accept(evaluate) + a.r.accept(evaluate), mul: (m) => m.l.accept(evaluate) * m.r.accept(evaluate) };
const show: Visitor<string> = { num: (n) => String(n.value), add: (a) => `(${a.l.accept(show)} + ${a.r.accept(show)})`, mul: (m) => `${m.l.accept(show)} * ${m.r.accept(show)}` };

const expr = new Mul(new Add(new Num(2), new Num(3)), new Num(4));
console.log(expr.accept(show), "=", expr.accept(evaluate));
```

In TypeScript the idiomatic equivalent is a **discriminated union and an exhaustive switch**; each
operation is a function, and the compiler flags any missing case:

```typescript run
type E = { k: "num"; v: number } | { k: "add"; l: E; r: E } | { k: "neg"; e: E };
function evalE(e: E): number {
  switch (e.k) {
    case "num": return e.v;
    case "add": return evalE(e.l) + evalE(e.r);
    case "neg": return -evalE(e.e);
    default: { const never: never = e; return never; }
  }
}
console.log(evalE({ k: "add", l: { k: "num", v: 10 }, r: { k: "neg", e: { k: "num", v: 3 } } }));
```

Where you meet visitor: Babel plugins (`visitor: { Identifier(path) {...} }`), ESLint rules, the
TypeScript compiler API, PostCSS, Java's `javax.lang.model` annotation processors.

Trade-off (the expression problem again): visitor makes adding **operations** cheap and adding
**node types** expensive (every visitor needs a new method). Use it when the node set is stable
(an AST) and operations keep growing (lint, transform, print, type-check).

## Exercise: paginated iterator

Write a generator `paginate(fetchPage)` that yields items from pages until a page returns
`next: null`. The fake API is synchronous to keep it deterministic.

```typescript exercise id=paginate
type Page = { items: string[]; next: number | null };
const pages: Record<number, Page> = { 1: { items: ["a", "b"], next: 2 }, 2: { items: ["c"], next: 3 }, 3: { items: ["d", "e"], next: null } };
let fetches = 0;
const fetchPage = (n: number): Page => { fetches++; return pages[n]; };

function* paginate(fetch: (n: number) => Page): Generator<string> {
  // TODO: start at page 1
}

const firstThree: string[] = [];
for (const item of paginate(fetchPage)) { firstThree.push(item); if (firstThree.length === 3) break; }
console.log(firstThree.join(), "fetches:", fetches);
console.log([...paginate(fetchPage)].join());
```

```text expect id=paginate
a,b,c fetches: 2
a,b,c,d,e
```

```typescript solution id=paginate
type Page = { items: string[]; next: number | null };
const pages: Record<number, Page> = { 1: { items: ["a", "b"], next: 2 }, 2: { items: ["c"], next: 3 }, 3: { items: ["d", "e"], next: null } };
let fetches = 0;
const fetchPage = (n: number): Page => { fetches++; return pages[n]; };

function* paginate(fetch: (n: number) => Page): Generator<string> {
  let n: number | null = 1;
  while (n !== null) {
    const page = fetch(n);
    yield* page.items;
    n = page.next;
  }
}

const firstThree: string[] = [];
for (const item of paginate(fetchPage)) { firstThree.push(item); if (firstThree.length === 3) break; }
console.log(firstThree.join(), "fetches:", fetches);
console.log([...paginate(fetchPage)].join());
```

## Exercise: a counting visitor

Using the `Visitor` shape from the lesson, write `countNodes` returning the number of nodes and
`depth` returning tree depth (a `Num` has depth 1).

```typescript exercise id=count-visitor
interface Visitor<R> { num(n: Num): R; add(a: Add): R }
interface Expr { accept<R>(v: Visitor<R>): R }
class Num implements Expr { constructor(readonly value: number) {} accept<R>(v: Visitor<R>) { return v.num(this); } }
class Add implements Expr { constructor(readonly l: Expr, readonly r: Expr) {} accept<R>(v: Visitor<R>) { return v.add(this); } }

const countNodes: Visitor<number> = { num: () => 0, add: () => 0 }; // TODO
const depth: Visitor<number> = { num: () => 0, add: () => 0 };      // TODO

const e = new Add(new Num(1), new Add(new Num(2), new Add(new Num(3), new Num(4))));
console.log(e.accept(countNodes), e.accept(depth));
```

```text expect id=count-visitor
7 4
```

```typescript solution id=count-visitor
interface Visitor<R> { num(n: Num): R; add(a: Add): R }
interface Expr { accept<R>(v: Visitor<R>): R }
class Num implements Expr { constructor(readonly value: number) {} accept<R>(v: Visitor<R>) { return v.num(this); } }
class Add implements Expr { constructor(readonly l: Expr, readonly r: Expr) {} accept<R>(v: Visitor<R>) { return v.add(this); } }

const countNodes: Visitor<number> = { num: () => 1, add: (a) => 1 + a.l.accept(countNodes) + a.r.accept(countNodes) };
const depth: Visitor<number> = { num: () => 1, add: (a) => 1 + Math.max(a.l.accept(depth), a.r.accept(depth)) };

const e = new Add(new Num(1), new Add(new Num(2), new Add(new Num(3), new Num(4))));
console.log(e.accept(countNodes), e.accept(depth));
```

## Interview check

**Q: What makes an object iterable in JavaScript?**
> A `[Symbol.iterator]()` method returning an iterator whose `next()` yields `{ value, done }`.
> Generators produce such iterators automatically.

**Q: Why are generators good for large or infinite sequences?**
> They are lazy: values are computed only when pulled, so pipelines over infinite or huge sources use
> constant memory and stop early (as `break` or `take` does).

**Q: What is double dispatch in the visitor pattern?**
> The operation selected depends on two runtime types: `node.accept(v)` dispatches on the node, then
> calls `v.visitX(this)`, dispatching on the visitor. Single-dispatch languages need this trick.

**Q: When is visitor a good choice, and when is it not?**
> Good when the element types are stable and operations keep growing (ASTs, compilers, linters). Bad
> when new element types are added often, since every visitor must change.

**Q: What replaces visitor in idiomatic TypeScript?**
> A discriminated union with an exhaustive `switch` (and a `never` check) per operation; the compiler
> enforces that every case is handled.
