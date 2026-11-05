---
title: Component APIs, Storybook and design-system versioning
description: Designing component APIs that last (composition, controlled and uncontrolled, polymorphism, headless primitives), documenting and testing in Storybook, and versioning a design system with deprecations and codemods.
minutes: 16
objectives:
  - Design component APIs with composition, controlled/uncontrolled state and escape hatches
  - Write Storybook CSF3 stories and use them for interaction, a11y and visual tests
  - Define what counts as a breaking change in a design system and run deprecations with a compatibility layer
---

## Explain it like I'm 10

A shared component library is used by many teams for years, so its components need well-designed settings, good documentation, and careful version changes. Storybook is the usual tool for showing and testing components.

**Picture it:** a toy shop's display shelf. Each toy has a card showing what it does and all its versions: big, small, red, blue (Storybook stories). Toys should snap together in flexible ways rather than come with a hundred switches. When a toy is going to change shape, the shop puts up a notice months ahead and hands out a little tool to adapt old sets (a codemod).

**Tiny example:** a `Button` with `variant` and `size` props, rather than 12 booleans. A controlled input takes its value from you; an uncontrolled one keeps its own. Renaming `kind` to `variant` ships first as a deprecation warning in 4.x, then removed in 5.0 with a codemod.

**Words to know:**
- **Component API**: a component's props and behaviour.
- **Controlled / uncontrolled**: value owned by the parent / by the component.
- **Polymorphic component**: can render as a different element, like `as="a"`.
- **Headless component**: logic and accessibility with no styling.
- **Storybook**: a workshop app for developing and documenting components.
- **Story**: one example state of a component.
- **Codemod**: a script that rewrites code automatically.

## API design principles

- **Composition over configuration.** `<Card><Card.Header/><Card.Body/></Card>` scales; `<Card title subtitle icon footerLeft footerRight ... />` turns into 40 props.
- **Controlled and uncontrolled.** Support `value`/`onChange` and `defaultValue`. Never switch between them during a component's life.
- **Semantic variants, not styles.** `variant="danger"` rather than `color="red"`; `size="sm|md|lg"` rather than pixel props.
- **Escape hatches with limits.** Forward `ref`, spread remaining DOM props, accept `className`; maybe `asChild`/`as` for polymorphism. Do not expose internal structure you will want to change.
- **Headless primitives** (Radix, React Aria, Ark, Base UI) give accessible behaviour (focus management, keyboard, ARIA) that the DS styles. Rebuilding a combobox's accessibility from scratch is the most common DS mistake.
- **Types are the contract.** Discriminated unions for mutually exclusive props, string literal unions for variants.

```tsx
type ButtonProps =
  | ({ asChild?: false } & React.ButtonHTMLAttributes<HTMLButtonElement>)
  | { asChild: true; children: React.ReactElement };
type Common = { variant?: "primary" | "secondary" | "danger"; size?: "sm" | "md" | "lg"; loading?: boolean };
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps & Common>(function Button(props, ref) { /* ... */ });
```

## Storybook

Stories are the DS's living docs, its dev environment, and its test fixtures.

```tsx
// Button.stories.tsx (CSF3). Storybook 9 (June 2025) folded @storybook/test into core as "storybook/test"
// and the framework package supplies the types; Storybook 10 (late 2025) is ESM-only. On Storybook 8 the
// helpers came from "@storybook/test" and types from "@storybook/react".
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { Button } from "./Button";

const meta = { component: Button, args: { children: "Save" }, tags: ["autodocs"] } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = { args: { variant: "primary" } };
export const Loading: Story = {
  args: { loading: true },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole("button");
    await expect(button).toHaveAttribute("aria-busy", "true");
    await userEvent.click(button);
  },
};
```

From the same stories: interaction tests (`play` functions, run in a real browser by `@storybook/addon-vitest`, Vitest browser mode, since Storybook 9; the older `test-runner` is Jest + Playwright), accessibility checks (addon-a11y runs axe), and visual regression (Chromatic, Playwright screenshots, Loki). Every state that matters gets a story; the variant matrix is the test matrix.

```js run
// The variant matrix explodes quickly. Full cartesian product vs all-pairs coverage.
const dims = { variant: ["primary", "secondary", "danger"], size: ["sm", "md", "lg"],
               state: ["default", "hover", "disabled", "loading"], theme: ["light", "dark"] };
const product = Object.values(dims).reduce((n, vals) => n * vals.length, 1);
console.log(`full matrix: ${product} snapshots`);

// Greedy all-pairs: pick combinations until every pair of values from two dimensions is covered.
const keys = Object.keys(dims);
const all = keys.reduce((acc, k) => acc.flatMap(c => dims[k].map(v => ({ ...c, [k]: v }))), [{}]);
const pairsOf = c => { const p = []; for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) p.push(`${keys[i]}=${c[keys[i]]}|${keys[j]}=${c[keys[j]]}`); return p; };
const uncovered = new Set(all.flatMap(pairsOf));
const chosen = [];
while (uncovered.size) {
  let best = null, bestGain = -1;
  for (const c of all) { const g = pairsOf(c).filter(p => uncovered.has(p)).length; if (g > bestGain) { best = c; bestGain = g; } }
  chosen.push(best);
  pairsOf(best).forEach(p => uncovered.delete(p));
}
console.log(`all-pairs: ${chosen.length} snapshots cover every pair of values`);
```

