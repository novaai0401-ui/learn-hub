---
title: Strict mode and globals
description: What "use strict" changes, how modules and classes opt in automatically, and the globalThis story.
minutes: 8
objectives:
  - List the behavioral changes strict mode introduces
  - Know where strict mode is implicit (modules, classes)
  - Use globalThis correctly across environments
---

## Explain it like I'm 10

JavaScript has a stricter set of rules you can switch on. In strict mode, some silent mistakes become loud errors, which helps you catch bugs early. Modern modules and classes switch it on for you. There is also one shared "global" object that every part of the program can reach.

Think of a classroom with a relaxed substitute versus the regular teacher. With the substitute, a misspelled name on the board just creates a new name nobody meant. The regular teacher stops and says "that name does not exist".

Example: you meant to write total = 5 but typed totl = 5. Normally JavaScript quietly creates a new global called totl. In strict mode it throws an error, so you spot the typo straight away.

**Words to know**
- **Strict mode**: a stricter rule set turned on with "use strict" or automatically in modules and classes.
- **Global object**: the shared object that holds global names (window in browsers, global in Node).
- **globalThis**: one standard name that points at the global object in every environment.
- **Implicit global**: a variable created by accident when you assign to an undeclared name.

## What strict mode changes

`"use strict"` at the top of a file or function opts into stricter semantics. **ES modules and class bodies are always strict** — in modern bundled code you are almost always in strict mode already.

| Sloppy | Strict |
|---|---|
| `undeclared = 1` creates a global | ReferenceError |
| `this` in a plain function call is `globalThis` | `this` is `undefined` |
| Writing to a read-only / non-writable property fails silently | TypeError |
| Duplicate parameter names allowed | SyntaxError |
| `delete variable` ignored | SyntaxError |
| Octal literals `010` | SyntaxError (use `0o10`) |
| `arguments` aliases parameters | `arguments` is a snapshot copy |
| `with` statement allowed | SyntaxError |
| `eval` can leak variables into the caller | eval gets its own scope |

> The runnable cells on this platform are wrapped in a function and are **not** strict by default — add `"use strict";` as the first statement of a cell to opt in.

```js run
function sloppyThis() { return typeof this; }
function strictThis() { "use strict"; return typeof this; }
console.log(`${sloppyThis()} ${strictThis()}`);   // object undefined

function frozenWrite() {
  "use strict";
  const o = Object.freeze({ a: 1 });
  try { o.a = 2; } catch (e) { return e.name; }
  return "no error";
}
console.log(frozenWrite());                         // TypeError
```

## globalThis

Before ES2020 the global object had different names: `window` (browsers), `self` (workers), `global` (Node). `globalThis` works everywhere. Prefer module-scoped state over globals; when you must share (e.g. a singleton across micro-frontends), namespace it: `globalThis.__APP__ ??= {}`.

```js run
globalThis.__demo = { version: 1 };
console.log(globalThis.__demo);
console.log(`${typeof globalThis.setTimeout}`);
delete globalThis.__demo;
```

## Implicit globals — the bug class strict mode kills

```js run
function sloppyLeak() {
  leaked = "oops";                 // typo for `let leaked` → becomes globalThis.leaked
}
sloppyLeak();
console.log(globalThis.leaked);
delete globalThis.leaked;

function strictLeak() {
  "use strict";
  try { leaked2 = "oops"; } catch (e) { return e.name; }
}
console.log(strictLeak());         // ReferenceError
```

## Exercise: detect strict mode

Write `isStrict()` that returns `true` when called from strict code and `false` from sloppy code, using the `this` rule. Then show both results.

```js exercise id=detect-strict
function isStrict() {
  // TODO: use the value of `this` in a plain call
  return false;
}

function sloppyCaller() { return isStrict(); }
function strictCaller() { "use strict"; return (function () { "use strict"; return isStrict(); })(); }
console.log(`${sloppyCaller()} ${strictCaller()}`);
```

```text expect id=detect-strict
false false
```

```js solution id=detect-strict
function isStrict() {
  // Strictness is lexical: it depends on where isStrict is DEFINED, not who calls it.
  // isStrict is defined in sloppy code, so `this` is globalThis in both calls.
  return this === undefined;
}

function sloppyCaller() { return isStrict(); }
function strictCaller() { "use strict"; return (function () { "use strict"; return isStrict(); })(); }
console.log(`${sloppyCaller()} ${strictCaller()}`);
```

The point of this exercise is the surprise: strictness is a property of the **function's own source**, not of the caller. A strict-mode detector must be defined inside the code it is testing: `(function(){ return this === undefined; })()`.

## Interview check

**Q: Is your code strict? How do you know?**
> If it is an ES module (`import`/`export`, `type="module"`, bundler output) or inside a class body, yes. Classic scripts and plain functions need the directive.

**Q: Name three bugs strict mode turns into errors.**
> Implicit globals from typos, silent failed writes to frozen/read-only properties, duplicate parameter names. Also `this` leaking to the global object in detached method calls.

**Q: What is `globalThis` and why was it added?**
> A standard name for the global object across browsers, workers and Node, replacing `window`/`self`/`global` sniffing.

**Q: Can you enable strict mode for part of a file?**
> Yes: per function with the directive as the function's first statement. You cannot disable it inside a strict scope.

**Q: Why does `function f(){ return this }` return `undefined` in a module even with no directive?**
> Modules are strict by default; a plain call passes `undefined` as `this` and strict mode does not substitute the global object.
