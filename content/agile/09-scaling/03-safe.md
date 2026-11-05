---
title: SAFe
description: Agile Release Trains, PI Planning, roles and critiques.
minutes: 10
objectives:
  - Describe an ART and PI Planning
  - Give a balanced critique
---

## Explain it like I'm 10

SAFe, the Scaled Agile Framework, is a detailed framework for running agile across large organisations. It groups teams into Agile Release Trains that plan together every few months in a big event, PI Planning.

Think of a train with many carriages. Each carriage is a team, but they all leave together, on the same timetable, toward the same destination.

Tiny example: at the end of PI Planning, everyone votes their confidence with fingers, 1 to 5. If the average is 3 or more, the plan is accepted; low votes trigger a discussion.

Words to know:
- **Agile Release Train (ART)**: a long-lived group of teams, often 50 to 125 people.
- **Planning Interval (PI)**: a planning period, usually 8 to 12 weeks; before SAFe 6.0 it was called Program Increment.
- **PI Planning**: a large event where all teams plan together.
- **Release Train Engineer**: the facilitator for the train.
- **Confidence vote**: a quick show of how sure people are about the plan.
- **Criticism**: some say SAFe adds heavy process.

## SAFe

From Dean Leffingwell and Scaled Agile. Teams join an **Agile Release Train** (ART), a long-lived team of about 50 to 125 people that plans and delivers on a shared cadence.

- **Planning Interval (PI)**, called Program Increment before SAFe 6.0, usually lasts 8 to 12 weeks. A common shape is four development iterations plus an **Innovation and Planning (IP)** iteration.
- **PI Planning** is normally a two-day event: business context, team breakouts, draft plans, team PI objectives, dependencies shown on the ART planning board (formerly the program board), risks, and a confidence vote.
- **ART roles**: the **Release Train Engineer** facilitates the train and is like a chief Scrum Master. **Product Management** owns the ART backlog and **System Architect** the technical direction. **Business Owners** assign value to objectives. At team level there is a **Scrum Master/Team Coach** and a Product Owner.
- **Inspect and Adapt** closes the PI with a demo, quantitative review and problem-solving workshop.
- **Configurations**: Essential, Large Solution, Portfolio and Full. Large Solution adds coordination across ARTs for very large systems; Portfolio adds **Lean Portfolio Management**, which funds value streams rather than projects.
- **WSJF** orders features and epics.

**Critique.** It is heavy and can dilute team autonomy, lock plans for a quarter, and turn a Scrum Team into a delivery unit for a plan made elsewhere. **In its favour**, it gives regulated enterprises a known starting path, forces dependencies into the open, and aligns many teams. Judge it by results, not branding; a well-run PI Planning can be a real improvement on what was there before.

Figures and terms follow SAFe 6.0; check the current version if it matters.

```js run
const sprint = 2, sprintsInPI = 5;
console.log(`PI = ${sprint * sprintsInPI} weeks (4 dev iterations + 1 IP iteration)`);
```

## Exercise: confidence vote

Print the mean of fist votes rounded to 1 decimal, and "go" if at least 3.

```js exercise id=conf
const v = [4, 3, 5, 2, 4];
console.log("");
```

```text expect id=conf
3.6 go
```

```js solution id=conf
const v = [4, 3, 5, 2, 4];
const m = v.reduce((a, b) => a + b) / v.length;
console.log(m.toFixed(1), m >= 3 ? "go" : "replan");
```

## Interview check

**Q: What is an ART?**
> A long-lived team of agile teams, roughly 50 to 125 people, that plans, commits and delivers together on a shared cadence. It is organised around a value stream, so all the skills needed to deliver are on the train.

**Q: What is PI Planning?**
> A cadence event, normally two days, at the start of each Planning Interval. Teams hear the business context, plan their iterations, publish objectives and dependencies, and end with a confidence vote. Its worth lies in the conversations and in surfacing risk, not in the plan itself.

**Q: RTE versus Scrum Master?**
> The RTE is a servant leader for the whole train, facilitating PI events and escalating systemic impediments. A Scrum Master/Team Coach serves one team. Both coach and neither directs the work.

**Q: When would you pick SAFe?**
> In a large enterprise with hardware, many vendors or heavy governance, where hundreds of people must align and a redesign is not politically possible. I would treat it as a step, and fix dependencies alongside, rather than as the destination.

**Q: What is the most common way SAFe fails?**
> Rebranding existing plans as PIs, so each quarter becomes a mini-waterfall with fixed scope. The sign is that teams are not allowed to change objectives after PI Planning, or the IP iteration is used to finish late work.

**Q: Why does SAFe have an IP iteration?**
> It gives room for innovation, learning and planning, and acts as a buffer for variability. If it is consumed by unfinished work every time, the plans are overloaded and the data is showing you that.
