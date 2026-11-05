---
title: Hick's law
description: Decision time grows with the log of the choices, and when that matters.
minutes: 11
objectives:
  - Compute Hick decision time
  - Explain why grouping beats a flat list
  - Know the limits of choice overload
---

## Explain it like I'm 10

Hick's law says that the more choices you have, the longer it takes to decide, but the time grows slowly, not in direct proportion. It matters most when choices are unfamiliar and equal. For well-known lists, like alphabetical ones, people scan quickly.

It is like an ice-cream shop. Three flavours: quick choice. Thirty: slower, but not ten times slower. And if you always pick chocolate, the number of flavours hardly matters.

Tiny example: decision time grows with the logarithm of the number of choices plus one. Going from 1 to 3 choices doubles the term; going from 3 to 7 adds the same step again, so each doubling of choices adds a fixed bit of time. Surprise: one menu of 16 is quicker by this maths than two menus of 4. Grouping helps only when it lets people scan faster, which Hick's law does not measure.

Words to know:
- Hick's law, or Hick-Hyman law: decision time grows with the log of the number of choices.
- Choice: one option a user can pick.
- Logarithm: a slowly growing maths function.
- Progressive disclosure: showing basic options first, more on request.
- Chunking: grouping items into meaningful sets.
- Familiarity: how well users already know the options.

## The law

```text
T = b * log2(n + 1)
```

It applies to equally likely choices. Doubling options adds a constant, so it is logarithmic. With unequal
probabilities, the time follows the entropy of the choices, so a sensible default costs little.

```js run
const hick = (n, b = 0.2) => b * Math.log2(n + 1);
for (const n of [2, 4, 8, 16, 32]) console.log(n, hick(n).toFixed(3));
```

## Applications and limits

- Reduce, chunk, and use progressive disclosure.
- Highlight a recommended default.
- Hick models choosing among known options. When a user **scans** an unordered list, time is closer to
  linear, which is why long dropdowns are slow, and a search box beats them. Sorting helps, since an ordered list can be searched by narrowing.
- Choice overload evidence (the jam study) has not replicated reliably, so treat "too many options" as context-dependent.
- Do not hide things only to shrink a count: more clicks with less information can be worse.

## Exercise

```js exercise id=hick
// Compare one menu of 16 against two steps of 4 then 4 (b=0.2). Print flat and nested to 3 places.
function compare() {
  return [0, 0];
}
console.log(compare().map(x => x.toFixed(3)).join(" "));
```

```text expect id=hick
0.817 0.929
```

```js solution id=hick
function compare() {
  const h = n => 0.2 * Math.log2(n + 1);
  return [h(16), h(4) * 2];
}
console.log(compare().map(x => x.toFixed(3)).join(" "));
```

The flat menu wins on pure Hick time. That is the surprise: nesting does not help the maths, and it adds pointing
time. Grouping helps when it makes scanning possible, which Hick does not model.

## Interview check

**Q: State Hick's law.**

> Decision time grows with log2 of options plus one, for equally likely choices.

**Q: Does it mean fewer options is always better?**

> No. Hierarchy adds steps. Well-organised large menus can beat deep ones.

**Q: Long country dropdown?**

> Scanning, not choosing, dominates. Use a searchable combobox, with a detected default.

**Q: How do defaults relate?**

> They lower expected decision cost and carry ethical weight, because most people keep them.

**Q: Is choice overload settled science?**

> No; replications are mixed. It depends on expertise and how options are structured.

