---
title: Component APIs and theming
description: Variants, composition, accessibility built in, and dark mode without flashes.
minutes: 13
objectives:
  - Design a component API that resists misuse
  - Implement dark mode with semantic tokens
  - Prevent a flash of the wrong theme
---

## Explain it like I'm 10

A component's API is how developers use it: which options it takes and how parts fit together. Good APIs have clear variants, let you combine pieces, and build accessibility in. Theming, like dark mode, should switch without a flash of the wrong colours.

It is like a toy kit with a few clear switches: "colour: red or blue; size: small or large". You can snap pieces together to build new things. And when the lights go down for night mode, every piece changes colour at the same moment.

Tiny example: a Button with variant "primary" or "secondary" and size "small" or "medium", instead of ten true-or-false switches. A Card made of Card.Header and Card.Body pieces. A tiny script in the page head sets the theme before anything paints, so no white flash appears.

Words to know:
- Component API: the options and structure developers use.
- Prop: an option passed into a component.
- Variant: a named version of a component, like primary.
- Composition: building components from smaller pieces.
- Theming: switching sets of styles, like light and dark.
- Flash of incorrect theme: briefly showing the wrong theme on load.

## API shape

Prefer a small variant set matching Figma properties, composition over boolean explosions, and polymorphism via `asChild` or `as`.
Each boolean doubles the state space, so five booleans give 32 combinations to test.

A variant union in place of booleans.

```tsx
const styles = {
  primary: { background: "#be123c", color: "#fff", border: 0 },
  secondary: { background: "transparent", color: "#be123c", border: "1px solid #be123c" },
} as const;

function Button({ variant = "primary", children }: { variant?: keyof typeof styles; children: React.ReactNode }) {
  return <button style={{ ...styles[variant], padding: "8px 16px", borderRadius: 6 }}>{children}</button>;
}

export default function App() {
  return <><Button>Save</Button> <Button variant="secondary">Cancel</Button></>;
}
```

## Dark mode

Remap semantic tokens, and honour the system setting with an override.

```css
:root { --bg: #fff; --text: #1f2328; color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #16181d; --text: #e6e6e6; } }
:root[data-theme="dark"] { --bg: #16181d; --text: #e6e6e6; }
body { background: var(--bg); color: var(--text); }
```

With SSR, the server cannot know a stored preference. An inline script in `<head>` sets `data-theme` before first paint and so stops the flash. CSS-only `prefers-color-scheme` also avoids it.

```js run
const states = bools => 2 ** bools;
console.log(states(5), "boolean combos versus", 4, "named variants");
```

## Exercise

```js exercise id=theme
// Resolve theme: stored value wins, unless it is "system"; then use OS preference.
function theme(stored, osDark) {
  return "light";
}
console.log(theme("dark", false), theme("system", true), theme(null, false));
```

```text expect id=theme
dark dark light
```

```js solution id=theme
function theme(stored, osDark) {
  if (stored === "light" || stored === "dark") return stored;
  return osDark ? "dark" : "light";
}
console.log(theme("dark", false), theme("system", true), theme(null, false));
```

## Interview check

**Q: isPrimary, isDanger, isGhost props. Problem?**

> Impossible combinations. Use one `variant` union.

**Q: How do you avoid a theme flash in SSR?**

> Inline blocking script setting the attribute before paint, or pure CSS media queries.

**Q: How do you keep a component accessible by default?**

> Build on native elements or headless primitives, with required labels in the types.

**Q: Composition vs config props?**

> Composition via children or slots scales; long config objects freeze the shape.

**Q: How do you test a design system?**

> Unit behaviour, axe in Storybook, visual regression, and keyboard tests.

