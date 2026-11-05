---
title: Accessibility basics in React
description: Semantic HTML first, labels, keyboard support, focus management for modals and route changes, ARIA patterns and testing for accessibility.
minutes: 13
objectives:
  - Prefer semantic elements and label every control
  - Implement keyboard support and focus management for dialogs and comboboxes
  - Use ARIA only where HTML cannot express the semantics
---

## Explain it like I'm 10

Accessibility means everyone can use your app, including people who use a keyboard instead of a mouse, a screen reader that reads the page aloud, or who have low vision. The best start is using the right HTML elements, adding labels, making everything reachable by keyboard, and moving focus sensibly, for example into a popup and back.

Think of a building with stairs, a ramp and a lift. Using a real button element is like building the ramp in from the start, instead of bolting it on later.

Example: a clickable div with the word "Save" cannot be reached with the Tab key, ignores Enter and Space, and a screen reader reads it as plain text, not as something you can press. A real button works with Tab, Enter and Space, and is announced as "Save, button".

**Words to know**
- **Semantic HTML**: elements that describe their meaning, like button, nav, label.
- **Screen reader**: software that reads the page aloud.
- **Label**: text tied to an input, telling users what it is for.
- **Focus management**: controlling which element receives keyboard input.
- **Focus trap**: keeping focus inside a modal while it is open.
- **ARIA**: attributes that add accessibility information when HTML alone is not enough.

## Semantic HTML first

```tsx
<button onClick={save}>Save</button>                        // focusable, Enter/Space, role=button for free
<div onClick={save}>Save</div>                              // BAD: not focusable, no keyboard, no role
<a href="/orders">Orders</a>                                 // navigation is a link, actions are buttons
<nav>, <main>, <header>, <footer>, <ul>/<li>, <table>, <h1>..<h6> in order
```

The first rule of ARIA: do not use ARIA if a native element does the job.

## Labels and descriptions

```tsx
const id = useId();
<label htmlFor={id}>Email</label>
<input id={id} type="email" aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} />
{error && <p id={`${id}-err`} role="alert">{error}</p>}

<button aria-label="Close dialog"><XIcon aria-hidden="true" /></button>  // icon-only buttons need a name
<img src={src} alt="Bar chart of monthly revenue" />                     // decorative images: alt=""
```

## Keyboard and focus

- Everything clickable must be reachable with Tab and operable with Enter/Space.
- Never remove focus outlines without replacing them (`:focus-visible`).
- **Dialogs**: move focus into the dialog on open, trap Tab inside, close on Escape, return focus to the trigger on close, mark the rest inert. Native `<dialog>.showModal()` does most of this.
- **Route changes in SPAs**: move focus to the new page's heading or announce it, because screen readers do not see a page load.
- **Live regions** announce async results: `<div aria-live="polite">{count} results</div>`.

```tsx
function Modal({ open, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (open) d.showModal(); else if (d.open) d.close();
  }, [open]);
  return <dialog ref={ref} onClose={onClose} aria-labelledby="dlg-title">{children}</dialog>;  // Escape fires close
}
```

## A combobox's keyboard model

The WAI-ARIA combobox pattern (used by autocomplete): input has `role="combobox"`, `aria-expanded`, `aria-controls` (the listbox), and `aria-activedescendant` (the highlighted option id); focus stays in the input while arrows move the active option.

```ts run
type S = { open: boolean; active: number; options: string[]; value: string };
function onKey(s: S, key: string): S {
  const n = s.options.length;
  switch (key) {
    case "ArrowDown": return { ...s, open: true, active: s.open ? (s.active + 1) % n : 0 };
    case "ArrowUp":   return { ...s, open: true, active: s.open ? (s.active - 1 + n) % n : n - 1 };
    case "Enter":     return s.open && s.active >= 0 ? { ...s, value: s.options[s.active], open: false, active: -1 } : s;
    case "Escape":    return { ...s, open: false, active: -1 };
    default:          return s;
  }
}
let s: S = { open: false, active: -1, options: ["Angular", "React", "Svelte"], value: "" };
for (const k of ["ArrowDown", "ArrowDown", "ArrowUp", "ArrowUp", "Enter"]) {
  s = onKey(s, k);
  console.log(k.padEnd(9), `open=${s.open} active=${s.active}`, `aria-activedescendant=${s.active >= 0 ? "opt-" + s.active : "(none)"}`, s.value && `value=${s.value}`);
}
```

