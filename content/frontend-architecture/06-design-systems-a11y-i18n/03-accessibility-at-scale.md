---
title: Accessibility at scale
description: WCAG 2.2 and legal drivers, building accessibility into the design system, automated checks in CI and their limits, contrast maths, and an accessibility programme across many teams.
minutes: 16
objectives:
  - Name the standards and legal drivers (WCAG 2.2 AA, EAA, ADA, Section 508) and what AA demands
  - Push accessibility into the design system and tokens so teams get it by default
  - Compute WCAG contrast ratios and lint a component tree for common failures
  - Explain what automated tools catch and what needs manual and assistive-technology testing
---

## Explain it like I'm 10

Accessibility means everyone can use a site, including people who use screen readers, keyboards only, or need high contrast. At a big company, the trick is to build it into shared components and checks, not leave it to each team.

**Picture it:** a school building. It is far easier to include ramps, wide doors and clear signs in the plans than to add them to every classroom later. If the shared door design is accessible, every classroom gets it for free.

**Tiny example:** grey text #767676 on white has a contrast ratio of about 4.54 to 1, just meeting the normal-text minimum. A lighter grey like #999 is only about 2.8 to 1 and fails. An automated check in CI flags it, but tools catch only some problems; a person still needs to test with a keyboard and screen reader.

**Words to know:**
- **Accessibility (a11y)**: usability for people with disabilities.
- **WCAG 2.2**: the Web Content Accessibility Guidelines.
- **AA level**: the common legal target in WCAG.
- **Screen reader**: software that reads the page aloud.
- **Contrast ratio**: brightness difference between text and background.
- **ARIA**: attributes that describe roles and states to assistive tech.
- **Automated check**: a tool like axe that finds some issues.

## Standards and drivers

- **WCAG 2.2** (W3C Recommendation, October 2023) at **level AA** is the usual target. It added criteria such as Focus Not Obscured (2.4.11), Target Size Minimum of 24 by 24 CSS px (2.5.8), Dragging Movements (2.5.7), Accessible Authentication (3.3.8) and Redundant Entry (3.3.7), and removed 4.1.1 Parsing.
- **Law**: the European Accessibility Act applies to many consumer products and services from 28 June 2025 (via EN 301 549, which references WCAG); ADA lawsuits in the US; Section 508 for US federal procurement.
- **POUR**: perceivable, operable, understandable, robust.

## Accessibility through the platform

At scale you cannot rely on every engineer knowing ARIA. Make the accessible path the default:

1. **Design system components are accessible by construction**: semantic elements, focus management, keyboard support, ARIA patterns from the APG (ARIA Authoring Practices Guide), built on headless primitives.
2. **Tokens enforce contrast**: semantic colour pairs (text on surface) are validated in the token build.
3. **Lint**: `eslint-plugin-jsx-a11y` in every repo.
4. **Automated checks in CI**: axe-core through Storybook's a11y addon, `@axe-core/playwright` in e2e, Lighthouse CI.
5. **Manual testing** on critical journeys with keyboard only, screen readers (NVDA + Firefox/Chrome, JAWS, VoiceOver on macOS and iOS, TalkBack), 200 to 400 percent zoom and reduced motion.
6. **Ownership**: an accessibility champion per team, an audit cadence, and accessibility bugs triaged with the same severity scale as functional bugs.

Automated tools find only a minority of WCAG issues (commonly quoted at roughly 30 to 40 percent): they can detect a missing `alt` but not whether the alt text is meaningful, or whether focus order makes sense.

## Contrast maths

WCAG contrast ratio is `(L1 + 0.05) / (L2 + 0.05)` with relative luminance `L = 0.2126 R + 0.7152 G + 0.0722 B` on linearised sRGB channels. AA requires 4.5:1 for normal text, 3:1 for large text (18pt, or 14pt bold) and for UI component boundaries and graphics (1.4.11).

```js run
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const pairs = [
  ["text.default on bg", "#111827", "#ffffff"],
  ["text.muted on bg", "#9ca3af", "#ffffff"],
  ["link on bg", "#1d4ed8", "#ffffff"],
  ["placeholder on bg", "#767676", "#ffffff"],
];
for (const [name, fg, bg] of pairs) {
  const r = contrast(fg, bg);
  console.log(`${name.padEnd(20)} ${r.toFixed(2)}:1  ${r >= 4.5 ? "AA" : r >= 3 ? "AA large only" : "FAIL"}`);
}
```

