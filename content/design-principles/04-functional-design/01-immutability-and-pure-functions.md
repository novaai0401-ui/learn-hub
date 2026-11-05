---
title: Immutability and pure functions
description: Pure functions and immutable data make code predictable, cacheable and trivially testable, and they are what React and Redux rely on.
minutes: 13
objectives:
  - Define purity and referential transparency
  - Update nested data immutably and explain structural sharing
  - Know the limits of readonly, Object.freeze and const
---

## Explain it like I'm 10

A pure function always gives the same answer for the same inputs and changes nothing outside itself. Immutable data is never changed in place; you make a new copy with the change instead.

**Picture it:** a calculator: 2 plus 3 is 5 every time, and pressing it does not change your homework. Immutability is like a photo album where, instead of drawing on an old photo, you print a new edited copy and keep the original.

**Tiny example:** a todo list [buy milk]. Adding "walk dog" by pushing into the same list changes it for everyone holding it. Making a new list [buy milk, walk dog] leaves the old one intact, so React can spot the change just by comparing "same list or new list?".

**Words to know:**
- **Pure function**: same input gives same output, with no side effects.
- **Side effect**: changing something outside, like a variable, file or screen.
- **Immutability**: never modifying existing data.
- **Reducer**: a pure function that takes state and an action and returns new state, used by Redux.
- **Reference equality**: checking if two values are the very same object.
- **Memoisation**: caching a pure function's results.

## Pure functions

A function is **pure** if (1) the same inputs always give the same output and (2) it has no
observable side effects (no mutation of arguments or globals, no I/O, no reading the clock or
`Math.random`). A pure call is **referentially transparent**: you can replace it with its result.

```typescript run
let calls = 0;
const impureAdd = (a: number) => { calls++; return a + calls; };  // depends on hidden state
const pureAdd = (a: number, b: number) => a + b;

console.log(impureAdd(1), impureAdd(1));   // different results for the same input
console.log(pureAdd(1, 2), pureAdd(1, 2));

// Purity enables memoisation
function memo<A extends string | number, R>(fn: (a: A) => R) {
  const cache = new Map<A, R>();
  return (a: A) => { if (!cache.has(a)) cache.set(a, fn(a)); return cache.get(a)!; };
}
let work = 0;
const square = memo((n: number) => { work++; return n * n; });
console.log(square(9), square(9), "computed", work, "time(s)");
```

Why it matters: pure code is testable without mocks, safe to cache (`useMemo`, `reselect`), safe to
run in parallel or retry, and easy to reason about. React requires components and reducers to be
pure with respect to props and state; Strict Mode in development double-invokes component bodies and
reducers (React 18+) to surface impurity.

## Immutability

```typescript run
const state = { user: { name: "Ada", tags: ["admin"] }, theme: "dark" };

// Mutation: every holder of `state` sees the change; React/Redux see the same reference and skip work
const mutated = state; mutated.theme = "light";
console.log(state.theme);

// Immutable update with spread: copy the path you change, share the rest (structural sharing)
const s0 = { user: { name: "Ada", tags: ["admin"] }, theme: "dark" };
const s1 = { ...s0, user: { ...s0.user, tags: [...s0.user.tags, "editor"] } };
console.log(s0.user.tags.length, s1.user.tags.length);
console.log("user copied:", s0.user !== s1.user, "theme shared:", s0.theme === s1.theme);

// Shallow freeze: nested objects stay mutable
const frozen = Object.freeze({ a: 1, inner: { b: 2 } });
try { (frozen as any).a = 99; } catch { console.log("TypeError in strict mode"); } // ignored in sloppy mode
frozen.inner.b = 3;                // allowed: freeze is shallow
console.log(frozen.a, frozen.inner.b);

// structuredClone deep-copies (functions and class prototypes are not preserved)
const deep = structuredClone(s1);
console.log(deep.user !== s1.user, deep.user.tags.join());
```

| Tool | Guarantees |
|---|---|
| `const` | the *binding* is not reassigned; the object is still mutable |
| `readonly`, `ReadonlyArray<T>`, `as const` | compile-time only, erased |
| `Object.freeze` | runtime, **shallow** |
| Immer (`produce`) | write "mutating" code against a draft, get a new structurally-shared object (Redux Toolkit uses it) |

## Exercise: immutable todo reducer

Write a pure `reducer(state, action)` handling `add` (append `{ id, text, done: false }`) and
`toggle` (flip `done` by id). Never mutate the input; the check prints whether the original changed.

```typescript exercise id=pure-reducer
type Todo = { id: number; text: string; done: boolean };
type Action = { type: "add"; id: number; text: string } | { type: "toggle"; id: number };

function reducer(state: Todo[], action: Action): Todo[] {
  // TODO: return new arrays/objects; do not mutate
  return state;
}

const s0: Todo[] = [{ id: 1, text: "write", done: false }];
const s1 = reducer(s0, { type: "add", id: 2, text: "test" });
const s2 = reducer(s1, { type: "toggle", id: 1 });
console.log(s0.length, s1.length, s2[0].done, s0[0].done);
console.log(s1 !== s0, s2[1] === s1[1]);
```

```text expect id=pure-reducer
1 2 true false
true true
```

```typescript solution id=pure-reducer
type Todo = { id: number; text: string; done: boolean };
type Action = { type: "add"; id: number; text: string } | { type: "toggle"; id: number };

function reducer(state: Todo[], action: Action): Todo[] {
  switch (action.type) {
    case "add": return [...state, { id: action.id, text: action.text, done: false }];
    case "toggle": return state.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t));
  }
}

const s0: Todo[] = [{ id: 1, text: "write", done: false }];
const s1 = reducer(s0, { type: "add", id: 2, text: "test" });
const s2 = reducer(s1, { type: "toggle", id: 1 });
console.log(s0.length, s1.length, s2[0].done, s0[0].done);
console.log(s1 !== s0, s2[1] === s1[1]);
```

## Interview check

**Q: What makes a function pure?**
> Deterministic output for the same input and no observable side effects: no mutation of inputs or
> shared state, no I/O, no hidden reads of time or randomness.

**Q: Why does React need immutable updates?**
> React and memoisation (`React.memo`, `useMemo`, selectors) detect changes by reference (`Object.is`).
> Mutating in place keeps the same reference, so updates are skipped or appear stale.

**Q: Is `const` immutability?**
> No. `const` prevents rebinding the variable; the referenced object can still be mutated.

**Q: What is structural sharing?**
> An immutable update copies only the path from the root to the changed node and reuses every
> untouched subtree, so updates are cheap and unchanged parts keep their references.

**Q: Why does React Strict Mode call components twice in development?**
> To expose impure render logic and reducers: if a double call produces a different result or a
> visible side effect, the code depends on something it should not.
