---
title: Velocity and forecasting
description: What velocity is for, ranges rather than single numbers, and capacity planning.
minutes: 11
objectives:
  - Compute velocity and a range
  - Use yesterday's weather
  - Adjust for capacity
---

## Explain it like I'm 10

Velocity is how much work a team usually finishes in a Sprint, measured in the same units they estimate in. It helps the team forecast how much they might do next, but it is only for the team's own planning, never for comparing teams.

Think of how many pages you read each evening. If it's about 20, a 100-page book takes about 5 evenings. Your friend's 40 pages is not "better"; their pages may be smaller.

Tiny example: the last 3 Sprints were 18, 22 and 20 points, so the average is 20. If 2 of 5 people are away next Sprint, plan for roughly 12.

Words to know:
- **Velocity**: points completed per Sprint.
- **Rolling mean**: the average of the last few Sprints.
- **Capacity**: how much time people actually have this Sprint.
- **Forecast**: a likely range, not a promise.
- **Misuse**: turning velocity into a target, which leads to inflated estimates.

## Velocity

Velocity is points of Done work in a Sprint. It is a planning aid for that team, not a performance score, and it is not in the Scrum Guide. Unfinished work earns zero. Use the last few Sprints (**yesterday's weather**), and forecast a **range**, because a single number hides variance.

```js run
const v = [22, 30, 25, 28, 20];
const mean = v.reduce((a, b) => a + b) / v.length;
const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (v.length - 1));
const sorted = [...v].sort((a, b) => a - b);
console.log(`mean ${mean}, sd ${sd.toFixed(2)}, low ${sorted[0]}, high ${sorted[4]}`);
const backlog = 200;
console.log(`sprints: ${Math.ceil(backlog / sorted[4])} to ${Math.ceil(backlog / sorted[0])}`);
```

Capacity adjusts for leave: if a Sprint has 80% of the normal person-days, plan about 80% of the average.

## Exercise: capacity

Average velocity 25 from 50 person-days (0.5 pts per day). Next Sprint has 40 person-days. Print the forecast.

```js exercise id=cap
const pts = 25, days = 50, next = 40;
console.log(0);
```

```text expect id=cap
20
```

```js solution id=cap
const pts = 25, days = 50, next = 40;
console.log(pts / days * next);
```

## Exercise: rolling mean

Print the mean of the last three values of [10, 20, 30, 40, 50].

```js exercise id=roll
const v = [10, 20, 30, 40, 50];
console.log(0);
```

```text expect id=roll
40
```

```js solution id=roll
const v = [10, 20, 30, 40, 50];
console.log(v.slice(-3).reduce((a, b) => a + b) / 3);
```

## Interview check

**Q: Velocity fell 20%. Is that bad?**
> Not necessarily. Ask why: holidays, new member, complexity, or more honest DoD. Trends matter more than a single number.

**Q: Can a manager set a velocity goal?**
> It should not be a target. By Goodhart's law it will inflate, and quality suffers.

**Q: Do partially done items count?**
> No. Done or not. Counting 80% hides risk and breaks transparency, since the last 20% is often the hardest. The item goes back to the Product Backlog, and points count in the Sprint it becomes Done.

**Q: A new team has no velocity. How do you plan?**
> Run a Sprint or two; estimate capacity by tasks; the first numbers are unstable.

**Q: Why give a range rather than a date?**
> It communicates uncertainty honestly and pushes the conversation to scope. A range also invites a useful question: which scope would bring the date earlier? Update it as data arrives.