Pairwise selection is a reasonable compromise for visual tests: most visual bugs come from two interacting props.

## Versioning a design system

What is breaking for a DS is wider than for a normal library:

| Change | Bump |
|---|---|
| Remove or rename a prop, component or token | major |
| Change default behaviour, DOM structure that consumers style or query, or keyboard behaviour | major (often argued) |
| Visual change within design intent (spacing tweak) | minor, with visual-diff review and release notes |
| New component or prop | minor |
| Bug fix | patch |

The deprecation recipe: add the new API, keep the old one working through a **compatibility layer** that logs a deprecation warning in development, ship a **codemod** (jscodeshift or ts-morph) for the mechanical migration, track usage across repos (DS usage analytics by scanning imports), remove in the next major.

```js exercise id=deprecate
// Implement withDeprecations(map) returning normalise(props): map is { oldProp: { to, transform? } }.
// normalise returns { props, warnings } where old props are renamed (transform the value if given),
// a warning "<old> is deprecated, use <to>" is recorded once per old prop used, and if both the old
// and new prop are passed, the new one wins (still warn).
function withDeprecations(map) {
  // TODO
  return props => ({ props, warnings: [] });
}
const normalise = withDeprecations({
  kind: { to: "variant" },
  small: { to: "size", transform: v => (v ? "sm" : "md") },
});
console.log(normalise({ kind: "danger", small: true, children: "Delete" }));
console.log(normalise({ kind: "danger", variant: "primary" }));
```

```text expect id=deprecate
{
  "props": {
    "children": "Delete",
    "variant": "danger",
    "size": "sm"
  },
  "warnings": [
    "kind is deprecated, use variant",
    "small is deprecated, use size"
  ]
}
{
  "props": {
    "variant": "primary"
  },
  "warnings": [
    "kind is deprecated, use variant"
  ]
}
```

```js solution id=deprecate
function withDeprecations(map) {
  return props => {
    const out = {}, warnings = [], renamed = {};
    for (const [k, v] of Object.entries(props)) {
      if (map[k]) {
        warnings.push(`${k} is deprecated, use ${map[k].to}`);
        renamed[map[k].to] = map[k].transform ? map[k].transform(v) : v;
      } else out[k] = v;
    }
    for (const [k, v] of Object.entries(renamed)) if (!(k in out)) out[k] = v;
    return { props: out, warnings };
  };
}
const normalise = withDeprecations({
  kind: { to: "variant" },
  small: { to: "size", transform: v => (v ? "sm" : "md") },
});
console.log(normalise({ kind: "danger", small: true, children: "Delete" }));
console.log(normalise({ kind: "danger", variant: "primary" }));
```

## Governance

- A small core team owns the DS; product teams contribute through an RFC/contribution model; a design-engineering pairing per component.
- Adoption is measured, not assumed: import scanning across repos, percentage of UI built from DS components, version lag per app.
- Support two majors at most; publish migration guides and codemods with every major.

## Interview check

**Q: What makes a component API last?**
> Composition (subcomponents and children) instead of many configuration props, semantic variants, controlled and uncontrolled modes, ref forwarding and DOM prop pass-through as limited escape hatches, accessible behaviour from proven headless primitives, and precise TypeScript types as the contract.

**Q: How do you use Storybook beyond documentation?**
> Stories are fixtures: interaction tests with `play` functions, accessibility checks with axe through addon-a11y, visual regression snapshots, and composition into a published docs site, all from one source per component state.

**Q: Is a visual change a breaking change?**
> It depends on intent and impact. A tweak within the design language is usually minor with visual-diff review and release notes; changes that break layouts, DOM structure consumers rely on, or keyboard behaviour should be treated as major. Make the policy explicit and publish it.

**Q: How do you remove a prop used in 400 places across 30 repos?**
> Add the replacement, keep the old prop working via a compatibility layer with a dev-only warning, ship a codemod, measure remaining usage by scanning, help the top consumers migrate, and remove it in the next major with a migration guide.

**Q: Why build on headless primitives instead of writing everything?**
> Accessible behaviour (focus traps, roving tabindex, typeahead, ARIA state, screen reader announcements, edge cases across browsers) is hard and well solved by Radix/React Aria. The DS adds tokens, styling and product conventions on top.
