---
title: Keyboard and focus
description: Tab order, visible focus, roving tabindex, modals and skip links.
minutes: 13
objectives:
  - Make all features keyboard operable
  - Manage focus in dialogs
  - Implement roving tabindex
---

## Explain it like I'm 10

Many people use a keyboard instead of a mouse. Everything must be reachable with Tab, in a sensible order, and the focused element must be clearly visible. Popups must hold focus inside and return it after closing, and skip links let users jump past menus.

It is like a torch in a dark room. The torch shows exactly where you are. If the beam disappears, you are lost. And a lift that skips floors lets you jump straight to the floor you want.

Tiny example: pressing Tab moves through links in reading order, with a bright outline on each. Opening a modal moves focus into it, and Tab cycles inside. Escape closes it and focus returns to the button that opened it. In a toolbar, arrow keys move between items while Tab leaves the whole group, which is roving tabindex.

Words to know:
- Focus: the element that receives keyboard input.
- Tab order: the order Tab moves through elements.
- Visible focus: a clear indicator of the focused element.
- tabindex: an attribute controlling whether and how an element takes focus.
- Roving tabindex: only one item in a group is tabbable; arrows move between them.
- Modal: a dialog that blocks the page behind it.
- Focus trap: keeping focus inside a modal while it is open.
- Skip link: a link to jump straight to the main content.

## Rules

- All functionality works with a keyboard (2.1.1), with no traps (2.1.2).
- Focus is always visible (2.4.7). Never `outline: none` without a replacement. Use `:focus-visible`.
- DOM order matches visual order (2.4.3). Avoid positive `tabindex`. CSS `order` can break this.
- Offer a skip link (2.4.1).

**Dialogs**: on open, move focus in; trap Tab; Escape closes; on close, return focus to the trigger. The native `<dialog>` with `showModal()` makes the rest of the page inert, closes on Escape and restores focus. Tab can still reach browser UI, which is correct.

```html
<button onclick="document.getElementById('d').showModal()">Open</button>
<dialog id="d"><p>Delete 3 files?</p><form method="dialog"><button>Cancel</button></form></dialog>
<style>button:focus-visible{outline:3px solid #be123c;outline-offset:2px}</style>
```

**Roving tabindex**: a composite widget (tabs, toolbar, menu) is one Tab stop; arrows move inside, with one item `tabindex=0` and others `-1`.

```js run
const move = (i, key, n) => key === "ArrowRight" ? (i + 1) % n : key === "ArrowLeft" ? (i - 1 + n) % n : key === "Home" ? 0 : key === "End" ? n - 1 : i;
let i = 0;
for (const k of ["ArrowLeft", "ArrowRight", "Home"]) { i = move(i, k, 4); console.log(k, i); }
```

## Exercise

```js exercise id=trap
// Focus trap: next index for Tab or Shift+Tab, wrapping within n focusable items.
function trap(i, n, shift) {
  return i;
}
console.log(trap(2, 3, false), trap(0, 3, true), trap(1, 3, false));
```

```text expect id=trap
0 2 2
```

```js solution id=trap
function trap(i, n, shift) {
  return (i + (shift ? -1 : 1) + n) % n;
}
console.log(trap(2, 3, false), trap(0, 3, true), trap(1, 3, false));
```

## Interview check

**Q: What must a modal do?**

> Move focus in, contain it, close on Escape, return focus, and make the background inert.

**Q: :focus or :focus-visible?**

> :focus-visible shows the ring for keyboard while not for mouse clicks on buttons.

**Q: Why avoid tabindex greater than 0?**

> It overrides natural order and becomes unmaintainable.

**Q: What is roving tabindex?**

> One Tab stop for a widget, with arrow keys inside.

**Q: Sticky header and focus?**

> It can hide focused items, failing 2.4.11. Use `scroll-padding-top`.

