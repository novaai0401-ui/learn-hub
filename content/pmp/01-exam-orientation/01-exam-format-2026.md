---
title: The PMP exam after July 2026
description: Domains, weightings, question counts, timing, question types and the approach mix, taken from PMI's own July 2026 outline.
minutes: 12
objectives:
  - State the current domains, weights, counts and time from memory
  - Compute a per-question time budget
  - Spot outdated advice written for the old exam
---

## Explain it like I'm 10

The PMP is a well-known exam for project managers. In July 2026 it changed: fewer tasks to know, more weight on the business world around a project, and more agile and hybrid questions. Knowing the format helps you plan your time and avoid surprises on exam day.

Think of a school test where the teacher announces, "This year there are more questions on the real world and fewer on memorised steps." You would study differently.

Tiny example: 180 questions in 240 minutes is about 1.3 minutes each. After 45 questions at an even pace you should be near minute 60, after 90 near minute 120.

Words to know:
- **PMP**: Project Management Professional, a certification from PMI.
- **PMI**: the Project Management Institute, which runs the exam.
- **Exam content outline**: PMI's official list of what the exam covers.
- **Domain**: a big area of the exam: People, Process, or Business Environment.
- **Pretest question**: an unscored question PMI is trying out.
- **Case-study question**: a longer scenario with several questions about it.

## What changed, and when

Facts in this lesson come from PMI's *PMP Examination Content Outline, July 2026* (read 2026-10-31). The new exam went live on **9 July 2026** according to several training providers; PMI's document itself is labelled "July 2026". Anything written before that date describes a different exam.

| Item | Old exam (2021 outline) | Exam from July 2026 |
|---|---|---|
| People | 42% | **33%** |
| Process | 50% | **41%** |
| Business Environment | 8% | **26%** |
| Tasks | 35 | **26** (8 + 10 + 8) |
| Questions | 180 | **180** (170 scored, 10 unscored pretest) |
| Time | 230 min | **240 min** |
| Breaks | Two, 10 min | Two, 10 min |
| Approach mix | about 50/50 | **about 40% predictive, 60% agile plus hybrid** |

The biggest shift is Business Environment, which more than triples. Governance, compliance, change control, risk, impediments and external change all live there now, and PMI's introduction names AI and sustainability as trends that shaped the job analysis.

## Breaks are positional

The first break comes **after the case-study section**, and the second about midway through the independent questions. Once you start a break you cannot go back. Some prep sites still quote "after question 60 and 120", which does not match PMI's wording. PMI also says online-proctored candidates should read a specific section on breaks, so check the current handbook for your delivery mode.

## Question types

PMI lists: case or scenario (new), graphic-based (new), multiple choice single response, multiple response, matching, enhanced matching, point and click, and pull-down list. Matching, enhanced matching, point and click and pull-down are computer-test only. PMI says the mix may vary by form, and gives no published pass mark in the outline.

```js run
// Time budget: what you actually have per question.
const total = 240, qs = 180;
console.log(`Seconds per question: ${(total * 60 / qs).toFixed(1)}`);
for (const [d, w] of [["People", .33], ["Process", .41], ["Business Environment", .26]])
  console.log(`${d}: about ${Math.round(w * 170)} of 170 scored`);
```

## Exercise: pace checkpoints

Long case questions eat time, so plan checkpoints. Print the elapsed minutes you should have reached after each 45 questions at an even pace.

```js exercise id=pace
const total = 240, qs = 180;
// TODO print "Q45: 60 min" style lines for 45, 90, 135, 180
```
```text expect id=pace
Q45: 60 min
Q90: 120 min
Q135: 180 min
Q180: 240 min
```
```js solution id=pace
const total = 240, qs = 180;
for (let q = 45; q <= qs; q += 45) console.log(`Q${q}: ${q * total / qs} min`);
```

## Interview check

**Q: What are the current PMP domain weights?**
> People 33%, Process 41%, Business Environment 26%, under the July 2026 outline.

**Q: How many questions count?**
> 170 of 180. Ten are unmarked pretest questions, so treat every question as scored.

**Q: What is the approach mix?**
> About 40% predictive, with the other 60% shared between adaptive and hybrid, spread through all domains.

**Q: Why does the outline say it differs from the PMBOK Guide?**
> The outline comes from a job task analysis of what practitioners do. The Guide is a body of knowledge. The exam tests judgement in scenarios, not recall of the book.

**Q: What should a candidate distrust in older prep material?**
> The 42/50/8 weights, 230 minutes, 35 tasks, and any advice that Business Environment can be skipped.
