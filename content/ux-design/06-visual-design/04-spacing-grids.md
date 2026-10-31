---
title: Spacing and grids
description: The 8-point system, layout grids, alignment and baseline rhythm.
minutes: 11
objectives:
  - Apply a 4 or 8 point spacing scale
  - Compute grid column widths
  - Implement a grid in CSS
---

## Spacing scale

An **8-point** system uses multiples of 8 (with 4 for fine detail). It reduces decisions, keeps rhythm, and scales cleanly on
1.5x and 2x screens. Sizing rule: internal padding is at most the external gap.

## Layout grids

A grid has columns, gutters and margins. A common layout is 12 columns, because 12 divides by 2, 3, 4 and 6. Column width follows:

```text
col = (container - gutter * (n - 1) - margin * 2) / n
```

```js run
const col = (c, n, g, m) => (c - g * (n - 1) - m * 2) / n;
console.log(col(1200, 12, 24, 24));
console.log(col(375, 4, 16, 16));
```

```css
.container { display: grid; grid-template-columns: repeat(12, 1fr); gap: 24px; }
.card { grid-column: span 4; }
```

**Alignment** is the cheapest polish. Mixed centre and left alignment reads as an accident. Use left aligned text for
reading in LTR languages, and logical properties (`margin-inline-start`) for RTL.

## Exercise

```js exercise id=snap
// Snap arbitrary spacing to the nearest multiple of 8. Ties go up.
function snap(px) {
  return px;
}
console.log([3, 13, 12, 22].map(snap).join(" "));
```

```text expect id=snap
0 16 16 24
```

```js solution id=snap
function snap(px) {
  return Math.round(px / 8) * 8;
}
console.log([3, 13, 12, 22].map(snap).join(" "));
```

## Interview check

**Q: Why an 8-point grid?**

> Fewer decisions, consistent rhythm, easy scaling, and it matches tokens.

**Q: Why 12 columns?**

> Highly divisible.

**Q: Grid or flexbox?**

> Grid for two-dimensional page layout, flexbox for one-dimensional alignment.

**Q: Logical properties?**

> They make layouts adapt to writing direction.

**Q: Design has 13px spacing. What do you do?**

> Ask if it is intent. Usually snap to the token, and raise the pattern with the designer.

