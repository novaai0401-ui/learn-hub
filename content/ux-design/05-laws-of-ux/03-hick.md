---
title: Hick's law
description: Decision time grows with the log of the choices, and when that matters.
minutes: 11
objectives:
  - Compute Hick decision time
  - Explain why grouping beats a flat list
  - Know the limits of choice overload
---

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

