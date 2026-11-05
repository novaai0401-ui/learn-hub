---
title: Regular expressions
description: Flags, named groups, lookarounds, matchAll, replace callbacks and the lastIndex trap.
minutes: 13
objectives:
  - Read and write common patterns with character classes, quantifiers and anchors
  - Use named groups, lookarounds and replace callbacks
  - Avoid the stateful /g lastIndex bug and catastrophic backtracking
---

## Explain it like I'm 10

A regular expression is a tiny pattern language for finding and changing text. Instead of searching for one exact word, you describe a shape, like "three digits then a dash", and JavaScript finds every piece of text with that shape.

Think of a cookie cutter for words. You press it over a long sentence and it picks out every part that fits the shape.

Example: the pattern for "one or more digits" finds 12 and 7 in "I have 12 cats and 7 dogs". You can name pieces of a match (year, month) and replace each match using a little function.

Where the picture stops working: a regex with the g flag remembers where it last stopped, so reusing it can skip matches, which cutters never do.

**Words to know**
- **Pattern**: the description of the text shape to match.
- **Flag**: a switch on the pattern, like g (find all), i (ignore case), u (Unicode).
- **Character class / quantifier / anchor**: which characters, how many, and where (start or end).
- **Named group**: a labelled part of a match you can read by name.
- **Lookaround**: a check that what comes before or after matches, without including it.
- **lastIndex**: the position a global regex remembers between searches.

## Flags that matter

| Flag | Meaning |
|---|---|
| `g` | global: find all, makes `exec`/`test` **stateful** via `lastIndex` |
| `i` | case-insensitive |
| `m` | `^`/`$` match at line breaks |
| `s` | `.` matches newlines |
| `u` / `v` | Unicode mode: code points, `\p{...}` property escapes |
| `y` | sticky: match only at `lastIndex` |
| `d` | capture indices (`match.indices`) |

```js run
const date = /(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})/;
const m = "Due 2024-03-15.".match(date);
console.log(`${m.groups.year} ${m.groups.month} ${m.index}`);
console.log("2024-03-15".replace(date, "$<day>/$<month>/$<year>"));

const text = "a1 b22 c333";
console.log(JSON.stringify([...text.matchAll(/([a-z])(\d+)/g)].map(m => [m[1], m[2].length])));
console.log(JSON.stringify("x".match(/\p{Letter}/u)[0]));
```

## Lookarounds

`(?=...)` lookahead, `(?!...)` negative lookahead, `(?<=...)` lookbehind, `(?<!...)` negative lookbehind. They assert without consuming.

```js run
console.log("1234567.891".replace(/\B(?=(\d{3})+(?!\d))/g, ","));    // thousands, but breaks decimals
console.log("price: $30, €40, $5".match(/(?<=\$)\d+/g).join("+"));
const strong = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
console.log(`${strong.test("Passw0rd!")} ${strong.test("password")}`);
```

## The lastIndex trap

A `/g` or `/y` regex remembers where it stopped. Reusing it with `test` alternates results:

```js run
const re = /a/g;
console.log(`${re.test("a")} ${re.test("a")} ${re.test("a")}`);   // true false true
```

Create a new regex per use, drop `g` for `test`, or reset `re.lastIndex = 0`.

> **Catastrophic backtracking (ReDoS)**: nested quantifiers like `/(a+)+$/` on `"aaaa...!"` take exponential time and can freeze the main thread. Avoid nested unbounded quantifiers on user input.

## Replace with a callback

```js run
const camel = s => s.replace(/[-_](\w)/g, (_, c) => c.toUpperCase());
const kebab = s => s.replace(/[A-Z]/g, c => "-" + c.toLowerCase());
console.log(`${camel("background-color_value")} ${kebab("backgroundColor")}`);
```

## Exercise: parse a query string

Write `parseQuery(qs)` returning an object. Strip a leading `?`, split on `&`, decode with `decodeURIComponent` (treat `+` as space), and collect repeated keys into an array. (In a browser you would use `URLSearchParams`; this tests the regex/string skills.)

```js exercise id=parse-query
function parseQuery(qs) {
  // TODO
  return {};
}
console.log(parseQuery("?q=hello+world&tag=js&tag=css&empty=&x=%26"));
```

```text expect id=parse-query
{
  "q": "hello world",
  "tag": [
    "js",
    "css"
  ],
  "empty": "",
  "x": "&"
}
```

```js solution id=parse-query
function parseQuery(qs) {
  const out = {};
  for (const pair of qs.replace(/^\?/, "").split("&")) {
    if (!pair) continue;
    const [rawK, rawV = ""] = pair.split("=");
    const dec = s => decodeURIComponent(s.replace(/\+/g, " "));
    const k = dec(rawK), v = dec(rawV);
    if (k in out) out[k] = [].concat(out[k], v);
    else out[k] = v;
  }
  return out;
}
console.log(parseQuery("?q=hello+world&tag=js&tag=css&empty=&x=%26"));
```

## Exercise: mini template engine

`render(tpl, data)` replaces `{{ path.to.value }}` (whitespace optional) with the value at that dotted path, or an empty string if missing.

```js exercise id=mini-template
function render(tpl, data) {
  // TODO
  return tpl;
}
console.log(render("Hi {{name}}, you have {{ stats.unread }} new ({{missing.x}})", { name: "Ada", stats: { unread: 3 } }));
```

```text expect id=mini-template
Hi Ada, you have 3 new ()
```

```js solution id=mini-template
function render(tpl, data) {
  return tpl.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, path) => {
    const v = path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), data);
    return v == null ? "" : String(v);
  });
}
console.log(render("Hi {{name}}, you have {{ stats.unread }} new ({{missing.x}})", { name: "Ada", stats: { unread: 3 } }));
```

## Interview check

**Q: Why does `re.test()` return alternating results?**
> With `g` or `y`, `test`/`exec` start from `re.lastIndex` and update it. After a match, the next search starts past the end and fails, resetting to 0.

**Q: `match` vs `matchAll` vs `exec`?**
> `match` without `g` returns the first match with groups; with `g` returns only the strings. `matchAll` (requires `g`) returns an iterator of full match objects with groups. `exec` is the low-level stateful loop.

**Q: What is ReDoS?**
> Regular-expression denial of service: patterns with ambiguous nested quantifiers backtrack exponentially on crafted input, blocking the single JS thread. Fix by rewriting the pattern, bounding input length, or using a linear-time engine (RE2) server-side.

**Q: What does the `u` flag change?**
> The pattern is treated as code points (`.` matches a whole emoji), enables `\p{...}` and `\u{...}`, and makes invalid escapes errors.
