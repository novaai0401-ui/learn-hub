---
title: Owning a design system across teams
description: Operating models, versioning and deprecation, contribution, adoption metrics, and how to answer design-system leadership questions.
minutes: 13
objectives:
  - Compare centralized, federated and hybrid design-system models
  - Apply semver to component API changes and plan deprecations
  - Measure adoption without forcing it
---

## Operating models

| Model | How it works | Fails when |
|---|---|---|
| **Centralized** | a dedicated team builds and owns everything | it becomes a bottleneck, and product teams fork or build around it |
| **Federated** | product teams contribute; a small core governs | nobody owns quality; components drift |
| **Hybrid** (most common at scale) | core team owns foundations (tokens, primitives, a11y, release); teams contribute composites through a defined process | the contribution bar is unclear |

A lead's answer: "I treat the design system as a **product** with internal customers: a roadmap, office hours, a changelog, an intake process and adoption metrics."

## Versioning and breaking changes

- **Semver for component APIs.** Removing or renaming a prop, adding a *required* prop, or changing default behaviour or the DOM structure that consumers style is **major**. Adding an optional prop or a new component is **minor**. A fix with no API change is **patch**.
- **Deprecate before you remove.** Use a runtime dev warning, a lint rule, and a codemod (jscodeshift), then remove in the next major after a published date.
- **Tokens** (colour, spacing, typography as design tokens) separate brand from component code, so a theme change is a token release, not a rewrite.
- **Avoid version sprawl.** With micro-frontends, 6 apps on 4 majors means users see 4 button styles. Set a support window (for example current and previous major) and make upgrades cheap with codemods.

## Adoption and quality signals

- share of UI built from system components (static scan of imports against local components)
- number of apps on a supported version
- accessibility defects found in system components (they multiply across every consumer)
- time from a contribution request to release

Do not mandate adoption with no value. Make the system the easiest path (the "paved road"): good docs, Storybook, Figma parity, and fast fixes.

```js run
// import scan: share of UI imports that come from the design system
const imports = ["@ds/Button", "./MyButton", "@ds/Modal", "@ds/Input", "./LegacyTable"];
const ds = imports.filter(i => i.startsWith("@ds/")).length;
console.log(`adoption ${Math.round((ds / imports.length) * 100)}%`);
```

## Exercise: release bump

Each release is a list of changes: `"fix"`, `"addOptionalProp"`, `"addComponent"`, `"addRequiredProp"`, `"removeProp"`, `"changeDefault"`. Write `bump(changes)` returning the highest required semver bump: `"major"`, `"minor"` or `"patch"`. Print `name: bump`.

```js exercise id=ds-semver
function bump(changes) {
  // TODO
  return "patch";
}
const releases = {
  r1: ["fix"],
  r2: ["addOptionalProp", "fix"],
  r3: ["addOptionalProp", "removeProp"],
  r4: ["addRequiredProp"],
  r5: ["addComponent", "changeDefault"],
};
for (const [n, c] of Object.entries(releases)) console.log(`${n}: ${bump(c)}`);
```

```text expect id=ds-semver
r1: patch
r2: minor
r3: major
r4: major
r5: major
```

```js solution id=ds-semver
const level = { fix: 0, addOptionalProp: 1, addComponent: 1, addRequiredProp: 2, removeProp: 2, changeDefault: 2 };
function bump(changes) {
  const m = Math.max(...changes.map(c => level[c]));
  return ["patch", "minor", "major"][m];
}
const releases = {
  r1: ["fix"],
  r2: ["addOptionalProp", "fix"],
  r3: ["addOptionalProp", "removeProp"],
  r4: ["addRequiredProp"],
  r5: ["addComponent", "changeDefault"],
};
for (const [n, c] of Object.entries(releases)) console.log(`${n}: ${bump(c)}`);
```

## Interview check

**Q: A product team forked the Button because the design system was too slow. What do you do?**
> Treat it as feedback, not disobedience. Find what they needed and why intake was slow, ship the variant or an extension point quickly, and help them migrate back. Then fix the process: a contribution path with an SLA, so forking is never the faster option.

**Q: Centralized or federated?**
> Hybrid at scale. A core team owns tokens, primitives, accessibility and the release pipeline; product teams contribute composites through a review process. Pure central becomes a bottleneck, and pure federated loses consistency.

**Q: How do you ship a breaking change to 12 consuming apps?**
> Deprecate first with warnings and a lint rule, ship a codemod, publish a timeline, and keep the old major supported for a defined window. Track per-app upgrade status, and do the first migrations yourself to prove the codemod works.

**Q: How do you prove the design system's value to leadership?**
> Delivery and quality numbers: time to build a standard screen, accessibility defects avoided, brand changes shipped as one token release, and the share of UI on the system. Pair them with a story, such as a rebrand done in days instead of a quarter.

**Q: What breaks when micro-frontends use different design-system versions?**
> Visual inconsistency, duplicated CSS and JS (bundle weight), and global CSS or theming conflicts. Mitigate with a support window, a shared singleton where runtime-shared, scoped styles or CSS layers, and codemod-driven upgrades.
