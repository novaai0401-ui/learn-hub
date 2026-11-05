---
title: A twelve-week study plan
description: A plan weighted to the current outline, with mock targets and a readiness calculator.
minutes: 8
objectives:
  - Schedule by domain weight
  - Set readiness criteria
  - Review wrong answers well
---

## Explain it like I'm 10

A study plan lays out what to study each week before the exam. Twelve weeks covers all topics, practice questions and full mock exams, with time to review weak areas.

Think of training for a race. You do not run the full distance on day one. You build up weekly, practise, rest, and do a full trial run before race day.

Tiny example: your last mock scores are 74%, 77% and 79%. The lesson's rule of thumb is 75% or more on two full mocks in a row, so the last two (77 and 79) say you are ready. PMI itself publishes no pass mark.

Words to know:
- **Study plan**: a schedule of topics and practice.
- **Mock exam**: a practice test under real conditions.
- **Weak area**: a topic with low practice scores.
- **Readiness**: how prepared you are to pass.
- **Spaced repetition**: reviewing topics over time to remember them.

## Plan

Your 35 hours count for eligibility; this plan is for passing. Assumes 10 hours a week.

| Weeks | Focus |
|---|---|
| 1 | Apply for eligibility; read the outline; diagnostic mock Part 1 |
| 2-3 | Modules 2-4: foundations, integration, scope |
| 4-5 | Schedule, cost, EVM |
| 6 | Quality, resources, comms, stakeholders |
| 7 | Risk, procurement |
| 8-9 | Agile and hybrid, 60% of the exam's approach mix |
| 10 | People and Business Environment scenarios |
| 11 | Mock Parts 2-6 under time |
| 12 | Review weak tasks; one full timed run; rest |

**Readiness target** (a rule of thumb, as PMI does not publish a pass mark): 75% or better on two consecutive full mocks. For each miss, name *why* the right answer beats the best wrong one.

```js run
const hrs = 120;
for (const [d, w] of [["People", .33], ["Process", .41], ["Business Environment", .26]]) console.log(d, Math.round(hrs * w));
```

## Exercise: readiness

```js exercise id=ready
const mocks = [68, 72, 76, 74, 77, 79];
// TODO print "ready" if the last two are both >=75 else "not ready", then the average of last 3 to 1 decimal
```
```text expect id=ready
ready
76.7
```
```js solution id=ready
const mocks = [68, 72, 76, 74, 77, 79];
const l = mocks.slice(-2);
console.log(l.every(x => x >= 75) ? "ready" : "not ready");
console.log((mocks.slice(-3).reduce((a, b) => a + b) / 3).toFixed(1));
```

## Interview check

**Q: How do you review a mock?**
> By reason for error: concept, reading, or technique.

**Q: Does memorizing processes work?**
> Less so. The exam is situational.

**Q: What should you do first?**
> Confirm eligibility and book a date.

**Q: Why time mocks?**
> Stamina over four hours is itself a skill.

**Q: Exam-day method?**
> Pace checkpoints, flag long ones, and use both breaks.
