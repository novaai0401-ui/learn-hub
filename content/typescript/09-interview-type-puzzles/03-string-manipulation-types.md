---
title: String manipulation types
description: Trim, Split, Join, Replace, KebabCase and typed string formatters, each paired with a runtime function.
minutes: 13
objectives:
  - Parse and rebuild strings with recursive template literal types
  - Write Split/Join/Replace and case converters
  - Keep runtime implementations consistent with the type-level ones
---

## Explain it like I'm 10

Puzzles that edit text at the type level: trim spaces, split on a character, join pieces, replace parts, and convert "helloWorld" into "hello-world". Each one is paired with the real runtime function so the type and the code match.

Think of a word game where you can only peel one letter off the front at a time and decide what to do with it. Repeat until the word is done.

Example: Trim<"  hi  "> is "hi". Split<"a,b", ","> is ["a", "b"]. KebabCase<"helloWorld"> is "hello-world".

**Words to know**
- **Template literal type**: a string type built with backticks and placeholders.
- **infer**: captures a part of the string while matching.
- **Recursion**: the type calling itself on the rest of the string.
- **Kebab case**: words in lowercase joined by dashes.

## Trim, Split, Join

```typescript run
type Ws = " " | "\n" | "\t";
type TrimLeft<S extends string> = S extends `${Ws}${infer R}` ? TrimLeft<R> : S;
type TrimRight<S extends string> = S extends `${infer R}${Ws}` ? TrimRight<R> : S;
type Trim<S extends string> = TrimLeft<TrimRight<S>>;

type Split<S extends string, D extends string> =
  S extends `${infer H}${D}${infer T}` ? [H, ...Split<T, D>] : [S];

type Join<T extends readonly string[], D extends string> =
  T extends [infer H extends string] ? H
  : T extends [infer H extends string, ...infer R extends string[]] ? `${H}${D}${Join<R, D>}`
  : "";

type A = Trim<"  hi  ">;               // "hi"
type B = Split<"a,b,c", ",">;          // ["a", "b", "c"]
type C = Join<["x", "y"], "-">;        // "x-y"

function split<S extends string, D extends string>(s: S, d: D): Split<S, D> {
  return s.split(d) as Split<S, D>;
}
const parts = split("2024-01-15", "-");   // ["2024", "01", "15"] at the type level
const year: "2024" = parts[0];
console.log(year, parts.length);
```

`infer H extends string` (TS 4.7) constrains the inferred type in place, avoiding a nested conditional.

## Replace and case conversion

```typescript
type Replace<S extends string, From extends string, To extends string> =
  From extends "" ? S : S extends `${infer L}${From}${infer R}` ? `${L}${To}${R}` : S;
type ReplaceAll<S extends string, From extends string, To extends string> =
  From extends "" ? S : S extends `${infer L}${From}${infer R}` ? `${L}${To}${ReplaceAll<R, From, To>}` : S;

type KebabCase<S extends string> =
  S extends `${infer H}${infer T}`
    ? T extends Uncapitalize<T> ? `${Uncapitalize<H>}${KebabCase<T>}` : `${Uncapitalize<H>}-${KebabCase<T>}`
    : S;
type K = KebabCase<"backgroundColor">;   // "background-color"
```

## Exercise: kebab-case CSS from a style object

Implement `toKebab` and `toCss` so the runtime matches `KebabCase`.

```typescript exercise id=kebab-css
type KebabCase<S extends string> =
  S extends `${infer H}${infer T}`
    ? T extends Uncapitalize<T> ? `${Uncapitalize<H>}${KebabCase<T>}` : `${Uncapitalize<H>}-${KebabCase<T>}`
    : S;

function toKebab<S extends string>(s: S): KebabCase<S> {
  // TODO
  return s as KebabCase<S>;
}

function toCss(style: Record<string, string | number>): string {
  // TODO: "prop: value;" joined by " ", using toKebab
  return "";
}

console.log(toKebab("backgroundColor"), toKebab("zIndex"), toKebab("color"));
console.log(toCss({ fontSize: "12px", marginTop: 4, color: "red" }));
```

```text expect id=kebab-css
background-color z-index color
font-size: 12px; margin-top: 4; color: red;
```

```typescript solution id=kebab-css
type KebabCase<S extends string> =
  S extends `${infer H}${infer T}`
    ? T extends Uncapitalize<T> ? `${Uncapitalize<H>}${KebabCase<T>}` : `${Uncapitalize<H>}-${KebabCase<T>}`
    : S;

function toKebab<S extends string>(s: S): KebabCase<S> {
  return s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`) as KebabCase<S>;
}

function toCss(style: Record<string, string | number>): string {
  return Object.entries(style).map(([k, v]) => `${toKebab(k)}: ${v};`).join(" ");
}

console.log(toKebab("backgroundColor"), toKebab("zIndex"), toKebab("color"));
console.log(toCss({ fontSize: "12px", marginTop: 4, color: "red" }));
```

## Exercise: typed format strings

`format("Hello {name}, you are {age}", values)` requires exactly the placeholders as keys.
Implement the runtime replacement.

```typescript exercise id=format-placeholders
type Placeholders<S extends string> =
  S extends `${string}{${infer K}}${infer Rest}` ? K | Placeholders<Rest> : never;

function format<S extends string>(template: S, values: Record<Placeholders<S>, string | number>): string {
  // TODO: replace each {key}
  return template;
}

console.log(format("Hello {name}, you are {age}", { name: "Ada", age: 36 }));
// format("Hi {name}", { nme: "x" }); // error: 'nme' does not exist; 'name' is missing
console.log(format("{a}+{a}={b}", { a: 1, b: 2 }));
```

```text expect id=format-placeholders
Hello Ada, you are 36
1+1=2
```

```typescript solution id=format-placeholders
type Placeholders<S extends string> =
  S extends `${string}{${infer K}}${infer Rest}` ? K | Placeholders<Rest> : never;

function format<S extends string>(template: S, values: Record<Placeholders<S>, string | number>): string {
  const v = values as Record<string, string | number>;
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k]));
}

console.log(format("Hello {name}, you are {age}", { name: "Ada", age: 36 }));
console.log(format("{a}+{a}={b}", { a: 1, b: 2 }));
```

## Interview check

**Q: How does `S extends \`${infer H}${infer T}\`` split a string?**
> The first `infer` before another placeholder matches exactly **one character**; the last one takes the
> rest. With a literal delimiter between them, `H` matches up to the first occurrence of the delimiter.

**Q: Implement `Trim`.**
> Recursively strip a whitespace union from the left (`${Ws}${infer R}`) and the right
> (`${infer R}${Ws}`).

**Q: Why guard `From extends ""` in `Replace`?**
> An empty pattern always matches, causing infinite or nonsensical recursion; return `S` unchanged.

**Q: Are these types useful in production?**
> In moderation: route params, i18n keys, event names, CSS-in-JS keys. Over-engineered string types
> slow the checker and produce unreadable errors; prefer them at library boundaries.
