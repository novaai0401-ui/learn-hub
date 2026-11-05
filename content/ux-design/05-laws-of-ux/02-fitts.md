---
title: Fitts's law
description: The maths of pointing, and why it decides target size and placement.
minutes: 13
objectives:
  - Compute movement time with the Shannon formulation
  - Explain edges, corners and pie menus
  - Say where Fitts does not apply
---

## Explain it like I'm 10

Fitts's law says the time to point at something depends on how far away it is and how big it is. Big, close targets are quick. Small, far ones are slow. This decides button sizes and where to put them.

It is like throwing a beanbag into a bucket. A big bucket near you is easy. A tiny cup across the room is hard. Screen edges are like walls that stop the pointer, so a target on the edge acts as if it were very deep.

Tiny example: the time grows with the logarithm of distance divided by size, plus one. Doubling a button's width cuts that difficulty about as much as halving the distance. A tiny 16-pixel close button far from the user's pointer is slow; making it bigger helps.

Words to know:
- Fitts's law: pointing time depends on distance and target size.
- Target: the thing you are trying to click or tap.
- Distance: how far the pointer must travel.
- Width: the size of the target along the direction of movement.
- Logarithm: a maths function that grows slowly; each doubling adds the same amount.
- Index of difficulty: the number Fitts's law calculates for a target.

## The law

Time to reach a target grows with distance and shrinks with width. The Shannon form:

```text
MT = a + b * log2(D / W + 1)
ID = log2(D / W + 1)   index of difficulty in bits
```

`a` and `b` are device constants measured empirically. Only the ratio D/W matters: doubling both changes nothing.
For a far target, doubling D adds close to 1 bit and doubling W removes close to 1 bit; doubling D always costs
slightly more than doubling W saves. Fitts's 1954 form was `log2(2D/W)`; the Shannon form is MacKenzie's.

```js run
const mt = (D, W, a = 0.1, b = 0.15) => a + b * Math.log2(D / W + 1);
console.log("small far ", mt(800, 16).toFixed(3));
console.log("large far ", mt(800, 64).toFixed(3));
console.log("small near", mt(100, 16).toFixed(3));
```

## Consequences

- Make primary actions big, and put them close to where the pointer already is.
- Screen **edges and corners** act as infinite-width targets for a mouse, since the cursor stops there. Hence the macOS menu bar.
- Pie and context menus put choices at distance near zero.
- Extend hit areas with padding, not by resizing the glyph: `::before` or padding on an icon button.
- Keep destructive actions away from frequent ones, which is Fitts used in reverse.
- WCAG 2.5.8 sets a 24 CSS pixel minimum. Touch guidance is larger: Apple 44 pt, Material 48 dp.

Fitts models rapid aimed movement. It does not cover decision time or keyboard navigation, and on touch screens
the finger's imprecision matters, so effective width is smaller.

## Exercises

```js exercise id=fitts
// Compute ID (bits) and MT with a=0.1, b=0.15, to 3 decimals.
function fitts(D, W) {
  return { id: 0, mt: 0 };
}
const r = fitts(300, 100);
console.log(r.id.toFixed(3), r.mt.toFixed(3));
```

```text expect id=fitts
2.000 0.400
```

```js solution id=fitts
function fitts(D, W) {
  const id = Math.log2(D / W + 1);
  return { id, mt: 0.1 + 0.15 * id };
}
const r = fitts(300, 100);
console.log(r.id.toFixed(3), r.mt.toFixed(3));
```

```js exercise id=fitts-width
// Width needed to hit target MT at distance D. Invert the formula.
function widthFor(D, mt, a = 0.1, b = 0.15) {
  return 0;
}
console.log(widthFor(300, 0.4).toFixed(1));
```

```text expect id=fitts-width
100.0
```

```js solution id=fitts-width
function widthFor(D, mt, a = 0.1, b = 0.15) {
  return D / (2 ** ((mt - a) / b) - 1);
}
console.log(widthFor(300, 0.4).toFixed(1));
```

## Interview check

**Q: State Fitts's law.**

> Movement time is a + b log2(D/W + 1).

**Q: Why are screen corners fast?**

> The cursor stops at the edge, so effective width is unbounded.

**Q: Why is it not just about big buttons?**

> Distance counts too, and a target must also be separated from dangerous neighbours.

**Q: How do you enlarge an icon button's target?**

> Padding or a pseudo-element, so the hit box grows while the visual size stays.

**Q: Does it apply to keyboard users?**

> No. Their cost is tab stops, so skip links and shortcuts matter instead.

