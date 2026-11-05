---
title: Function composition and higher-order design
description: Build behaviour from small functions with compose and pipe, use closures for encapsulation, and see how many GoF patterns become plain functions.
minutes: 12
objectives:
  - Implement pipe and compose and explain their order
  - Use currying and partial application to configure functions
  - Map GoF patterns onto their functional equivalents
---

## Explain it like I'm 10

Function composition means building bigger behaviour by joining small functions end to end, where the output of one is the input to the next. Higher-order functions take or return other functions.

**Picture it:** a car wash with stations: soap, rinse, dry. Each station does one thing. Put them in a line and you have a full wash. You can add "wax" without changing the others.

**Tiny example:** trim, then lower-case, then check "not empty". Piping "  Hello " through gives "hello", which passes. Currying means a function like add(2) returns a new function that adds 2 to whatever you give it later.

Many classic patterns, like Strategy or Command, often become just "pass a function" in JavaScript.

**Words to know:**
- **Higher-order function**: a function that takes or returns a function.
- **pipe / compose**: join functions left-to-right / right-to-left.
- **Closure**: a function that remembers variables from where it was made.
- **Currying**: turning a many-argument function into a chain of one-argument functions.
- **Partial application**: fixing some arguments now, the rest later.
- **Validation pipeline**: a chain of checks run in order.

## pipe and compose

`compose(f, g)(x) = f(g(x))` (right to left, as in maths and Redux's `compose` for enhancers).
`pipe(f, g)(x) = g(f(x))` (left to right, as in RxJS `pipe` and the proposed `|>` operator).

```typescript run
const pipe = (...fns: Array<(x: any) => any>) => (x: any) => fns.reduce((acc, f) => f(acc), x);
const compose = (...fns: Array<(x: any) => any>) => (x: any) => fns.reduceRight((acc, f) => f(acc), x);

const trim = (s: string) => s.trim();
const lower = (s: string) => s.toLowerCase();
const slug = (s: string) => s.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const toSlug = pipe(trim, lower, slug);
console.log(toSlug("  Hello, Design Patterns!  "));
console.log(compose(slug, lower, trim)("  Same Result  "));
```

## Currying and partial application

```typescript run
const between = (min: number) => (max: number) => (n: number) => n >= min && n <= max;
const isPercent = between(0)(100);       // configured once, reused
console.log([5, 150, -1, 100].map(isPercent).join());

// Closure as encapsulation: the module/counter pattern without classes
function createCounter(step = 1) {
  let n = 0;                            // truly private
  return { inc: () => (n += step), value: () => n };
}
const c = createCounter(5);
c.inc(); c.inc();
console.log(c.value());
```

## Patterns that become functions

| GoF pattern | Functional form |
|---|---|
| Strategy | pass a function (`sort(compareFn)`) |
| Command | a closure `() => void` plus an `undo` closure |
| Template method | higher-order function taking the varying step |
| Decorator | wrapper function `withRetry(fn)`, `withLogging(fn)` |
| Iterator | generator `function*` |
| Factory | a function returning an object |
| Observer | callback lists, RxJS observables |

Peter Norvig's 1996 talk observed that 16 of the 23 GoF patterns are "invisible or simpler" in
dynamic languages with first-class functions. The intent still matters; name it in code review.

## Exercise: a validation pipeline

Implement `validate(...rules)` returning a function that runs each rule on a value and returns the
list of error messages (empty array when valid). A rule returns `null` or an error string.

```typescript exercise id=validate-pipeline
type Rule = (v: string) => string | null;

function validate(...rules: Rule[]) {
  return (v: string): string[] => []; // TODO
}

const required: Rule = (v) => (v.length ? null : "required");
const minLen = (n: number): Rule => (v) => (v.length >= n ? null : `min ${n}`);
const noSpaces: Rule = (v) => (/\s/.test(v) ? "no spaces" : null);

const checkUsername = validate(required, minLen(3), noSpaces);
console.log(checkUsername(""));
console.log(checkUsername("a b"));
console.log(checkUsername("ada_l").length);
```

```text expect id=validate-pipeline
[
  "required",
  "min 3"
]
[
  "no spaces"
]
0
```

```typescript solution id=validate-pipeline
type Rule = (v: string) => string | null;

function validate(...rules: Rule[]) {
  return (v: string): string[] => rules.map((r) => r(v)).filter((e): e is string => e !== null);
}

const required: Rule = (v) => (v.length ? null : "required");
const minLen = (n: number): Rule => (v) => (v.length >= n ? null : `min ${n}`);
const noSpaces: Rule = (v) => (/\s/.test(v) ? "no spaces" : null);

const checkUsername = validate(required, minLen(3), noSpaces);
console.log(checkUsername(""));
console.log(checkUsername("a b"));
console.log(checkUsername("ada_l").length);
```

## Interview check

**Q: What is the difference between compose and pipe?**
> Both chain unary functions; compose applies right to left (`f(g(x))`), pipe left to right. Redux's
> `compose` is right to left; RxJS `pipe` is left to right.

**Q: Currying versus partial application?**
> Currying turns an n-ary function into a chain of unary functions; partial application fixes some
> arguments and returns a function of the rest. Currying makes partial application trivial.

**Q: How does a closure give you encapsulation?**
> Variables captured by the returned functions are unreachable from outside, giving truly private
> state without classes; this is the module pattern.

**Q: Which GoF patterns become plain functions in TypeScript?**
> Strategy (function argument), Command (closure), Decorator (wrapper function), Template method
> (higher-order function), Iterator (generator), Factory (function returning an object).

**Q: Downsides of heavy point-free composition?**
> Harder stack traces and debugging, weaker type inference across long generic chains, and code that
> only the author can read. Use it where it clarifies data flow.
