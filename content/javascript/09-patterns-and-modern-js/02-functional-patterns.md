---
title: Functional patterns
description: Pure functions, higher-order functions, pipe/compose, point-free style, once/partial and avoiding shared mutable state.
minutes: 11
objectives:
  - Identify pure functions and side effects
  - Build pipelines with pipe/compose and small reusable functions
  - Write once, negate and tap helpers
---

## Explain it like I'm 10

Functional programming is a style built from small functions that take input and give output without changing anything else. You then connect them like pipes, each one passing its result to the next. Code like this is easy to test because the same input always gives the same output.

Think of a car wash. The car goes through soap, then brushes, then rinse, then dry. Each station does one thing and passes the car on. You can add, remove or reorder stations easily.

Example: a slugify pipeline of "trim", then "lowercase", then "swap anything that is not a letter or digit for a dash", then "strip dashes at the ends" turns "  Hello, World! JS  " into "hello-world-js".

**Words to know**
- **Pure function**: same input gives same output, with no side effects.
- **Side effect**: anything a function does beyond returning a value, like changing a global or logging.
- **Higher-order function**: a function that takes or returns functions.
- **pipe / compose**: join functions so each output feeds the next; pipe runs left to right, compose right to left.
- **Point-free style**: defining functions by combining others without naming their arguments.
- **once / tap**: helpers to run a function only once / peek at a value without changing it.

## Pure functions

A pure function returns the same output for the same input and has no observable side effects (no mutation of arguments or outer state, no I/O). Pure code is trivially testable, cacheable (memoize) and safe to run in any order (React render must be pure; StrictMode double-invokes to catch impurity).

```js run
let taxRate = 0.2;
const impureTotal = price => price * (1 + taxRate);        // depends on outer mutable state
const pureTotal = (price, rate) => price * (1 + rate);
const addItemBad = (cart, item) => { cart.push(item); return cart; };   // mutates input
const addItemGood = (cart, item) => [...cart, item];
const cart = ["a"];
console.log(`${pureTotal(100, 0.2)} ${addItemGood(cart, "b").length} ${cart.length}`);
taxRate = 0.5;
console.log(`${impureTotal(100)} vs ${pureTotal(100, 0.2)}`);
```

## Composition

`compose(f, g)(x) = f(g(x))` (right to left, math order); `pipe(f, g)(x) = g(f(x))` (left to right, reading order).

```js run
const pipe = (...fns) => x => fns.reduce((v, f) => f(v), x);
const compose = (...fns) => x => fns.reduceRight((v, f) => f(v), x);

const trim = s => s.trim();
const lower = s => s.toLowerCase();
const slugify = pipe(trim, lower, s => s.replace(/[^a-z0-9]+/g, "-"), s => s.replace(/^-|-$/g, ""));
console.log(slugify("  Hello, World! JS  "));
console.log(compose(x => x + 1, x => x * 2)(5));   // (5*2)+1
```

## Small helpers

```js run
const once = fn => { let done = false, r; return (...a) => (done ? r : ((done = true), (r = fn(...a)))); };
const negate = pred => (...a) => !pred(...a);
const tap = fn => x => { fn(x); return x; };
const init = once(() => { console.log("init runs once"); return 42; });
console.log(`${init()} ${init()}`);
const isEven = n => n % 2 === 0;
console.log(JSON.stringify([1, 2, 3, 4].filter(negate(isEven))));
console.log([1, 2].map(tap(x => console.log(`saw ${x}`))).length);
```

## Exercise: pipeline for a report

Using a `pipe` you write, build `report` that takes an array of `{ name, score }`, keeps scores ≥ 50, sorts descending by score, takes the top 3, and returns `"name:score"` strings joined by `, `. Keep each step a separate small function and do not mutate the input.

```js exercise id=fp-pipeline
const pipe = (...fns) => x => x; // TODO
const report = pipe(/* TODO steps */);
const data = [
  { name: "ada", score: 91 }, { name: "bob", score: 45 }, { name: "cy", score: 77 },
  { name: "di", score: 88 }, { name: "ed", score: 60 },
];
console.log(report(data));
console.log(data[0].name);
```

```text expect id=fp-pipeline
ada:91, di:88, cy:77
ada
```

```js solution id=fp-pipeline
const pipe = (...fns) => x => fns.reduce((v, f) => f(v), x);
const passing = rows => rows.filter(r => r.score >= 50);
const byScoreDesc = rows => rows.toSorted((a, b) => b.score - a.score);
const top = n => rows => rows.slice(0, n);
const format = rows => rows.map(r => `${r.name}:${r.score}`).join(", ");
const report = pipe(passing, byScoreDesc, top(3), format);
const data = [
  { name: "ada", score: 91 }, { name: "bob", score: 45 }, { name: "cy", score: 77 },
  { name: "di", score: 88 }, { name: "ed", score: 60 },
];
console.log(report(data));
console.log(data[0].name);
```

## Exercise: async pipe

Write `pipeAsync(...fns)` where each function may return a value or a promise; the result is a promise of the final value.

```js exercise id=pipe-async
const pipeAsync = (...fns) => x => Promise.resolve(x); // TODO
const fetchUser = async id => ({ id, name: "ada" });
const addGreeting = u => ({ ...u, greeting: `hi ${u.name}` });
const delayed = async u => new Promise(r => setTimeout(r, 5, u.greeting.toUpperCase()));
console.log(await pipeAsync(fetchUser, addGreeting, delayed)(1));
```

```text expect id=pipe-async
HI ADA
```

```js solution id=pipe-async
const pipeAsync = (...fns) => x => fns.reduce((p, f) => p.then(f), Promise.resolve(x));
const fetchUser = async id => ({ id, name: "ada" });
const addGreeting = u => ({ ...u, greeting: `hi ${u.name}` });
const delayed = async u => new Promise(r => setTimeout(r, 5, u.greeting.toUpperCase()));
console.log(await pipeAsync(fetchUser, addGreeting, delayed)(1));
```

## Interview check

**Q: What makes a function pure, and why care?**
> Deterministic output from inputs only, no side effects. It enables memoization, easy testing, safe concurrency/reordering and predictable rendering.

**Q: `pipe` vs `compose`?**
> Same idea, opposite order: `compose` applies right to left (`f(g(x))`), `pipe` left to right. `pipe` reads like a data flow; Redux's `compose` is used to stack enhancers.

**Q: What is point-free style and its downside?**
> Defining functions without naming their arguments (`const slug = pipe(trim, lower)`). Concise, but overused it hurts readability and stack traces.

**Q: Is FP in JS about avoiding all mutation?**
> About containing it: mutate locally inside a function if it is not observable, but do not mutate inputs or shared state. Performance-critical code may mutate deliberately.
