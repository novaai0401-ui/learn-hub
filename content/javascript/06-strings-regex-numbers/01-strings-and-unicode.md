---
title: Strings and Unicode
description: Immutable UTF-16 strings, code units vs code points vs graphemes, template literals and the everyday string methods.
minutes: 12
objectives:
  - Explain why "😀".length is 2
  - Iterate strings by code point and count graphemes
  - Use slice/padStart/replaceAll/tagged templates correctly
---

## Explain it like I'm 10

A string is a piece of text. In JavaScript, text is stored as a row of small units, and most letters use one unit. But some characters, like many emoji, need two units, and some things you see as one symbol are built from several characters stuck together. So "how long is this text" has more than one honest answer.

Think of beads on a string. Most letters are one bead. An emoji might be two beads glued together. A family emoji can be several emojis joined with invisible glue beads.

Example: "cat" has length 3. A single smiley emoji has length 2, because it uses two units. Strings also never change in place; "cat".toUpperCase() makes a new string "CAT".

**Words to know**
- **Unicode**: the worldwide list that gives every character a number.
- **UTF-16 code unit**: the 16-bit pieces JavaScript stores; .length counts these.
- **Code point**: one Unicode character number, which may take two code units.
- **Grapheme**: what a person sees as one character, possibly several code points.
- **Template literal**: text in backticks that can include ${values}.
- **Tagged template**: a function that processes a template literal's pieces.

## Strings are immutable sequences of UTF-16 code units

`length` and indexing count **code units**. Characters outside the Basic Multilingual Plane (emoji, many CJK extensions) take two units (a surrogate pair). Iteration (`for...of`, spread) goes by **code point**. What a user perceives as one character (a **grapheme**, e.g. a flag or a family emoji) may be several code points.

```js run
const s = "a😀";
console.log(`${s.length} ${[...s].length}`);              // 3 2
console.log(`${s.charCodeAt(1).toString(16)} ${s.codePointAt(1).toString(16)}`);
const family = "👨‍👩‍👧";
console.log(`${family.length} ${[...family].length}`);    // 8 code units, 5 code points
const seg = new Intl.Segmenter("en", { granularity: "grapheme" });
console.log([...seg.segment(family)].length);              // 1 grapheme
console.log(`${"café" === "café"} ${"café".normalize() === "café"}`);
```

> Reversing with `s.split("").reverse().join("")` corrupts surrogate pairs. `[...s].reverse().join("")` is better but still breaks combining marks; graphemes need `Intl.Segmenter`.

## Everyday methods

```js run
const path = "/users/42/orders";
console.log(path.slice(1, 6));                  // users — negative indexes allowed
console.log(path.split("/").filter(Boolean));
console.log(`${"7".padStart(3, "0")} ${"ab".repeat(3)} ${"  x ".trim()}|`);
console.log(`${"a-b-c".replaceAll("-", "+")} ${"a-b-c".replace("-", "+")}`);
console.log(`${"Hello".startsWith("He")} ${"Hello".includes("ll")} ${"Hello".at(-1)}`);
```

`substr` is deprecated; `substring` swaps reversed arguments and clamps negatives to 0; prefer `slice`.

## Template literals and tagged templates

A tag function receives the static string parts and the interpolated values separately: the basis of `styled-components`, `graphql` and safe HTML escaping.

```js run
function html(strings, ...values) {
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  return strings.reduce((out, str, i) => out + str + (i < values.length ? esc(values[i]) : ""), "");
}
const name = "<script>";
console.log(html`<p title="${name}">Hi ${name}</p>`);
console.log(String.raw`C:\new\table`);
```

## Exercise: capitalize words and truncate

`titleCase(s)` uppercases the first letter of each space-separated word and lowercases the rest. `truncate(s, n)` returns `s` if it fits, else the first `n - 1` code points plus `…` (count by code point, not code unit).

```js exercise id=title-truncate
function titleCase(s) { /* TODO */ return s; }
function truncate(s, n) { /* TODO */ return s; }
console.log(titleCase("hELLO wide wORLD"));
console.log(truncate("hello world", 6));
console.log(truncate("😀😀😀😀", 3));
console.log(truncate("short", 10));
```

```text expect id=title-truncate
Hello Wide World
hello…
😀😀…
short
```

```js solution id=title-truncate
function titleCase(s) {
  return s.split(" ").map(w => w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w).join(" ");
}
function truncate(s, n) {
  const cps = [...s];
  return cps.length <= n ? s : cps.slice(0, n - 1).join("") + "…";
}
console.log(titleCase("hELLO wide wORLD"));
console.log(truncate("hello world", 6));
console.log(truncate("😀😀😀😀", 3));
console.log(truncate("short", 10));
```

## Exercise: palindrome check

`isPalindrome(s)` ignores case and anything that is not a letter or digit.

```js exercise id=palindrome
function isPalindrome(s) {
  // TODO
  return false;
}
console.log(["A man, a plan, a canal: Panama", "race a car", "", "No 'x' in Nixon"].map(isPalindrome).join(" "));
```

```text expect id=palindrome
true false true true
```

```js solution id=palindrome
function isPalindrome(s) {
  const clean = s.toLowerCase().replace(/[^a-z0-9]/g, "");
  let i = 0, j = clean.length - 1;
  while (i < j) if (clean[i++] !== clean[j--]) return false;
  return true;
}
console.log(["A man, a plan, a canal: Panama", "race a car", "", "No 'x' in Nixon"].map(isPalindrome).join(" "));
```

## Interview check

**Q: Why is `"😀".length === 2`?**
> JS strings are UTF-16; code points above U+FFFF are stored as a surrogate pair of two code units, and `length` counts units. Use `[...s].length` for code points or `Intl.Segmenter` for user-perceived characters.

**Q: Are strings mutable?**
> No. `s[0] = "x"` is silently ignored in sloppy mode and throws `TypeError` in strict mode. Every method returns a new string.

**Q: Fastest way to build a big string?**
> Modern engines optimize `+=` with ropes, so it is fine; `array.join("")` is equally good. The old "always use join" advice is from IE days.

**Q: What is a tagged template used for?**
> Processing interpolations separately from the literal text: escaping (HTML/SQL), i18n, CSS-in-JS, GraphQL documents, `String.raw`.
