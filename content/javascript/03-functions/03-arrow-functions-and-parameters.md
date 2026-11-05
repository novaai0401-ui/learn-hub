---
title: Arrow functions, parameters and arguments
description: What arrows lack (this, arguments, prototype, new), default and rest parameters, and arity.
minutes: 10
objectives:
  - List the four things arrow functions do not have
  - Use default, rest and destructured parameters idiomatically
  - Explain function.length and the arguments object
---

## Explain it like I'm 10

Arrow functions are a shorter way to write a function, but they are not just shorter: they skip some features ordinary functions have, most importantly their own this. The lesson also covers the inputs a function receives, called parameters, including default values and "collect the rest" lists.

Think of a helper who always uses whatever is already on the table rather than bringing their own tools. An arrow function uses the this of the code around it.

Example: a function makeTea(cups = 1) uses 1 if you do not say how many. A function sum(...nums) collects any number of inputs, so sum(2, 3, 4) sees the list 2, 3, 4 and returns 9.

**Words to know**
- **Arrow function**: a compact function written with =>; it has no own this, arguments, prototype, and cannot be used with new.
- **Parameter**: a named input slot in a function's definition.
- **Default parameter**: a value used when the caller leaves an input out.
- **Rest parameter**: ...name, which collects remaining inputs into a list.
- **Arity**: how many inputs a function expects (function.length).
- **arguments**: an old list-like object holding all inputs to a normal function.

## Arrows are not just shorter

An arrow function has **no own**: `this`, `arguments`, `super`, `new.target`. It cannot be a constructor (`new` throws) and has no `prototype` property. Everything it "has" comes lexically from the enclosing function.

```js run
const arrow = () => {};
function regular() {}
console.log(`${arrow.prototype} ${typeof regular.prototype}`);     // undefined object
try { new arrow(); } catch (e) { console.log(`${e.name}: ${e.message}`); }

function outer() {
  const inner = () => arguments[0];          // arguments of outer
  return inner("ignored");
}
console.log(outer("from outer"));
```

Where arrows are wrong: object methods that need `this` (`{ get() { return this.x } }` — use method shorthand), prototype methods, event handlers that use `this` as the element, and generator functions (no arrow generators exist).

## Returning an object literal

`() => { a: 1 }` is a function with a *label* and returns `undefined`. Wrap in parentheses: `() => ({ a: 1 })`.

## Parameters

```js run
function connect({ host = "localhost", port = 80, ...rest } = {}, ...tags) {
  return `${host}:${port} rest=${JSON.stringify(rest)} tags=${tags.join(",")}`;
}
console.log(connect());                                           // defaults from the = {} fallback
console.log(connect({ port: 443, tls: true }, "a", "b"));

// Defaults are evaluated at call time, left to right, and can reference earlier params
function range(start, end = start + 10) { return `${start}..${end}`; }
console.log(`${range(5)} ${range(5, 6)}`);

// Default applies for undefined only, not null
const f = (x = "dflt") => x;
console.log(`${f(undefined)} ${f(null)} ${f(0)}`);                 // dflt null 0
```

## Arity: function.length

`length` counts parameters **before** the first default or rest parameter. Libraries (currying, Express middleware detection — `(err, req, res, next)` has length 4) rely on it.

```js run
console.log(`${((a, b) => 0).length} ${((a, b = 1, c) => 0).length} ${((...r) => 0).length} ${(({ a }, b) => 0).length}`);
```

## arguments (legacy)

`arguments` is an array-like object available in non-arrow functions. In sloppy mode with simple parameters it is *linked* to the named parameters (changing one changes the other); strict mode or any default/rest/destructured parameter breaks the link. Use rest parameters instead.

## Exercise: variadic with arrows

Write `sum` as an arrow that accepts any number of numbers and a `mean` arrow that reuses `sum`. `mean()` of nothing returns `0`.

```js exercise id=rest-arrows
const sum = () => 0;    // TODO
const mean = () => 0;   // TODO
console.log(`${sum(1, 2, 3)} ${sum()} ${mean(2, 4, 9)} ${mean()}`);
```

```text expect id=rest-arrows
6 0 5 0
```

```js solution id=rest-arrows
const sum = (...nums) => nums.reduce((a, b) => a + b, 0);
const mean = (...nums) => (nums.length ? sum(...nums) / nums.length : 0);
console.log(`${sum(1, 2, 3)} ${sum()} ${mean(2, 4, 9)} ${mean()}`);
```

## Exercise: required parameter

Default parameter expressions run only when the argument is missing — use that to implement a `required(name)` helper that throws `Missing parameter: <name>`.

```js exercise id=required-param
function required(name) {
  // TODO: throw an Error with message `Missing parameter: ${name}`
}
function createUser(name = required("name"), role = "viewer") {
  return `${name}/${role}`;
}
console.log(createUser("ana"));
try { createUser(); } catch (e) { console.log(e.message); }
```

```text expect id=required-param
ana/viewer
Missing parameter: name
```

```js solution id=required-param
function required(name) {
  throw new Error(`Missing parameter: ${name}`);
}
function createUser(name = required("name"), role = "viewer") {
  return `${name}/${role}`;
}
console.log(createUser("ana"));
try { createUser(); } catch (e) { console.log(e.message); }
```

## Interview check

**Q: When should you NOT use an arrow function?**
> Object/prototype methods needing dynamic `this`, constructors, generators, and DOM handlers that rely on `this === element`.

**Q: Do arrow functions have `arguments`?**
> No — they see the enclosing non-arrow function's `arguments`. Use rest parameters.

**Q: What does `fn.length` report?**
> The number of declared parameters before the first default/rest parameter. Used by currying utilities and by Express to detect error middleware.

**Q: Why `() => ({})` and not `() => {}`?**
> Braces start a block body; the object literal must be parenthesized to be parsed as an expression.

**Q: Are default parameters evaluated once or per call?**
> Per call, lazily, only when the argument is `undefined`. So `(x = []) => x` yields a fresh array each call — unlike Python.
