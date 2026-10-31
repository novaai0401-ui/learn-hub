---
title: Rapid-fire drill
description: Short answers, fast.
minutes: 12
objectives:
  - Recall numbers and definitions in seconds
---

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

