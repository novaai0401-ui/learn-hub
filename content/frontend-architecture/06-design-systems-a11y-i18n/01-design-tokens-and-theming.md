---
title: Design tokens and theming
description: Primitive, semantic and component tokens, the DTCG token format, alias resolution, generating CSS custom properties, and theming (dark mode, brands, density) at runtime without redeploys.
minutes: 15
objectives:
  - Structure tokens in tiers (primitive, semantic, component) and explain why components should only use semantic tokens
  - Resolve token aliases with cycle detection and emit CSS custom properties
  - Implement theming with custom properties, prefers-color-scheme and data attributes
---

## Explain it like I'm 10

Design tokens are named values for colours, spacing, fonts and so on. Instead of typing a colour code everywhere, you use a name like "button background", and themes swap what the names point to.

**Picture it:** a paint box where each pot is labelled by job, not colour: "sky", "grass", "warning". In a night-time picture, you refill the "sky" pot with dark blue. Every drawing that used "sky" changes at once, without redrawing anything.

**Tiny example:** a primitive token `blue.600` is `#1d4ed8`. A semantic token `color.action.primary` points to `blue.600`. A component token `button.primary.bg` points to `color.action.primary`. For dark mode, `color.action.primary` points to `blue.300` instead, and the button follows. These are output as CSS variables, so switching a theme just changes variables at runtime.

**Words to know:**
- **Design token**: a named design value.
- **Primitive token**: a raw value, like a specific blue.
- **Semantic token**: a value by purpose, like "danger text".
- **Component token**: a value for one component.
- **Alias**: a token that points to another token.
- **DTCG format**: the W3C community group's standard token file format.
- **CSS custom property**: a CSS variable like `--color-action-primary`.

## Tokens

Design tokens are named design decisions (colour, spacing, type, radius, motion, elevation) stored as data and compiled into platform outputs (CSS variables, JS objects, iOS/Android resources).

```text
primitive (what exists)      blue.600 = #1d4ed8      space.4 = 16px
   v
semantic (what it means)     color.action.primary = {blue.600}     color.text.default = {gray.900}
   v
component (where it is used) button.primary.bg = {color.action.primary}
```

Components consume **semantic** (or component) tokens, never primitives. Then a dark theme or a second brand only remaps semantic tokens to other primitives; no component changes.

The W3C Design Tokens Community Group (DTCG) format, supported by Style Dictionary 4 and Tokens Studio:

```json
{
  "blue": { "600": { "$type": "color", "$value": "#1d4ed8" } },
  "color": {
    "action": { "primary": { "$type": "color", "$value": "{blue.600}" } }
  }
}
```

## Resolve and emit

```js run
const tokens = {
  "blue.600": "#1d4ed8", "blue.300": "#93c5fd", "gray.900": "#111827", "gray.50": "#f9fafb",
  "color.action.primary": "{blue.600}",
  "color.text.default": "{gray.900}",
  "color.bg.default": "{gray.50}",
  "button.primary.bg": "{color.action.primary}",
};
const darkOverrides = {
  "color.action.primary": "{blue.300}",
  "color.text.default": "{gray.50}",
  "color.bg.default": "{gray.900}",
};
function resolve(all, name, stack = []) {
  if (stack.includes(name)) throw new Error("alias cycle: " + [...stack, name].join(" -> "));
  const v = all[name];
  if (v === undefined) throw new Error("unknown token " + name);
  const m = /^\{(.+)\}$/.exec(v);
  return m ? resolve(all, m[1], [...stack, name]) : v;
}
const cssVar = n => "--" + n.replaceAll(".", "-");
function emit(selector, all, names) {
  const lines = names.map(n => {
    const m = /^\{(.+)\}$/.exec(all[n]);
    // keep aliases as var() references so overriding a semantic token cascades to component tokens
    return `  ${cssVar(n)}: ${m ? `var(${cssVar(m[1])})` : all[n]};`;
  });
  return `${selector} {\n${lines.join("\n")}\n}`;
}
console.log(emit(":root", tokens, Object.keys(tokens)));
console.log(emit('[data-theme="dark"]', { ...tokens, ...darkOverrides }, Object.keys(darkOverrides)));
console.log("resolved button bg (dark):", resolve({ ...tokens, ...darkOverrides }, "button.primary.bg"));
```

