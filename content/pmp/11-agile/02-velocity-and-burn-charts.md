---
title: Velocity, capacity and burn charts
description: Sprint forecasting, capacity adjustment, and reading burndown and burnup.
minutes: 12
objectives:
  - Forecast sprints remaining
  - Adjust capacity
  - Read burn charts
---

## Explain it like I'm 10

Velocity measures how much work an agile team finishes per Sprint. Capacity adjusts for who is available. Burn charts show progress visually. AgileEVM applies earned value ideas to agile work.

Think of reading a book. If you read 20 pages a night and have 100 pages left, you will finish in about 5 nights. A chart of pages left each night is a burndown.

Tiny example: average velocity 25, backlog 200 points, so 8 Sprints. If 2 of 5 people are away, capacity is about 60%, so plan about 15 points.

Words to know:
- **Velocity**: story points finished per Sprint.
- **Capacity**: available working time.
- **Burndown chart**: work remaining over time.
- **Burnup chart**: work completed and total scope over time.
- **AgileEVM**: earned value measured with story points and releases.

## Maths

**Velocity:** points finished per sprint, use a rolling average. Only done work counts. It is a team's forecasting tool, never a cross-team comparison. Sprints left = ceil(remaining / velocity). Capacity scale: velocity × available / normal person-days.

**Burndown** shows remaining work; a flat line means nothing finished. **Burnup** shows done against total, exposing scope growth.

```js run
const v = [28, 32, 30];
const avg = v.reduce((a, b) => a + b) / v.length;
console.log(avg, Math.ceil(240 / avg));
```

## Exercise: forecast

Average the last 3 sprints. Forecast next sprint scaled for capacity. Sprints to finish 200 points at average. Cost at 45000 per sprint.

```js exercise id=vel
const hist = [20, 26, 30, 28, 32], normalDays = 50, availableDays = 40;
// TODO
```
```text expect id=vel
average 30
next 24
sprints 7
cost 315000
```
```js solution id=vel
const hist = [20, 26, 30, 28, 32], normalDays = 50, availableDays = 40;
const a = hist.slice(-3).reduce((x, y) => x + y) / 3;
const s = Math.ceil(200 / a);
console.log("average " + a);
console.log("next " + a * availableDays / normalDays);
console.log("sprints " + s);
console.log("cost " + s * 45000);
```

## Exercise: AgileEVM

Release of 300 points, budget 900000, 150 points planned, 120 done, 330000 spent. Compute percent done, EV, CPI, SPI.

```js exercise id=aevm
// TODO
```
```text expect id=aevm
EV 360000
CPI 1.09
SPI 0.80
```
```js solution id=aevm
const ev = 120 / 300 * 900000, cpi = ev / 330000, spi = 120 / 150;
console.log("EV " + Math.round(ev));
console.log("CPI " + cpi.toFixed(2));
console.log("SPI " + spi.toFixed(2));
```

## Going deeper: forecasting well

**Story points** are relative size, combining effort, complexity and doubt. Planning poker draws out assumptions. A Fibonacci-like scale discourages false precision. Use **yesterday's weather** (recent average), and give a range from your lowest and highest of the last few sprints: 200 points at 25 to 35 per sprint is 6 to 8 sprints.

**Cumulative flow diagrams** show band widths: a widening band is a growing queue. **Throughput forecasting** (items per week, Monte Carlo on history) needs no estimates, and suits Kanban.

AgileEVM simplifies by assuming stable points and scope; changed scope breaks it, so reset the plan at release replans.

## Interview check

**Q: Management wants velocity to rise 20%.**
> Velocity is relative, so it gets inflated. Aim for outcomes and remove waste instead.

**Q: Burndown flat then cliff?**
> Work batched or finished late. Slice smaller.

**Q: Burnup total rising?**
> Scope added. Discuss trade-offs.

**Q: 80% of a story done: credit?**
> None. It is done or not done.

**Q: Velocity of a new team?**
> Unknown. Use capacity first, and forecast with a range after a few sprints.
