---
title: Miller, Jakob and other laws
description: What Miller really said, why familiarity wins, and the rest of the laws of UX.
minutes: 12
objectives:
  - Correct the misuse of Miller's law
  - Apply Jakob's law to a redesign
  - Use Tesler, Postel and peak-end arguments carefully
---

## Explain it like I'm 10

Miller found that people can hold only a small number of items in short-term memory, about seven, give or take two. It is often misused as "menus must have seven items". Jakob's law says people expect your site to work like the sites they already use. There are many other laws of UX too.

It is like remembering a phone number. Ten digits in one string is hard; grouped as 98765 43210 it is easier. But a menu you can see does not need remembering, so the seven rule does not apply there.

Tiny example: a shop puts the cart icon at the bottom left, unlike every other shop, where it is top right. Users miss it, as Jakob's law predicts. Moving it to the usual place fixes it.

Words to know:
- Short-term memory: the small memory for things you are holding right now.
- Miller's law: people hold about seven items, plus or minus two, in short-term memory.
- Chunking: grouping items so they are easier to remember.
- Jakob's law: users prefer sites to work like others they know.
- Convention: a common way things are done.
- Peak-end rule: people judge an experience by its best or worst moment and its end.

## Miller

George Miller's 1956 paper is about short-term memory span of about 7 plus or minus 2 **chunks**. It does **not**
say menus need seven items: a menu is visible, so recognition applies and memory limit does not. Cowan's later
work puts the capacity closer to 4 chunks. Its valid use is **chunking**: a phone number shown in groups.

```js run
function chunk(s, size) {
  const parts = [];
  for (let i = 0; i < s.length; i += size) parts.push(s.slice(i, i + size));
  return parts.join(" ");
}
console.log(chunk("4111111111111111", 4));
```

## Jakob

Jakob's law: users spend most of their time on other sites, so they expect yours to work the same way. Do not
reinvent the cart icon, or the logo link. Spend novelty on what is unique. For a redesign, keep mental
models, offer a transition, and migrate gradually.

## The rest

| Law | Meaning |
|---|---|
| Tesler (conservation of complexity) | Complexity is moved, not removed. Someone carries it, and better the system |
| Postel (robustness) | Be liberal in input: accept phone formats |
| Peak-end rule | Experience is judged by peak and end. Fix the end of the flow |
| Aesthetic-usability effect | Attractive things are perceived as easier, which also hides problems in tests |
| Von Restorff | The different item is remembered. Use for one CTA |
| Serial position | First and last items are remembered best |
| Zeigarnik | Unfinished tasks stick. Progress bars use this |
| Goal gradient | Effort rises near a goal |
| Pareto | About 80% of use hits 20% of features |
| Occam | Prefer the simplest design that works |

## Exercises

```js exercise id=chunk
// Format a card number in groups of 4, stripping any non-digits first (Postel).
function fmt(s) {
  return s;
}
console.log(fmt("4111-1111 1111.1111"));
```

```text expect id=chunk
4111 1111 1111 1111
```

```js solution id=chunk
function fmt(s) {
  return s.replace(/\D/g, "").replace(/(.{4})(?=.)/g, "$1 ");
}
console.log(fmt("4111-1111 1111.1111"));
```

## Interview check

**Q: Should a nav have at most seven items?**

> Miller does not imply that. It is about holding things in memory, while menus are visible. Limit items for scanning and priority reasons.

**Q: State Jakob's law and when to break it.**

> Users expect your product to work like others. Break it only where the benefit is clearly worth relearning, and test it.

**Q: What is Tesler's law?**

> Every system has irreducible complexity, and the question is who bears it. Auto-detecting a timezone moves it to engineering.

**Q: How do you use the peak-end rule?**

> Invest in the critical moment and the finish: success screens and recovery from failure.

**Q: Aesthetic-usability effect's danger?**

> Pretty prototypes draw kinder feedback, so tests under-report problems.
