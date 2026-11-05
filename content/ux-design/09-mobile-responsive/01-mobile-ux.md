---
title: Mobile UX
description: Touch targets, thumb reach, gestures and mobile context.
minutes: 11
objectives:
  - State touch target guidance across platforms
  - Design for thumb reach
  - Provide alternatives to gestures
---

## Explain it like I'm 10

Phones are used with fingers, often one-handed, on the move. Mobile UX means big enough touch targets, putting key buttons where a thumb can reach, using gestures carefully, and remembering people may be distracted or outdoors.

It is like designing a lunchbox for a child. The clips must be big enough for small fingers, the most-used part easiest to reach, and it should still work if they are walking and talking at the same time.

Tiny example: a 20-pixel close icon is hard to tap. Making its touch area 44 to 48 pixels helps. Moving the main button to the bottom of the screen puts it in easy thumb reach. A swipe to delete needs a visible button too, because many people never discover gestures.

Words to know:
- Touch target: the area you can tap.
- Thumb zone: the screen area easy to reach with a thumb.
- Gesture: a touch movement, like swipe or pinch.
- Discoverability: how easily users find a feature.
- Context: where and how the device is being used.
- Ergonomics: designing for the human body.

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

