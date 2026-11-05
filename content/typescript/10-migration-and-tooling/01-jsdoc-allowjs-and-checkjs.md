---
title: JSDoc types, allowJs and checkJs
description: Type-check plain JavaScript with JSDoc annotations, @ts-check, @typedef and @template, and mix JS with TS during a migration.
minutes: 12
objectives:
  - Enable type checking for JavaScript with allowJs, checkJs and // @ts-check
  - Write JSDoc types, typedefs, generics and imports
  - Use @ts-expect-error vs @ts-ignore responsibly
---

## Explain it like I'm 10

You can get TypeScript's checking on plain JavaScript files without renaming them. Special comments, called JSDoc, describe types, and compiler switches let TypeScript read and check JS files. This helps a team move a big project to TypeScript gradually.

Think of adding labels to jars in a pantry before buying new matching jars. The food stays the same; you just start describing it.

Example: a comment saying @param {number} a above a function in a .js file, plus // @ts-check at the top, makes calling it with "5" show an error.

**Words to know**
- **JSDoc**: structured comments that can carry type information.
- **allowJs**: lets TypeScript include JavaScript files.
- **checkJs / @ts-check**: type-check JavaScript files, project-wide or per file.
- **@typedef / @template**: JSDoc tags to name a type / declare a generic.
- **Suppression**: comments like @ts-ignore or @ts-expect-error that silence an error.

## The switches

```json
{
  "compilerOptions": {
    "allowJs": true,       // .js files join the program (imported, emitted, give types to TS callers)
    "checkJs": true,       // report type errors in .js files too
    "noEmit": true,        // with a bundler doing the emit
    "strict": false        // tighten later, see the strategy lesson
  }
}
```

Per file: `// @ts-check` at the top opts one `.js` file in; `// @ts-nocheck` opts one out.

## JSDoc is a type syntax

Everything below is plain JavaScript (it runs here unchanged); with `checkJs`, TS reads the comments as
types.

```javascript run
// @ts-check

/** @typedef {{ id: number, name: string, email?: string }} User */

/**
 * @param {User[]} users
 * @param {(u: User) => boolean} predicate
 * @returns {string[]}
 */
function namesWhere(users, predicate) {
  return users.filter(predicate).map((u) => u.name);
}

/**
 * @template T
 * @param {T[]} items
 * @returns {T | undefined}
 */
function first(items) {
  return items[0];
}

/** @type {User[]} */
const users = [{ id: 1, name: "Ada", email: "a@x" }, { id: 2, name: "Bob" }];
console.log(namesWhere(users, (u) => u.email !== undefined).join(","), first(users)?.name);
// namesWhere(users, 5);  // error TS2345 under checkJs
```

More JSDoc tags:

| Tag | Example |
|---|---|
| import a type | `/** @import { Config } from "./config" */` (TS 5.5) or `/** @type {import("./config").Config} */` |
| cast | `const el = /** @type {HTMLInputElement} */ (document.getElementById("q"));` |
| enum-like | `/** @type {const} */` after an object literal for `as const` |
| satisfies | `/** @satisfies {Record<string, number>} */` |
| overloads | `/** @overload @param {string} x @returns {string} */` |

Libraries like webpack and Svelte ship types written entirely in JSDoc, publishing `.d.ts` generated
with `tsc --declaration --allowJs --emitDeclarationOnly`.

## Suppressions

```typescript
// @ts-expect-error  — legacy API returns string, fixed in JIRA-123
const n: number = legacy();     // errors if the line STOPS being an error: self-cleaning
// @ts-ignore                    — silences forever, even after the bug is fixed
```

Prefer `@ts-expect-error` with a reason; lint with `@typescript-eslint/ban-ts-comment`.

## Exercise: JSDoc-typed reducer in plain JS

Implement `totalsByCategory` in JavaScript. The JSDoc already describes the contract.

```javascript exercise id=jsdoc-totals
// @ts-check
/** @typedef {{ category: string, amount: number }} Expense */

/**
 * @param {Expense[]} expenses
 * @returns {Record<string, number>}
 */
function totalsByCategory(expenses) {
  // TODO
  return {};
}

console.log(totalsByCategory([
  { category: "food", amount: 12 },
  { category: "rent", amount: 900 },
  { category: "food", amount: 8 },
]));
```

```text expect id=jsdoc-totals
{
  "food": 20,
  "rent": 900
}
```

```javascript solution id=jsdoc-totals
// @ts-check
/** @typedef {{ category: string, amount: number }} Expense */

/**
 * @param {Expense[]} expenses
 * @returns {Record<string, number>}
 */
function totalsByCategory(expenses) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const e of expenses) out[e.category] = (out[e.category] ?? 0) + e.amount;
  return out;
}

console.log(totalsByCategory([
  { category: "food", amount: 12 },
  { category: "rent", amount: 900 },
  { category: "food", amount: 8 },
]));
```

## Exercise: convert the JS to TypeScript

Port this JSDoc'd function to TypeScript syntax with a generic and a proper return type. Behaviour
must not change: return the item with the largest `score(item)`, or `undefined` for an empty array.

```typescript exercise id=jsdoc-to-ts
/**
 * @template T
 * @param {T[]} items
 * @param {(item: T) => number} score
 * @returns {T | undefined}
 */
function maxBy(items: any, score: any): any {
  // TODO: replace `any` with T, keep the first item on ties
  return undefined;
}

console.log(maxBy([{ n: "a", s: 2 }, { n: "b", s: 5 }, { n: "c", s: 5 }], (x) => x.s)?.n, maxBy([], () => 0));
```

```text expect id=jsdoc-to-ts
b undefined
```

```typescript solution id=jsdoc-to-ts
function maxBy<T>(items: readonly T[], score: (item: T) => number): T | undefined {
  let best: T | undefined;
  let bestScore = -Infinity;
  for (const item of items) {
    const s = score(item);
    if (s > bestScore) { best = item; bestScore = s; }
  }
  return best;
}

console.log(maxBy([{ n: "a", s: 2 }, { n: "b", s: 5 }, { n: "c", s: 5 }], (x) => x.s)?.n, maxBy([], () => 0));
```

## Interview check

**Q: `allowJs` vs `checkJs`?**
> `allowJs` includes `.js` files in the program so TS can import them and infer their types. `checkJs`
> additionally reports type errors in them. `// @ts-check` enables checking per file.

**Q: Can you get real type safety without `.ts` files?**
> Yes: JSDoc supports typedefs, generics (`@template`), imports, casts, overloads and `@satisfies`.
> The trade-off is verbosity and weaker ergonomics for complex types.

**Q: `@ts-expect-error` vs `@ts-ignore`?**
> `@ts-expect-error` fails the build when the suppressed error disappears, so stale suppressions get
> removed. `@ts-ignore` silently stays forever.

**Q: How do JSDoc-typed libraries ship types?**
> Run `tsc` with `allowJs`, `declaration` and `emitDeclarationOnly` to generate `.d.ts` from the JSDoc.
