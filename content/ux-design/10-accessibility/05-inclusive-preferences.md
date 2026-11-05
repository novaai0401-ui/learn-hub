---
title: Inclusive design and user preferences
description: Permanent, temporary and situational needs, cognitive access, zoom, and the media queries users set.
minutes: 12
objectives:
  - Apply the persona spectrum
  - Honour reduced motion, forced colours and contrast preferences
  - Test zoom, reflow and text spacing
---

## Explain it like I'm 10

Inclusive design means designing for the full range of people, not just meeting a checklist. Needs can be permanent, like having one arm, temporary, like a broken arm, or situational, like holding a baby. Users can also set preferences, like less motion or bigger text, and your site should respect them.

It is like making a playground. A ramp helps a child in a wheelchair, a child with a broken leg, and a parent with a pram. And if a child says the spinning ride makes them dizzy, you give them a calm swing instead.

Tiny example: a user turns on "reduce motion" in their phone settings. The prefers-reduced-motion media query sees this, and your page swaps big sliding animations for simple fades. Zooming to 200 percent must not cut off text.

Words to know:
- Inclusive design: designing for a wide range of people and situations.
- Permanent, temporary, situational: kinds of needs.
- Cognitive accessibility: making content easy to understand and remember.
- Media query: CSS that reacts to device or user settings.
- prefers-reduced-motion: a setting for less animation.
- prefers-color-scheme: a setting for light or dark mode.
- Zoom and reflow: content still working when enlarged.

## Beyond compliance

Microsoft's Inclusive Design **persona spectrum**: one arm is permanent, a broken arm temporary, holding a baby situational. Design for the constraint and more people benefit, so captions help in a noisy train.
WCAG is a floor; **cognitive** access is its thinnest area, and W3C's *Making Content Usable for People with Cognitive and Learning Disabilities* goes further: plain language, predictable layout, no time pressure, and memory help.

## Preferences

```css
@media (prefers-reduced-motion: reduce) { * { animation-duration: 0.01ms !important; scroll-behavior: auto !important; } }
@media (prefers-contrast: more) { :root { --border: #000; } }
@media (forced-colors: active) { .btn { border: 1px solid ButtonText; } .icon { forced-color-adjust: auto; } }
```

In forced-colors mode (Windows contrast themes) backgrounds and shadows vanish, so a button drawn only with `background` loses its edges. Use a transparent border, which forced colours make visible, and system colour keywords.

## Zoom and text

| SC | Test |
|---|---|
| 1.4.4 Resize Text (AA) | 200% with no loss of content or function |
| 1.4.10 Reflow (AA) | 320 CSS px wide with no two-way scroll, except data tables and the like |
| 1.4.12 Text Spacing (AA) | Line height 1.5, paragraph 2, letter 0.12, word 0.16 em, nothing clipped |
| 1.4.13 Content on Hover or Focus (AA) | Dismissible, hoverable, persistent |
| 2.2.1 Timing Adjustable (A) | Turn off, adjust or extend time limits |
| 2.3.3 Animation from Interactions (AAA) | Motion can be disabled |

At 400% zoom a 1280 px viewport becomes 320 CSS px, which is why 1.4.10 uses that width.

```js run
const reflowWidth = (w, zoom) => w / (zoom / 100);
console.log(reflowWidth(1280, 200), reflowWidth(1280, 400));
```

## Exercise

```js exercise id=spacing
// Given font size px, return required WCAG 1.4.12 values in px: [line, paragraph, letter, word], rounded to 2 places.
function spacing(px) {
  return [];
}
console.log(spacing(16).join(" "));
```

```text expect id=spacing
24 32 1.92 2.56
```

```js solution id=spacing
function spacing(px) {
  return [1.5, 2, 0.12, 0.16].map(k => +(px * k).toFixed(2));
}
console.log(spacing(16).join(" "));
```

## Interview check

**Q: What is the persona spectrum?**

> Permanent, temporary and situational versions of a limitation, showing that accessibility work helps far more people than the permanent group.

**Q: What does forced-colors break?**

> Backgrounds, shadows and colour-coded states. Keep a transparent border, use system colours, and test in Windows contrast themes.

**Q: Why 320 px in Reflow?**

> It equals a 1280 px wide viewport at 400% zoom.

**Q: How do you design for cognitive access?**

> Plain language, consistent layout, chunked steps, saved progress, no needless time limits, and no memory burden.

**Q: Must all motion go under reduced motion?**

> Remove non-essential motion, especially large movement. Keep meaning with a fade or an instant change.
