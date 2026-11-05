---
title: Currying and partial application
description: Transform multi-argument functions into chains, implement a generic curry using fn.length, and know when it hurts readability.
minutes: 12
objectives:
  - Distinguish currying from partial application
  - Implement curry(fn) that works for any arity
  - Use placeholders and point-free style judiciously
---

## Explain it like I'm 10

Some functions need several inputs at once. Currying reshapes such a function so it takes one input, then returns a function waiting for the next input, and so on. Partial application is the looser idea of filling in some inputs now and the rest later.

Think of building a sandwich at a counter. Instead of shouting "bread, cheese, tomato" all at once, you say "bread", the worker says "next?", you say "cheese", "next?", "tomato", and the sandwich is done.

Example: add(a, b, c) adds three numbers. Curried, add(1)(2)(3) gives 6. You can also keep add(1) as a reusable "add one to the next two" helper.

**Words to know**
- **Currying**: turning a function of many inputs into a chain of functions taking one input each.
- **Partial application**: fixing some inputs of a function and getting a function for the rest.
- **fn.length**: how many declared inputs a function has, used to know when currying is complete.
- **Placeholder**: a marker meaning "I will fill this input later".
- **Point-free style**: writing functions by combining others without naming their inputs.

## Definitions

* **Partial application**: fix *some* arguments now, get a function for the rest. `bind` does this. `add(1, 2, 3)` → `add1 = partial(add, 1)` → `add1(2, 3)`.
* **Currying**: transform `f(a, b, c)` into `f(a)(b)(c)` — a chain of unary functions. Practical JS currying is usually *auto-currying*: accept any number of arguments per step until arity is satisfied.

```js run
const add3 = (a, b, c) => a + b + c;

// hand-curried
const curried = (a) => (b) => (c) => a + b + c;
console.log(`${curried(1)(2)(3)}`);

// partial via bind / closure
const add1 = add3.bind(null, 1);
console.log(`${add1(2, 3)}`);
```

## Why bother

Currying shines when the first arguments are *configuration* and the last argument is *data*, so you can build specialized functions and pass them to `map`/`filter`:

```js run
const prop = (key) => (obj) => obj[key];
const gt = (min) => (n) => n > min;
const users = [{ name: "ann", age: 30 }, { name: "bo", age: 17 }, { name: "cy", age: 45 }];
console.log(users.filter((u) => gt(18)(u.age)).map(prop("name")));
```

This is the style Redux `connect(mapState)(Component)`, middleware `store => next => action => …`, and Ramda/lodash-fp APIs use.

## Generic curry

Use `fn.length` to know the arity, accumulate arguments until enough have arrived:

```js run
function curry(fn) {
  return function curried(...args) {
    if (args.length >= fn.length) return fn.apply(this, args);
    return (...more) => curried.apply(this, [...args, ...more]);
  };
}
const volume = curry((l, w, h) => l * w * h);
console.log(`${volume(2)(3)(4)} ${volume(2, 3)(4)} ${volume(2)(3, 4)} ${volume(2, 3, 4)}`);
```

Pitfalls: `fn.length` is 0 for rest/default parameters, so pass the arity explicitly for those (`curry(fn, n)`). Also curried functions hide arity from readers — teams often prefer explicit arrow factories.

## Exercise: curry with placeholder

Extend `curry` to support a placeholder `_` so arguments can be skipped and filled later: `f(_, 2)(1)` equals `f(1, 2)`.

```js exercise id=curry-placeholder
const _ = Symbol("placeholder");
function curry(fn) {
  // TODO: support _ placeholders
  return fn;
}
const join = curry((a, b, c) => `${a}-${b}-${c}`);
console.log(join(1)(2)(3));
console.log(join(_, 2)(1)(3));
console.log(join(_, _, 3)(1, 2));
console.log(join(1, _, 3)(2));
```

```text expect id=curry-placeholder
1-2-3
1-2-3
1-2-3
1-2-3
```

```js solution id=curry-placeholder
const _ = Symbol("placeholder");
function curry(fn) {
  const arity = fn.length;
  return function curried(...args) {
    // merge new args into placeholder slots first, then append the rest
    const merge = (held, incoming) => {
      const out = [...held];
      let i = 0;
      for (let k = 0; k < out.length && i < incoming.length; k++) {
        if (out[k] === _) out[k] = incoming[i++];
      }
      return out.concat(incoming.slice(i));
    };
    const done = args.length >= arity && args.slice(0, arity).every((a) => a !== _);
    if (done) return fn(...args.slice(0, arity));
    return (...more) => curried(...merge(args, more));
  };
}
const join = curry((a, b, c) => `${a}-${b}-${c}`);
console.log(join(1)(2)(3));
console.log(join(_, 2)(1)(3));
console.log(join(_, _, 3)(1, 2));
console.log(join(1, _, 3)(2));
```

## Exercise: partial from the right

Implement `partialRight(fn, ...preset)` which fixes the **last** arguments. Use it to build `formatDollars` from a generic `format(value, prefix, decimals)`.

```js exercise id=partial-right
function partialRight(fn, ...preset) {
  // TODO
  return fn;
}
const format = (value, prefix, decimals) => `${prefix}${value.toFixed(decimals)}`;
const formatDollars = partialRight(format, "$", 2);
console.log(formatDollars(3.14159));
console.log(partialRight(format, 0)(7, "#"));
```

```text expect id=partial-right
$3.14
#7
```

```js solution id=partial-right
function partialRight(fn, ...preset) {
  return (...args) => fn(...args, ...preset);
}
const format = (value, prefix, decimals) => `${prefix}${value.toFixed(decimals)}`;
const formatDollars = partialRight(format, "$", 2);
console.log(formatDollars(3.14159));
console.log(partialRight(format, 0)(7, "#"));
```

## Interview check

**Q: Currying vs partial application?**
> Currying converts an n-ary function into nested unary calls (or auto-curried steps). Partial application pre-fills some arguments and returns a function of the remaining ones in one step.

**Q: How does a generic `curry` know when to call the function?**
> Compares accumulated arguments to `fn.length`. Rest/default parameters make `length` unreliable, so accept an explicit arity.

**Q: Where does currying appear in the React/Redux ecosystem?**
> `connect(mapState, mapDispatch)(Component)`, middleware signatures `store => next => action`, reselect/ramda-style utilities, and event handler factories `onChange(field)(event)`.

**Q: Downsides?**
> Harder stack traces and readability, `this` handling complexity, and tiny per-call allocations in hot paths.

**Q: How would you type a curried function in TypeScript?**
> With overloads or a recursive conditional type that peels parameters off `Parameters<F>` — which is why many codebases keep explicit factories instead of a generic `curry`.
