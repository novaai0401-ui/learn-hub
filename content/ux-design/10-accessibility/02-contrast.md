---
title: Contrast maths
description: The WCAG relative luminance and contrast ratio formulas, implemented.
minutes: 13
objectives:
  - Implement relative luminance and contrast ratio
  - Apply AA and AAA thresholds
  - Explain limits of the formula and APCA
---

## Explain it like I'm 10

Text must stand out enough from its background to be readable, especially for people with low vision. WCAG uses a formula to calculate contrast between two colours, giving a ratio from 1 to 1, no contrast, up to 21 to 1, black on white.

It is like writing on a chalkboard. White chalk on a dark board is easy to read. Light grey chalk on a light grey board is not. The formula measures how far apart the brightness of the two is.

Tiny example: normal text needs at least 4.5 to 1 for level AA. Large text needs at least 3 to 1. Black on white is 21 to 1. A pale grey on white might be only 2.5 to 1 and fail.

Words to know:
- Contrast ratio: how different two colours' brightness is.
- Relative luminance: a colour's brightness as the eye sees it, from 0 for black to 1 for white.
- sRGB: the standard colour space for screens.
- Gamma: a curve that maps stored colour values to real light.
- AA and AAA: WCAG levels; AA needs 4.5 to 1 for normal text.
- Large text: about 24 pixels, or about 18.7 pixels if bold.

## Formula

For each sRGB channel `c` in 0..1, linearise, then weigh:

```text
lin(c) = c / 12.92                  if c <= 0.04045
       = ((c + 0.055) / 1.055)^2.4  otherwise
L = 0.2126 R + 0.7152 G + 0.0722 B
ratio = (Llight + 0.05) / (Ldark + 0.05)
```

The ratio spans 1:1 to 21:1. Thresholds:

| Item | AA | AAA |
|---|---|---|
| Normal text | 4.5 | 7 |
| Large text (24px, or 18.66px bold) | 3 | 4.5 |
| UI components and graphics (1.4.11) | 3 | none |

Logos, incidental text and disabled controls are exempt. Ratios are not rounded up: 4.499 fails. Before May 2021 the definition used 0.03928; W3C corrected it to 0.04045 and notes no practical effect.

**APCA**, developed for a possible future WCAG, models polarity and font size better, because WCAG 2 misjudges some dark-mode pairs. It is not a conformance requirement today.

```js run
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
console.log(lum([255, 255, 255]).toFixed(4), lum([118, 118, 118]).toFixed(4), lum([0, 0, 0]).toFixed(4));
```

## Exercises

```js exercise id=contrast
// Full WCAG contrast calculator for hex pairs, to 2 places.
function contrast(a, b) {
  return 0;
}
console.log(contrast("#000000", "#ffffff").toFixed(2));
console.log(contrast("#767676", "#ffffff").toFixed(2));
console.log(contrast("#777777", "#ffffff").toFixed(2));
```

```text expect id=contrast
21.00
4.54
4.48
```

```js solution id=contrast
function contrast(a, b) {
  const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = h => { const n = parseInt(h.slice(1), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
console.log(contrast("#000000", "#ffffff").toFixed(2));
console.log(contrast("#767676", "#ffffff").toFixed(2));
console.log(contrast("#777777", "#ffffff").toFixed(2));
```

`#767676` is the famous lightest grey passing AA on white; one step lighter fails.

```js exercise id=grade
// Grade a ratio for text: "AAA", "AA", "AA-large" (only large passes), or "fail".
function grade(r) {
  return "";
}
console.log([7.1, 4.5, 3.2, 2.9].map(grade).join(" "));
```

```text expect id=grade
AAA AA AA-large fail
```

```js solution id=grade
function grade(r) {
  return r >= 7 ? "AAA" : r >= 4.5 ? "AA" : r >= 3 ? "AA-large" : "fail";
}
console.log([7.1, 4.5, 3.2, 2.9].map(grade).join(" "));
```

## Interview check

**Q: What are the AA contrast thresholds?**

> 4.5:1 for text, 3:1 for large text and for UI parts.

**Q: Why linearise?**

> sRGB values are gamma encoded, while luminance is linear in light.

**Q: Why is green weighted most?**

> Human vision is most sensitive to it.

**Q: Is grey placeholder text exempt?**

> No, it must meet 4.5:1. The exemptions are inactive controls, decoration and logos.

**Q: What is APCA?**

> A perceptual contrast model that accounts for polarity and weight, not yet normative.