(The WCAG 2.x document lists 0.03928 as the threshold, a legacy typo; with 8-bit values both thresholds give the same result. WCAG 3's proposed APCA model is different and not yet a standard.)

```js exercise id=contrast
// Implement validatePairs(tokens, pairs): pairs are [fgToken, bgToken, "normal" | "large"].
// Return the list of failures as "<fg> on <bg> <ratio>" with ratio to 2 decimals, using AA
// thresholds (normal 4.5, large 3). The luminance/contrast helpers are provided.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
function validatePairs(tokens, pairs) {
  // TODO
  return [];
}
const tokens = { white: "#ffffff", black: "#000000", grey: "#777777", greyDark: "#767676" };
console.log(validatePairs(tokens, [["black", "white", "normal"], ["grey", "white", "normal"], ["grey", "white", "large"], ["greyDark", "white", "normal"]]));
```

```text expect id=contrast
[
  "grey on white 4.48"
]
```

```js solution id=contrast
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
function validatePairs(tokens, pairs) {
  const min = { normal: 4.5, large: 3 };
  return pairs
    .map(([fg, bg, size]) => [fg, bg, contrast(tokens[fg], tokens[bg]), min[size]])
    .filter(([, , r, m]) => r < m)
    .map(([fg, bg, r]) => `${fg} on ${bg} ${r.toFixed(2)}`);
}
const tokens = { white: "#ffffff", black: "#000000", grey: "#777777", greyDark: "#767676" };
console.log(validatePairs(tokens, [["black", "white", "normal"], ["grey", "white", "normal"], ["grey", "white", "large"], ["greyDark", "white", "normal"]]));
```

## Linting a tree

axe-core walks the DOM and evaluates rules. The same idea over a JSON tree:

```js run
const tree = { tag: "main", children: [
  { tag: "img", attrs: { src: "hero.jpg" } },
  { tag: "img", attrs: { src: "divider.png", alt: "" } },               // decorative: OK
  { tag: "button", children: [{ tag: "svg" }] },                         // icon-only, no name
  { tag: "button", attrs: { "aria-label": "Close" }, children: [{ tag: "svg" }] },
  { tag: "div", attrs: { onClick: true }, text: "Buy" },                 // clickable div
  { tag: "input", attrs: { id: "email" } },                              // no label
  { tag: "label", attrs: { for: "email2" }, text: "Name" }, { tag: "input", attrs: { id: "email2" } },
] };
const labelled = new Set();
(function collect(n) { if (n.tag === "label" && n.attrs?.for) labelled.add(n.attrs.for); (n.children ?? []).forEach(collect); })(tree);
const text = n => (n.text ?? "") + (n.children ?? []).map(text).join("");
const issues = [];
(function walk(n, path) {
  const a = n.attrs ?? {};
  if (n.tag === "img" && a.alt === undefined) issues.push(`${path}: image-alt (missing alt; use alt="" if decorative)`);
  if (n.tag === "button" && !text(n).trim() && !a["aria-label"] && !a["aria-labelledby"]) issues.push(`${path}: button-name`);
  if (["div", "span"].includes(n.tag) && a.onClick && !a.role) issues.push(`${path}: clickable ${n.tag} (use <button>)`);
  if (n.tag === "input" && !labelled.has(a.id) && !a["aria-label"]) issues.push(`${path}: label`);
  (n.children ?? []).forEach((c, i) => walk(c, `${path}>${c.tag}[${i}]`));
})(tree, "main");
issues.forEach(i => console.log(i));
```

## Interview check

**Q: How do you make accessibility scale across 20 teams?**
> Put it in the platform: an accessible-by-construction design system on headless primitives, contrast-validated tokens, jsx-a11y lint, axe checks in Storybook and Playwright in CI, manual keyboard and screen reader testing of critical journeys, champions per team, and accessibility defects triaged like any other severity.

**Q: What can automated accessibility testing not catch?**
> Whether alt text or labels are meaningful, logical focus order, keyboard traps in custom widgets, whether announcements make sense in a screen reader, cognitive clarity, and many dynamic-content issues. Automated tools catch a minority of issues; manual and assistive-technology testing is required.

**Q: What does WCAG 2.2 add that affects component libraries?**
> Focus Not Obscured (sticky headers must not cover the focused element), Target Size Minimum (24 by 24 CSS px or spacing), Dragging Movements (provide a non-drag alternative), Accessible Authentication (no cognitive tests like transcribing codes without alternatives) and Redundant Entry.

**Q: When should you use ARIA?**
> When no native element provides the semantics. The first rule of ARIA is to prefer native HTML (`<button>`, `<dialog>`, `<details>`, labels). ARIA changes semantics only, not behaviour: an element with `role="button"` still needs focusability and keyboard handling.

**Q: What contrast ratios does AA require?**
> 4.5:1 for normal text, 3:1 for large text (18pt or 14pt bold), and 3:1 for UI component boundaries, focus indicators and meaningful graphics.