Emitting aliases as `var()` references matters: `--button-primary-bg: var(--color-action-primary)` picks up the dark value automatically, because custom properties are resolved at computed-value time on each element.

```js exercise id=resolve
// Implement resolveAll(tokens): return an object with every token resolved to a raw value.
// If a cycle exists, return { error: "cycle: a -> b -> a" } using the first token (in key order)
// that reaches a cycle, listing the path.
function resolveAll(tokens) {
  // TODO
  return {};
}
console.log(resolveAll({ "c.base": "#000", "c.text": "{c.base}", "btn.fg": "{c.text}" }));
console.log(resolveAll({ a: "{b}", b: "{a}", c: "1px" }));
```

```text expect id=resolve
{
  "c.base": "#000",
  "c.text": "#000",
  "btn.fg": "#000"
}
{
  "error": "cycle: a -> b -> a"
}
```

```js solution id=resolve
function resolveAll(tokens) {
  const resolve = (name, stack) => {
    if (stack.includes(name)) throw new Error("cycle: " + [...stack, name].join(" -> "));
    const m = /^\{(.+)\}$/.exec(tokens[name]);
    return m ? resolve(m[1], [...stack, name]) : tokens[name];
  };
  try {
    return Object.fromEntries(Object.keys(tokens).map(k => [k, resolve(k, [])]));
  } catch (e) {
    return { error: e.message };
  }
}
console.log(resolveAll({ "c.base": "#000", "c.text": "{c.base}", "btn.fg": "{c.text}" }));
console.log(resolveAll({ a: "{b}", b: "{a}", c: "1px" }));
```

## Theming at runtime

```css
:root { --color-bg-default: #f9fafb; --color-text-default: #111827; color-scheme: light dark; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { --color-bg-default: #111827; --color-text-default: #f9fafb; }
}
:root[data-theme="dark"] { --color-bg-default: #111827; --color-text-default: #f9fafb; }
[data-brand="partner"] { --color-action-primary: #b91c1c; }      /* brand override on a subtree */
[data-density="compact"] { --space-control-y: 4px; }
body { background: var(--color-bg-default); color: var(--color-text-default); }
```

- Set the theme attribute **before first paint** (a tiny inline script reading the stored preference) to avoid a flash of the wrong theme; with SSR, read a cookie on the server.
- CSS-in-JS runtime theming (a ThemeProvider re-rendering everything) costs CPU on theme change and hydration; custom properties change with zero re-renders. This is one reason many design systems moved to CSS variables with zero-runtime styling (vanilla-extract, CSS Modules, Tailwind with variables, Panda).
- Tokens as CSS variables also cross Shadow DOM boundaries and work in every MFE regardless of framework.

## Interview check

**Q: Why separate primitive and semantic tokens?**
> Primitives describe the palette; semantic tokens describe intent (action, danger, surface). Components using semantic tokens can be re-themed (dark mode, brands, high contrast) by remapping semantics, without touching components or knowing about colours.

**Q: How would you ship dark mode without a flash of incorrect theme?**
> Define theme values as CSS custom properties, respect `prefers-color-scheme` by default, allow an explicit override via a `data-theme` attribute, and set that attribute in an inline script in `<head>` (or server-side from a cookie) before the first paint.

**Q: CSS-in-JS ThemeProvider vs CSS variables for theming?**
> A JS theme context re-renders consumers and adds runtime cost (and complicates React Server Components and streaming); CSS variables are resolved by the browser, change instantly, cascade into Shadow DOM and other frameworks, and need no JS.

**Q: What tool chain would you use for tokens?**
> Source tokens in the DTCG JSON format (often synced from Figma via Tokens Studio or Figma variables), build with Style Dictionary into CSS variables, TS constants and native formats, publish as a versioned package and validate in CI (no unknown aliases, no cycles, contrast checks).

**Q: How do tokens help micro-frontends stay consistent?**
> The shell sets the CSS variables once; every MFE, in any framework and inside Shadow DOM, reads them. A rebrand or theme change ships by updating the token stylesheet rather than redeploying every MFE.
