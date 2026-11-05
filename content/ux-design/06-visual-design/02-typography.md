---
title: Typography
description: Type scales, line height, measure, font loading and rem units.
minutes: 13
objectives:
  - Generate a modular type scale
  - Set line height and line length for reading
  - Explain why type sizes belong in rem
---

## Explain it like I'm 10

Typography is how text is set: which font, what sizes, line spacing and line length. Good typography makes reading comfortable. This lesson also covers loading fonts without slowing the page, and sizing text so it respects the user's settings.

It is like writing on a school board. Big clear headings, normal-sized lines with space between them, and not stretching lines from one wall to the other, because the reader's eyes get lost going back.

Tiny example: body text 16 pixels, with line height 1.5, so 24 pixels between lines. Lines of about 45 to 75 characters. A type scale multiplies sizes by 1.25: 16, 20, 25, 31. Using rem means if a user sets the browser font bigger, your text grows too.

Words to know:
- Typography: the arrangement and style of text.
- Type scale: a set of font sizes in a steady ratio.
- Line height: space from one line to the next.
- Measure: the length of a line of text.
- rem: a CSS unit relative to the root font size.
- Font loading: how the browser fetches fonts.
- FOUT: flash of unstyled text, showing a fallback font before the real one loads.

## Essentials

- **Body size** 16px or more for most reading. Size in `rem` so user font preferences work.
- **Line height** about 1.4 to 1.6 for body, tighter for big headings. WCAG 1.4.12 requires content survive 1.5 spacing.
- **Measure** of about 45 to 75 characters per line. Use `max-width: 65ch`.
- **Pairing**: one or two families, contrast by weight first.
- **Web fonts**: `font-display: swap` avoids invisible text but can shift layout; a metrics-matched fallback (`size-adjust`) limits CLS.

A **modular scale** multiplies by a ratio: 1.125, 1.2, 1.25, 1.333 (perfect fourth), 1.5. Small ratios suit dense apps, and large ones suit marketing pages.

```js run
const scale = (base, r, steps) => steps.map(s => +(base * r ** s).toFixed(2));
console.log(scale(16, 1.25, [-1, 0, 1, 2, 3, 4]).join(" "));
```

Measure and leading in CSS.

```css
.container { max-width: 65ch; line-height: 1.5; font-size: 1rem; }
h1 { font-size: 2.441rem; line-height: 1.1; }
h2 { font-size: 1.563rem; line-height: 1.2; }
```

## Exercise

```js exercise id=scale
// Generate CSS variables --step-0.. up to n steps, in rem to 3 places, base 1rem.
function typeScale(r, n) {
  return [];
}
console.log(typeScale(1.25, 3).join("\n"));
```

```text expect id=scale
--step-0: 1.000rem
--step-1: 1.250rem
--step-2: 1.563rem
```

```js solution id=scale
function typeScale(r, n) {
  return Array.from({ length: n }, (_, i) => `--step-${i}: ${(r ** i).toFixed(3)}rem`);
}
console.log(typeScale(1.25, 3).join("\n"));
```

## Interview check

**Q: Why rem and not px for font size?**

> rem respects the user's browser font-size setting. px ignores it.

**Q: Ideal line length?**

> About 45 to 75 characters. Longer lines lose the return sweep.

**Q: Why tighter leading on headings?**

> Large text at 1.5 looks detached and loses its unity.

**Q: FOIT versus FOUT?**

> Invisible versus unstyled text during font load. swap gives FOUT; prefer readable text and match fallback metrics.

**Q: Unitless line height, why?**

> It scales with each element's font size, while a fixed length inherits badly.

