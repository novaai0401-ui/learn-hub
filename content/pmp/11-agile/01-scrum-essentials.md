---
title: Agile values and Scrum
description: Values and roles, events, artifacts, servant leadership and the PM's place.
minutes: 11
objectives:
  - Name roles, events and artifacts
  - Explain servant leadership
  - Spot Scrum anti-patterns
---

## Explain it like I'm 10

Agile values working in short cycles, close teamwork with customers and adapting to change. Scrum is the most used agile framework, with set accountabilities, events and artifacts. The PMP tests how agile fits alongside traditional project management.

Think of building with Lego. Build a small model, show friends, add what they like, repeat. Scrum gives that loop a fixed rhythm and clear jobs.

Tiny example: a stakeholder asks a Developer to add a feature mid-Sprint. The right answer is to send it to the Product Owner, who decides its place in the backlog.

Words to know:
- **Agile Manifesto**: four values and twelve principles behind agile.
- **Scrum**: a framework with Sprints, roles and events.
- **Product Owner**: decides what to build next.
- **Scrum Master**: helps the team use Scrum well.
- **Sprint**: a fixed time-box, one month or less.
- **Servant leadership**: leading by supporting the team.

## Essentials

Agile values people, working product, collaboration and responding to change, *over* process, documents, contracts and fixed plans. The right side still has value.

**Scrum accountabilities:** Product Owner (value, backlog order), Scrum Master (effectiveness, removes impediments, coaches), Developers (build, self-manage). **Events:** Sprint, Planning, Daily Scrum, Review, Retrospective. **Artifacts:** Product Backlog, Sprint Backlog, Increment, with commitments of product goal, sprint goal and definition of done.

**Servant leadership:** shield the team, remove impediments, coach, and let the team decide. On exam scenarios, a blocked team is coached to solve what it can; the PM removes what it cannot.

```js run
const box = weeks => ({ planning: weeks * 2, review: weeks, retro: weeks * .75 });
console.log(box(2));
```

A one-month sprint has maximums of 8, 4 and 3 hours. The cell scales those by weeks, treating a month as four, so a two-week sprint gets 4, 2 and 1.5 hours. The Scrum Guide sets the monthly maximums and says shorter sprints are usually shorter; the scaling is a convention.

## Exercise: who owns it?

```js exercise id=who
const owner = {}; // TODO map: "backlog order","removing impediments","estimates","sprint plan task breakdown"
for (const k of ["backlog order", "removing impediments", "estimates", "sprint plan task breakdown"]) console.log(owner[k]);
```
```text expect id=who
Product Owner
Scrum Master
Developers
Developers
```
```js solution id=who
const owner = { "backlog order": "Product Owner", "removing impediments": "Scrum Master", estimates: "Developers", "sprint plan task breakdown": "Developers" };
for (const k of ["backlog order", "removing impediments", "estimates", "sprint plan task breakdown"]) console.log(owner[k]);
```

## Going deeper: beyond the basics

**Agile principles:** satisfy customers through early delivery, welcome change, deliver often, work together daily, trust motivated people, measure by working product, keep a sustainable pace, pursue technical excellence, keep things simple, let teams organize, and reflect regularly.

**XP practices:** pairing, test-driven development, continuous integration, refactoring. **Lean:** eliminate waste, build quality in, defer commitment. **Definition of ready** is optional but useful. The 2020 Scrum Guide says **accountabilities** and **Developers**, not roles and team members. Sprint maximum is one month. Daily Scrum is 15 minutes.

**Where a PM fits:** often as a delivery lead, coordinating dependencies, budget, vendors, risks and governance, while avoiding directing team tasks. On the exam, the term "project manager" appears in agile scenarios: treat them as servant leaders.

**Anti-patterns:** Scrum Master as task assigner, product owner by committee, sprint as a mini-waterfall, or no increment at review.

## Interview check

**Q: Stakeholder emails a developer mid-sprint with new work?**
> Route it to the Product Owner for the backlog.

**Q: Is the daily a status meeting?**
> No. Developers inspect progress toward the sprint goal and adapt.

**Q: Who cancels a sprint?**
> The Product Owner, if the sprint goal becomes obsolete.

**Q: Does Scrum have a PM?**
> No such role. A PM may act as servant leader, or work at the program and governance level.

**Q: Retro keeps surfacing the same issues?**
> Commit to one concrete improvement, assign an owner, and track it in the next sprint.
