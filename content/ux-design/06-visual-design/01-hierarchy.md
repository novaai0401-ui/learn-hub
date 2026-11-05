---
title: Visual hierarchy
description: Directing attention with size, weight, colour, space and position.
minutes: 11
objectives:
  - List the levers of hierarchy
  - Use reading patterns and the squint test
  - Critique a screen on hierarchy
---

## Explain it like I'm 10

Visual hierarchy is arranging a screen so people see the most important thing first, then the next. You control this with size, boldness, colour, space around things, and where they are placed.

It is like a newspaper front page. The big headline grabs you first. Then the photo. Then smaller headlines. Then the small print. If everything were the same size, you would not know where to start.

Tiny example: a checkout has one big bright "Pay now" button and a small grey "Back" link. Your eye goes to "Pay now" first. If both were big and bright, people would hesitate. Looking at the page through squinted eyes shows which parts stand out.

Words to know:
- Visual hierarchy: ordering elements by importance.
- Weight: how bold text or shapes are.
- Contrast: difference between elements, like dark on light.
- White space: empty space around elements.
- Focal point: where the eye lands first.
- Primary action: the main thing you want users to do.

## Levers

Size, weight, colour and contrast, spacing, position, and alignment. Hierarchy answers: what is the one thing to
see first, second, third? If everything is emphasised, nothing is. Limit a view to one primary action.

**Reading patterns**: F-pattern on text-heavy pages (NN/g eye tracking found it, and considers it a failure
mode where people miss content), Z-pattern on sparse pages, and layer-cake for pages with clear headings. Front-load
key words in headings.

**CRAP** (Robin Williams): contrast, repetition, alignment, proximity. The **squint test**: blur your eyes, and
whatever remains visible is your hierarchy.

This block shows how button rank is shown with style rather than size.

```html
<button style="background:#be123c;color:#fff;border:0;padding:10px 18px;border-radius:6px">Pay now</button>
<button style="background:none;border:1px solid #999;padding:10px 18px;border-radius:6px">Save for later</button>
<button style="background:none;border:0;text-decoration:underline">Cancel</button>
```

```js run
// A rough emphasis score to compare elements.
const score = e => e.size * e.weight * e.contrast;
const els = [["Title", { size: 32, weight: 7, contrast: 12 }], ["Body", { size: 16, weight: 4, contrast: 10 }], ["Meta", { size: 12, weight: 4, contrast: 4.6 }]];
for (const [n, e] of els) console.log(n, Math.round(score(e)));
```

## Exercise

```js exercise id=rank
// Return true if exactly one button on the view is "primary".
function ok(buttons) {
  return false;
}
console.log(ok(["primary", "secondary"]), ok(["primary", "primary"]));
```

```text expect id=rank
true false
```

```js solution id=rank
function ok(buttons) {
  return buttons.filter(b => b === "primary").length === 1;
}
console.log(ok(["primary", "secondary"]), ok(["primary", "primary"]));
```

## Interview check

**Q: How do you establish hierarchy without changing size?**

> Weight, colour, contrast, space and position.

**Q: What is the F-pattern and what do you do about it?**

> Users scan top and left on text-heavy pages. Front-load headings and use structure so they find more.

**Q: Squint test?**

> Blur the page to see which elements dominate.

**Q: Two primary buttons?**

> Choose one. Two signal the team did not decide the priority.

**Q: Is white space wasted?**

> No. It groups, separates and lifts comprehension.

