---
title: Responsive design
description: Mobile first, breakpoints from content, fluid type, container queries and viewport units.
minutes: 13
objectives:
  - Choose breakpoints from content
  - Compute a clamp formula
  - Use container queries for components
---

## Explain it like I'm 10

Responsive design means one website that adapts to any screen, from phone to big monitor. You start with the small screen, add breakpoints where the content needs them, use text that grows smoothly, and let components adapt to the space they are given.

It is like water poured into different cups. It takes the shape of each cup. A good page flows into a narrow phone or a wide screen without spilling over.

Tiny example: at 375 pixels wide, cards stack in one column. When the layout has room for two cards side by side, a breakpoint switches to two columns. Fluid type uses clamp so a heading grows from 24 to 40 pixels as the screen widens. A container query lets a card change layout based on its own box width.

Words to know:
- Responsive design: layouts that adapt to screen size.
- Mobile first: designing for small screens first.
- Breakpoint: a width where the layout changes.
- Fluid type: font size that scales with the screen.
- clamp: a CSS function setting a minimum, preferred and maximum value.
- Container query: styles based on a component's container size.
- Viewport unit: a CSS unit based on the window size.

## Principles

Mobile-first means base CSS for small screens, then `min-width` queries that add. Set breakpoints where the content breaks, not by device list.
**Responsive** adapts fluidly; **adaptive** serves different layouts. Use `srcset` and `sizes` for images. Reflow at 320 CSS px is WCAG 1.4.10.

**Container queries** let a component respond to its slot, so a card works in a sidebar and a main column.

```css
.card-wrap { container-type: inline-size; }
@container (min-width: 400px) { .card { display: flex; gap: 16px; } }
h1 { font-size: clamp(1.75rem, 1.2rem + 2vw, 3rem); }
.hero { min-height: 100dvh; }
```

`dvh` tracks mobile browser chrome, while `100vh` can overflow. Do not use only `vw` for type: it blocks zoom, so combine with `rem`.

## Fluid type maths

Size grows linearly from `minSize` at `minW` to `maxSize` at `maxW`.

```text
slope = (maxSize - minSize) / (maxW - minW)
intercept = minSize - slope * minW
font-size: clamp(minSize, intercept + slope*100vw, maxSize)
```

```js run
const fluid = (w, a, b, x, y) => Math.min(b, Math.max(a, a + (b - a) * (w - x) / (y - x)));
for (const w of [320, 800, 1280, 1600]) console.log(w, fluid(w, 16, 24, 320, 1280).toFixed(2));
```

## Exercise

```js exercise id=clamp
// Build the clamp string. Values in px; output rem (px/16) to 4 places and vw to 4 places.
function clampCss(minS, maxS, minW, maxW) {
  return "";
}
console.log(clampCss(16, 24, 320, 1280));
```

```text expect id=clamp
clamp(1.0000rem, 0.8333rem + 0.8333vw, 1.5000rem)
```

```js solution id=clamp
function clampCss(minS, maxS, minW, maxW) {
  const slope = (maxS - minS) / (maxW - minW);
  const i = minS - slope * minW;
  const r = x => (x / 16).toFixed(4) + "rem";
  return `clamp(${r(minS)}, ${r(i)} + ${(slope * 100).toFixed(4)}vw, ${r(maxS)})`;
}
console.log(clampCss(16, 24, 320, 1280));
```

Check by hand: slope = 8/960 = 0.008333, intercept = 16 - 2.6667 = 13.333px = 0.8333rem.

## Interview check

**Q: Mobile first, why?**

> It forces priority, and additive CSS is lighter on small devices.

**Q: How do you pick breakpoints?**

> Widen until the layout breaks, then add one.

**Q: Media versus container queries?**

> Media reads the viewport, container reads the parent, so components become portable.

**Q: Why is pure vw font sizing bad?**

> Browser zoom does not change it, which hurts low vision users. Mix with rem.

**Q: 100vh on mobile?**

> Address bar makes it overflow. Use dvh or svh.
