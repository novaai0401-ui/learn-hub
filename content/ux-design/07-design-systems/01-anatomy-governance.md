---
title: Design system anatomy and governance
description: Foundations, components, patterns, adoption and contribution models.
minutes: 13
objectives:
  - Define the layers of a design system
  - Compare centralised and federated models
  - Measure adoption and version safely
---

## Explain it like I'm 10

A design system is a shared kit of rules, styles and ready-made components that many teams use to build consistent products. It has foundations, like colours and spacing, components, like buttons, and patterns, like a sign-in flow. Governance decides how it is looked after and changed.

It is like a Lego set with instructions. Every builder uses the same bricks and colours, so everything fits together. Someone decides which new bricks join the set, and how builders suggest new ones.

Tiny example: 6 product teams use one Button component. A central team owns it. A product team needs a "loading" state, proposes it, and it is added in version 2.3 so all teams get it. A breaking change gets a major version.

Words to know:
- Design system: shared standards and components for building products.
- Foundations: base choices like colour, type and spacing.
- Component: a reusable piece of interface, like a button.
- Pattern: a common solution made of components, like a form.
- Governance: the rules for owning and changing the system.
- Centralised or federated: one team owns it, or many teams share ownership.
- Semantic versioning: numbering releases as major, minor and patch.

## Layers

Style guide, pattern library and design system differ: a **design system** combines principles, tokens, components, patterns,
documentation and the people who run it. Atomic Design (Brad Frost) names atoms, molecules, organisms, templates, pages,
which is useful language and a poor folder structure.

Governance models (Nathan Curtis): **solitary** (one team's system spreads), **centralised** (a dedicated team), and **federated**
(contributors across teams). Most mature systems end up hybrid.

Key mechanics: SemVer for packages, codemods for breaking changes, deprecation windows, a contribution path, and **visual
regression** tests. Adoption metrics: percentage of UI using system components (scan imports), time to build, inconsistency count.

Buy or build? Start from accessible headless primitives (Radix, React Aria) and own the styling. Building a combobox from scratch is an accessibility project.

Rule of three: promote a pattern to the system after three independent uses.

```js run
const usage = { Button: 120, LocalButton: 30, Modal: 18, LegacyModal: 12 };
const sys = usage.Button + usage.Modal, all = Object.values(usage).reduce((a, b) => a + b);
console.log(`adoption ${(sys / all * 100).toFixed(1)}%`);
```

## Exercise

```js exercise id=semver
// Which SemVer bump? rename-prop: major, new-prop: minor, bug-fix: patch. Highest wins.
function bump(changes) {
  return "";
}
console.log(bump(["bug-fix", "new-prop"]));
console.log(bump(["rename-prop", "bug-fix"]));
```

```text expect id=semver
minor
major
```

```js solution id=semver
function bump(changes) {
  if (changes.includes("rename-prop")) return "major";
  return changes.includes("new-prop") ? "minor" : "patch";
}
console.log(bump(["bug-fix", "new-prop"]));
console.log(bump(["rename-prop", "bug-fix"]));
```

## Interview check

**Q: How do you get teams to adopt a design system?**

> Make it the fastest path, offer migration help and codemods, measure, and accept contributions. Mandates alone breed forks.

**Q: Centralised or federated?**

> Central gives quality and consistency yet bottlenecks; federated gives reach and needs strong review. A small core with contributors works well.

**Q: A team needs a variant the system lacks.**

> Let them ship locally behind a composition slot, then promote if others need it.

**Q: How do you version?**

> SemVer, changelogs, codemods, deprecations with console warnings in dev.

**Q: What about a design system in micro-frontends?**

> Shared tokens are cheap. Shared component versions need singleton handling, or duplication and style clashes result.

