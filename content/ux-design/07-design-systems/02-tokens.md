---
title: Design tokens
description: Primitive, semantic and component tiers, the W3C format, and Style Dictionary.
minutes: 14
objectives:
  - Structure tokens in three tiers
  - Generate CSS variables from JSON
  - Theme by remapping semantic tokens
---

## Tiers

Tokens are named design decisions stored as data. Three tiers:

```text
primitive   color.rose.700 = #be123c       what exists
semantic    color.action.primary = {color.rose.700}   what it means
component   button.bg = {color.action.primary}        where it is used
```

Components consume semantic or component tokens, never primitives. Theming then means remapping one tier. The Design
Tokens Community Group format uses `$value` and `$type`, with aliases in curly braces. Its first stable version, 2025.10,
appeared in October 2025; it is a W3C Community Group report, not a W3C Standard. **Style Dictionary** transforms a token source into CSS, iOS and Android outputs.
Figma variables hold the same idea on the design side.

```js run
const tokens = { rose: { 700: "#be123c" }, action: { primary: "{rose.700}" } };
const get = p => p.split(".").reduce((o, k) => o[k], tokens);
const resolve = v => (/^\{.+\}$/.test(v) ? resolve(get(v.slice(1, -1))) : v);
console.log(resolve(get("action.primary")));
```

## Encoding accessibility in tokens

Tokens can carry rules as well as values. Pair roles: `text.on-action` is defined against `color.action.primary`, then a CI step computes contrast for every pair
in every theme and fails the build under 4.5:1. Motion tokens (`motion.duration.short`) can resolve to 0 under reduced motion, and a `size.target.min` token holds 24px.

```json
{
  "color": {
    "action": { "$type": "color", "primary": { "$value": "#be123c" } },
    "text": { "$type": "color", "on-action": { "$value": "#ffffff" } }
  }
}
```

## Exercises

```js exercise id=tokens
// Flatten nested tokens to CSS custom properties, resolving {aliases}. Keep key order.
const t = { color: { rose: { "700": "#be123c" }, primary: "{color.rose.700}" }, space: { md: "16px" } };
function toCss(tree) {
  return [];
}
console.log(toCss(t).join("\n"));
```

```text expect id=tokens
--color-rose-700: #be123c;
--color-primary: #be123c;
--space-md: 16px;
```

```js solution id=tokens
const t = { color: { rose: { "700": "#be123c" }, primary: "{color.rose.700}" }, space: { md: "16px" } };
function toCss(tree) {
  const get = p => p.split(".").reduce((o, k) => o[k], tree);
  const resolve = v => (/^\{.+\}$/.test(v) ? resolve(get(v.slice(1, -1))) : v);
  const out = [];
  const walk = (node, path) => {
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === "object") walk(v, [...path, k]);
      else out.push(`--${[...path, k].join("-")}: ${resolve(v)};`);
    }
  };
  walk(tree, []);
  return out;
}
console.log(toCss(t).join("\n"));
```

Watch out: JavaScript orders integer-like keys first, so in a mixed object "700" would jump ahead. Real tools sort explicitly.

```js exercise id=cycle
// Detect alias cycles: return true if resolving key loops.
const a = { x: "{y}", y: "{x}", z: "#fff" };
function cyclic(key) {
  return false;
}
console.log(cyclic("x"), cyclic("z"));
```

```text expect id=cycle
true false
```

```js solution id=cycle
const a = { x: "{y}", y: "{x}", z: "#fff" };
function cyclic(key) {
  const seen = new Set();
  let v = key;
  while (true) {
    if (seen.has(v)) return true;
    seen.add(v);
    const m = /^\{(.+)\}$/.exec(a[v]);
    if (!m) return false;
    v = m[1];
  }
}
console.log(cyclic("x"), cyclic("z"));
```

## Interview check

**Q: Why three tiers?**

> Primitive gives raw values, semantic gives meaning for theming, component allows local override without breaking the meaning.

**Q: Where do tokens live?**

> In a version-controlled source of truth, synced with Figma, compiled into platforms.

**Q: CSS variables or build-time values?**

> CSS variables for runtime themes; build-time for static outputs and platforms.

**Q: How do you multi-brand?**

> Same semantic names, different mapping per brand, swapped by attribute on the root.

**Q: Common token mistake?**

> Naming by value: `blue-button`. Name by purpose.

