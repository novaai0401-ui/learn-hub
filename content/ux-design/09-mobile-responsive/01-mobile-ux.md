---
title: Mobile UX
description: Touch targets, thumb reach, gestures and mobile context.
minutes: 11
objectives:
  - State touch target guidance across platforms
  - Design for thumb reach
  - Provide alternatives to gestures
---

## Ergonomics

Steven Hoober's observations show many people use one thumb, and they shift grip. The lower centre is easiest, so primary actions go low, with bottom sheets and tabs.

| Source | Minimum target |
|---|---|
| WCAG 2.5.8 (AA) | 24 by 24 CSS px, or an exception: spacing, an equivalent control, inline, user agent control, essential |
| WCAG 2.5.5 (AAA) | 44 by 44 CSS px |
| Apple HIG | 44 by 44 pt |
| Material | 48 by 48 dp |

The spacing exception says a 24 CSS px circle centred on each undersized target must not intersect another target or another such circle. Gestures lack signifiers, so offer a visible alternative. WCAG 2.5.1 requires single-pointer alternatives to multipoint or path gestures, and 2.5.7 for dragging.
Hover does not exist on touch, so nothing vital can be hover-only; detect with `@media (hover: hover)`.
Mobile context: interruption, poor network, glare, one hand. Keep the virtual keyboard from hiding inputs, and respect safe areas via `env(safe-area-inset-bottom)`.

```js run
const ok = (w, h) => w >= 24 && h >= 24 ? (w >= 44 && h >= 44 ? "AAA" : "AA") : "fail";
console.log(ok(20, 20), ok(32, 32), ok(48, 48));
```

## Exercise

```js exercise id=target
// WCAG 2.5.8 spacing exception simplified: passes if size >= 24, or size + gap >= 24 (centre spacing).
function pass(size, gap) {
  return false;
}
console.log(pass(24, 0), pass(16, 10), pass(16, 4));
```

```text expect id=target
true true false
```

```js solution id=target
function pass(size, gap) {
  return size >= 24 || size + gap >= 24;
}
console.log(pass(24, 0), pass(16, 10), pass(16, 4));
```

## Interview check

**Q: Minimum touch target?**

> WCAG AA 24px; Apple 44pt; Material 48dp. Aim for 44 or more on touch.

**Q: Why can't a tooltip hold key information?**

> Touch has no hover, and keyboard users need it too.

**Q: Swipe to delete only?**

> Undiscoverable and fails 2.5.1. Add a visible action.

**Q: Hamburger or bottom tabs?**

> Bottom tabs for 3 to 5 primary destinations.

**Q: Testing mobile?**

> Real devices and throttled networks. Emulators miss touch and thermal limits.

