---
title: Semantics and ARIA
description: The first rule of ARIA, names, roles, states and live regions.
minutes: 14
objectives:
  - Prefer native HTML over ARIA
  - Compute what an accessible name is
  - Use live regions and common patterns
---

## Explain it like I'm 10

Semantic HTML means using the right element for the job, like a real button for a button. Screen readers understand these. ARIA is a set of extra attributes for when HTML cannot express something. The first rule of ARIA: do not use ARIA if a normal HTML element does the job.

It is like labelling boxes in a storeroom. Using a box that is already called "Tools" is better than putting a sticky note "tools" on a cereal box. ARIA is the sticky note, useful when no proper box exists.

Tiny example: a div with a click handler looks like a button but cannot be reached by keyboard or announced as a button. Using a button element fixes all that for free. A live region announces "3 results found" when a search finishes.

Words to know:
- Semantic HTML: using elements for their meaning.
- ARIA: attributes that add accessibility information.
- Role: what an element is, like button or dialog.
- Accessible name: what assistive technology calls an element.
- State: a changing property, like expanded or checked.
- Live region: an area announced when its content changes.
- First rule of ARIA: use native HTML when you can.

## First rule of ARIA

If a native element does the job, use it. ARIA only changes what is announced. It adds no behaviour: `role="button"` gives no keyboard support. "No ARIA is better than bad ARIA."

Each control needs a **name, role, value** (SC 4.1.2). The accessible name comes, in priority, from `aria-labelledby`, `aria-label`, native label or `alt`, then content, then `title`.

```html
<nav aria-label="Primary"><a href="#a" aria-current="page">Home</a></nav>
<button aria-expanded="false" aria-controls="m">Menu</button>
<button aria-label="Close dialog">X</button>
<div role="status">Saved</div>
<img src="" alt="">
```

Landmarks (`header`, `nav`, `main`, `footer`) and an ordered heading outline are how screen reader users scan. Live regions: `role="status"` is polite, `role="alert"` assertive. The region should exist before content changes.

`alt` describes function; decorative images get `alt=""`. For SPAs, on route change, update the title and move focus to the heading. Follow the **APG** (ARIA Authoring Practices Guide) patterns for tabs, dialogs and comboboxes, though they are examples and need testing.

```js run
function accName(e) {
  return e.labelledby ?? e.ariaLabel ?? e.label ?? e.text ?? e.title ?? "";
}
console.log(accName({ ariaLabel: "Close", text: "X" }));
console.log(accName({ text: "Save", title: "Saves" }));
```

## Exercise

```js exercise id=lint
// Mini lint: return problems for elements.
const els = [{ tag: "div", onClick: true }, { tag: "img" }, { tag: "img", alt: "" }, { tag: "button", role: "button" }];
function lint(list) {
  return [];
}
console.log(lint(els).join("\n"));
```

```text expect id=lint
div: use button
img: missing alt
button: redundant role
```

```js solution id=lint
const els = [{ tag: "div", onClick: true }, { tag: "img" }, { tag: "img", alt: "" }, { tag: "button", role: "button" }];
function lint(list) {
  const out = [];
  for (const e of list) {
    if (e.tag === "div" && e.onClick) out.push("div: use button");
    if (e.tag === "img" && e.alt === undefined) out.push("img: missing alt");
    if (e.tag === e.role) out.push(`${e.tag}: redundant role`);
  }
  return out;
}
console.log(lint(els).join("\n"));
```

## Interview check

**Q: What is the first rule of ARIA?**

> Use native HTML where possible.

**Q: Does role=button make a div a button?**

> For announcement only. You must add tabindex and Enter and Space handlers.

**Q: aria-label or visible text?**

> Prefer visible text. aria-label is missed by some translation tools, and 2.5.3 needs the name to contain the visible label.

**Q: Polite versus assertive?**

> Polite waits for a pause, assertive interrupts. Assertive only for urgent.

**Q: SPA navigation problem?**

> No page load is announced. Move focus and update the title.

