---
title: Rapid-fire drill
description: Short answers, fast.
minutes: 12
objectives:
  - Recall numbers and definitions in seconds
---

## Explain it like I'm 10

This lesson is a fast drill of short UX questions with short answers. It makes key facts and numbers come to mind instantly in an interview.

It is like times-table practice. You go quickly, over and over, until the answers are automatic.

Tiny example: "Minimum contrast for normal text at AA?" 4.5 to 1. "What does INP measure?" How quickly the page responds to input; good is 200 milliseconds or less. "What does Fitts's law predict?" Pointing time grows with distance and shrinks with target size. "How do you score SUS?" Adjust each answer, add them, multiply by 2.5.

Words to know:
- Rapid-fire: many quick questions answered fast.
- Contrast ratio: how different two colours' brightness is.
- INP: interaction to next paint, a responsiveness metric.
- Fitts's law: pointing time depends on distance and size.
- SUS: System Usability Scale.
- Drill: repeated practice to build speed.

| Prompt | Answer |
|---|---|
| AA text contrast | 4.5:1 |
| AA large text | 3:1 |
| UI component contrast | 3:1 |
| Target size AA | 24 CSS px |
| LCP good | 2.5 s |
| INP good | 200 ms |
| CLS good | 0.1 |
| Assessment percentile | p75 |
| SUS average | 68 |
| Nielsen problem rate | 31% |
| Response limits | 0.1, 1, 10 s |
| Fitts formula | a + b log2(D/W + 1) |
| Hick formula | b log2(n + 1) |
| Miller | 7 plus or minus 2 chunks |
| Measure | 45 to 75 characters |
| New 2.2 criteria | 9 |
| HEART | Happiness, Engagement, Adoption, Retention, Task success |
| Severity scale | 0 to 4 |

```js run
const cards = [["AA text", 4.5], ["SUS average", 68], ["INP good", 200]];
cards.forEach(([q, a], i) => console.log(`${i + 1}. ${q} = ${a}`));
```

## Exercise

```js exercise id=flash
// Return prompts where answer is wrong.
const key = { aa: 4.5, sus: 68, inp: 200 };
function wrong(ans) {
  return [];
}
console.log(wrong({ aa: 4.5, sus: 70, inp: 100 }).join(" "));
```

```text expect id=flash
sus inp
```

```js solution id=flash
const key = { aa: 4.5, sus: 68, inp: 200 };
function wrong(ans) {
  return Object.keys(key).filter(k => ans[k] !== key[k]);
}
console.log(wrong({ aa: 4.5, sus: 70, inp: 100 }).join(" "));
```

## Interview check

**Q: Why memorise numbers?**

> They show fluency, and let you reason quickly in reviews.

**Q: Which number do people get wrong most?**

> Target size: 24 is AA (2.5.8), and 44 is AAA (2.5.5).

**Q: Is INP a lab metric?**

> No, field.

**Q: Does 68 mean pass?**

> It is an average benchmark, not a pass line.

**Q: FID still used?**

> Replaced by INP in March 2024.