## Tooling

- `eslint-plugin-jsx-a11y` in CI.
- Testing Library queries by role and accessible name (`getByRole("button", { name: /save/i })`), which fails if the UI is not accessible.
- `jest-axe` / `vitest-axe` and axe DevTools for automated checks; manual keyboard and screen reader passes (NVDA, VoiceOver) for the rest. Automated tools catch roughly a third of issues.
- Colour contrast (WCAG 2.2 AA: 4.5:1 for normal text), `prefers-reduced-motion`.

## Exercise: find accessibility violations

Write `audit(nodes)` returning violation codes: `"button-name"` for a button with no text and no `aria-label`, `"img-alt"` for an img without an `alt` attribute (empty string is allowed), and `"click-div"` for a `div` with `onClick` but no `role` and no `tabIndex`.

```ts exercise id=a11y-audit
type N = { tag: string; text?: string; props?: Record<string, unknown> };
function audit(nodes: N[]): string[] {
  // TODO
  return [];
}
console.log(audit([
  { tag: "button", text: "" , props: {} },
  { tag: "button", props: { "aria-label": "Close" } },
  { tag: "img", props: { src: "a.png" } },
  { tag: "img", props: { src: "b.png", alt: "" } },
  { tag: "div", text: "Save", props: { onClick: () => {} } },
  { tag: "div", text: "Card", props: { onClick: () => {}, role: "button", tabIndex: 0 } },
]).join(","));
```

```text expect id=a11y-audit
button-name,img-alt,click-div
```

```ts solution id=a11y-audit
type N = { tag: string; text?: string; props?: Record<string, unknown> };
function audit(nodes: N[]): string[] {
  const out: string[] = [];
  for (const n of nodes) {
    const p = n.props ?? {};
    if (n.tag === "button" && !n.text && !p["aria-label"]) out.push("button-name");
    if (n.tag === "img" && !("alt" in p)) out.push("img-alt");
    if (n.tag === "div" && p.onClick && !p.role && p.tabIndex === undefined) out.push("click-div");
  }
  return out;
}
console.log(audit([
  { tag: "button", text: "" , props: {} },
  { tag: "button", props: { "aria-label": "Close" } },
  { tag: "img", props: { src: "a.png" } },
  { tag: "img", props: { src: "b.png", alt: "" } },
  { tag: "div", text: "Save", props: { onClick: () => {} } },
  { tag: "div", text: "Card", props: { onClick: () => {}, role: "button", tabIndex: 0 } },
]).join(","));
```

## Interview check

**Q: Why is `<div onClick>` an accessibility bug?**
> It is not focusable, has no role, and does not respond to Enter/Space. Use `<button>`; if you must use a div, add `role="button"`, `tabIndex={0}` and key handlers.

**Q: What does an accessible modal need?**
> A role of dialog with a label, focus moved inside on open, focus trapped, Escape to close, background inert, and focus restored to the trigger on close. Native `<dialog>` with `showModal()` provides most of it.

**Q: What is `aria-activedescendant` for?**
> It lets focus stay on the input of a combobox while telling assistive tech which option is highlighted.

**Q: How does Testing Library encourage accessibility?**
> Its preferred queries are by role and accessible name, the way assistive technology finds elements, so inaccessible markup makes tests hard to write.

**Q: What is special about SPA navigation for screen readers?**
> There is no page load announcement; you must move focus to the new content's heading or announce the route change via a live region.
