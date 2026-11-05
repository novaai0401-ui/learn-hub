---
title: Design systems at scale
description: Tokens, component APIs, theming, accessibility, versioning and distribution of a design system across many teams and micro-frontends.
minutes: 13
objectives:
  - Structure a design system as tokens, primitives and components
  - Design component APIs (composition, controlled/uncontrolled, polymorphism) with accessibility built in
  - Version, distribute and govern a design system across teams
---

## Explain it like I'm 10

A design system is a shared kit of styles and ready-made components (buttons, dialogs, inputs) that many teams use, so every screen looks and behaves the same. At scale it also needs rules for versioning, accessibility and how teams contribute.

Think of a LEGO set. The bricks come in standard colours and sizes (tokens), and the bigger pieces snap together in known ways (components). Because every builder uses the same bricks, models from different kids fit together. If the factory changes a brick shape, it must warn everyone first and give them an easy way to switch.

Tiny example: normal text must have a contrast ratio of at least 4.5 to 1 against its background. Near-black text on an off-white surface scores about 17 to 1 and passes; a light grey on white scores only about 2.5 to 1 and fails.

Words to know:
- **Design token**: a named design value, like a colour or spacing size.
- **Semantic token**: a token named by purpose ("danger text") rather than raw value ("red 600").
- **Component API**: the props and parts a component offers to developers.
- **Composition**: building components from smaller parts instead of many options.
- **Accessibility (a11y)**: making UI usable by everyone, including keyboard and screen-reader users.
- **Semver**: version numbers that signal breaking changes, features and fixes.
- **Codemod**: a script that updates code automatically to a new API.
- **Contrast ratio**: how different text and background brightness are.

## Layers

```text
design tokens       color.brand.500, space.4, radius.md, font.body  (JSON -> CSS vars / TS)
semantic tokens     color.bg.surface, color.text.danger  (theme-able: light/dark/brand)
primitives          Box, Stack, Text, Icon
components          Button, Select, Dialog, DataTable  (a11y, states, variants)
patterns/templates  forms, empty states, page layouts
```

Tokens are the contract with design (Figma variables → Style Dictionary → CSS custom properties). Semantic tokens let themes swap values without touching components.

## Component API principles

- **Composition over configuration:** `<Dialog><Dialog.Title/>...</Dialog>` instead of 30 props.
- **Controlled and uncontrolled** modes (`value`/`onChange` or `defaultValue`).
- **Accessibility built in:** correct roles, keyboard support and focus management following the WAI-ARIA Authoring Practices; headless libraries (Radix, React Aria) give behaviour without styles.
- **Escape hatches:** `className`/`asChild`/polymorphic `as`, forwarded refs.
- **Stable, typed API;** deprecate before removing.

## Distribution and governance

- Publish as versioned packages with semver and changelogs (Changesets). Breaking changes ship with codemods.
- For micro-frontends: share as a singleton (one runtime copy) or accept per-MFE copies but pin the token CSS globally to avoid visual drift.
- Visual regression tests (Storybook + Chromatic/Playwright screenshots), a11y tests (axe) in CI.
- Contribution model: core team owns primitives; product teams contribute components through RFCs.
- Measure adoption (imports per repo, deprecated usage).

```js run
// Resolve semantic tokens through a theme to CSS variables.
const core = { "blue.600": "#2563eb", "gray.50": "#f9fafb", "gray.900": "#111827", "red.600": "#dc2626" };
const themes = {
  light: { "bg.surface": "gray.50", "text.default": "gray.900", "action.primary": "blue.600", "text.danger": "red.600" },
  dark: { "bg.surface": "gray.900", "text.default": "gray.50", "action.primary": "blue.600", "text.danger": "red.600" },
};
const toCss = theme => Object.entries(themes[theme])
  .map(([k, ref]) => `--${k.replace(".", "-")}: ${core[ref]};`).join(" ");
console.log(":root {", toCss("light"), "}");
console.log("[data-theme=dark] {", toCss("dark"), "}");
```

## Exercise: contrast check

WCAG 2.x requires a contrast ratio of at least 4.5:1 for normal text (AA). Implement relative luminance and contrast ratio, and print the ratio (2 decimals) and `AA`/`fail` for each pair.

```js exercise id=sd-contrast
function luminance(hex) {
  // TODO: sRGB channel c/255 -> c <= 0.04045 ? c/12.92 : ((c+0.055)/1.055)^2.4 ; L = 0.2126R + 0.7152G + 0.0722B
  return 0;
}
function ratio(a, b) {
  // TODO (L1 + 0.05) / (L2 + 0.05) with L1 the lighter
  return 1;
}
for (const [fg, bg] of [["#111827", "#f9fafb"], ["#9ca3af", "#ffffff"], ["#2563eb", "#ffffff"]]) {
  const r = ratio(fg, bg);
  console.log(fg, bg, r.toFixed(2), r >= 4.5 ? "AA" : "fail");
}
```

```text expect id=sd-contrast
#111827 #f9fafb 16.98 AA
#9ca3af #ffffff 2.54 fail
#2563eb #ffffff 5.17 AA
```

```js solution id=sd-contrast
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
for (const [fg, bg] of [["#111827", "#f9fafb"], ["#9ca3af", "#ffffff"], ["#2563eb", "#ffffff"]]) {
  const r = ratio(fg, bg);
  console.log(fg, bg, r.toFixed(2), r >= 4.5 ? "AA" : "fail");
}
```

## Interview check

**Q: Why separate core and semantic tokens?**
> Core tokens are the palette; semantic tokens describe intent (surface, danger). Components use semantic tokens, so themes (dark mode, brands) change mappings without component changes.

**Q: How do you roll out a breaking change in a design system used by 30 teams?**
> Deprecate first with warnings and docs, provide a codemod, ship in a major version with a migration guide, support the previous major for a period, and track adoption.

**Q: Headless vs styled component libraries?**
> Headless (Radix, React Aria) give accessible behaviour and state with no styling, so you own visuals. Styled libraries are faster to adopt but harder to brand. Many design systems wrap headless primitives with their tokens.

**Q: How do you test a design system?**
> Unit tests for behaviour, a11y checks (axe, keyboard tests), visual regression snapshots per story and theme, and type tests for the public API.

**Q: Design system in a micro-frontend world?**
> Treat it as a platform: tokens loaded once globally (CSS variables), components shared as a singleton or versioned per MFE with compatible ranges, and governance so visual drift is caught in visual tests.
