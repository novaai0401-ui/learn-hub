---
title: Colour
description: HSL and OKLCH, palettes, semantic colour, and never using colour alone.
minutes: 13
objectives:
  - Build a palette in a perceptual colour space
  - Assign semantic roles
  - Design for colour vision deficiency
---

## Models

RGB and hex describe screens. **HSL** is convenient, yet its lightness is not perceptual: yellow and blue at `L=50%`
look very different. **OKLCH** is perceptually more uniform, so stepping L gives even ramps. It is supported in
modern browsers via `oklch()`, and `color-mix()` blends.

```css
:root { --brand: oklch(0.55 0.2 15); --brand-hover: color-mix(in oklch, var(--brand), black 12%); }
.btn { background: var(--brand); color: white; }
```

**Palette structure**: one brand hue, a neutral ramp, semantic success, warning, danger and info, each with 50 to 900 steps.
Common rule of thumb: **60-30-10** for dominant, secondary and accent. Harmony schemes: monochromatic, analogous, complementary.

**Colour is not enough**: about 8% of men have some colour vision deficiency, chiefly red-green. WCAG 1.4.1 forbids
colour as the only signal, so add an icon or text. Cultural meaning varies too.

```js run
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
console.log(hexToRgb("#be123c").join(","));
// Perceived luma differs hugely between hues of the same HSL lightness:
const luma = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b).toFixed(1);
console.log("yellow", luma([255, 255, 0]), "blue", luma([0, 0, 255]));
```

## Exercise

```js exercise id=mix
// Mix two hex colours linearly by t and return hex (rounded channels, lower case).
function mix(a, b, t) {
  return "#000000";
}
console.log(mix("#000000", "#ffffff", 0.5));
console.log(mix("#ff0000", "#0000ff", 0.25));
```

```text expect id=mix
#808080
#bf0040
```

```js solution id=mix
function mix(a, b, t) {
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const [x, y] = [rgb(a), rgb(b)];
  return "#" + x.map((c, i) => Math.round(c + (y[i] - c) * t).toString(16).padStart(2, "0")).join("");
}
console.log(mix("#000000", "#ffffff", 0.5));
console.log(mix("#ff0000", "#0000ff", 0.25));
```

## Interview check

**Q: Why OKLCH over HSL?**

> Its lightness tracks perception, so ramps and contrast are predictable across hues.

**Q: How do you show errors for colour-blind users?**

> Add an icon and text. Colour only reinforces.

**Q: What is 60-30-10?**

> Rule of thumb for proportion of dominant, secondary and accent colour.

**Q: How do you build dark mode colours?**

> Not by inverting. Use semantic tokens, slightly raised dark surfaces, and less saturated accents, then recheck contrast.

**Q: Why avoid pure black on white?**

> Some find it harsh, though it is valid; the rule is contrast and comfort, and not a fixed colour.

