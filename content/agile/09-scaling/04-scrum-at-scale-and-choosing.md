---
title: Scrum@Scale and choosing a framework
description: Scrum of Scrums, MetaScrum, and a comparison.
minutes: 9
objectives:
  - Describe Scrum@Scale
  - Compare and choose
---

## Explain it like I'm 10

Scrum@Scale scales Scrum by linking teams into networks, with a Scrum of Scrums for delivery and a MetaScrum for priorities. This lesson also helps choose between scaling frameworks based on size and culture.

Think of class captains. Each class picks a captain who meets other captains; those captains pick a school captain. Information goes up and down through these small groups.

Tiny example: if each Scrum of Scrums links 5 teams, 25 teams need 5 Scrums of Scrums, then 1 Scrum of Scrum of Scrums above them. That is 2 levels.

Words to know:
- **Scrum@Scale**: Jeff Sutherland's framework for scaling with team networks.
- **Scrum of Scrums**: representatives of several teams coordinating delivery.
- **MetaScrum**: the group setting priorities across teams.
- **Scale-free**: the same pattern repeats at every level.
- **Choosing a framework**: weigh the number of teams, culture and how much change is wanted.

## Scrum@Scale

Jeff Sutherland's approach: a scale-free architecture of nested groups, ideally four or five teams each, because small groups keep communication cheap.

- A **Scrum of Scrums** is a group of teams acting as one team, responsible for an integrated set of Increments. Its **Scaled Daily Scrum** lasts 15 minutes or less and has a representative from each team.
- The **Scrum Master cycle** coordinates the how. Its hub is the **Executive Action Team**, leaders who hold the Scrum Master accountabilities for the whole organisation and remove impediments teams cannot.
- The **Product Owner cycle** coordinates the what. **Chief Product Owners** coordinate groups of POs and meet executives at the **Executive MetaScrum** at least once per Sprint to set priorities, budgets and alignment.

It is a light core but it depends on real executive participation.

| | Nexus | LeSS | SAFe | Scrum@Scale |
|---|---|---|---|---|
| Size | 3 to 9 teams | 2 to 8, Huge beyond | ART of 50 to 125 people, multiple | Fractal |
| Weight | Light | Light but deep change | Heavy | Light core |
| Added roles | Integration Team | Few | Many | Scrum of Scrums Master, Chief PO |
| Best for | One product | One product, willing to reorganise | Regulated enterprise | Executive-led, modular |

The **Spotify model** (squads, tribes) was a snapshot of one company, not a framework, and its authors warn against copying it.

```js run
function pick(o) {
  if (o.regulated && o.teams > 10) return "SAFe";
  if (o.teams <= 9 && o.scrumAlready) return "Nexus";
  return o.reorgOk ? "LeSS" : "Scrum@Scale";
}
console.log(pick({ teams: 6, scrumAlready: true }));
console.log(pick({ teams: 30, regulated: true }));
```

## Exercise: Scrum of Scrums levels

With 5 teams per group, print how many first-level groups cover 25 teams, and 125 teams.

```js exercise id=sos
const g = t => 0;
console.log(g(25), g(125));
```

```text expect id=sos
5 25
```

```js solution id=sos
const g = t => Math.ceil(t / 5);
console.log(g(25), g(125));
```

## Interview check

**Q: What is a Scrum of Scrums?**
> Generally, a cross-team meeting of representatives that resolves dependencies. In Scrum@Scale it is more: a group of teams acting as one, accountable for integrated Increments. The trap is a status meeting; send the people who can solve the issue.

**Q: What is the Executive MetaScrum?**
> The Scrum@Scale forum where Chief Product Owners, executives and key stakeholders align priorities and budgets, at least once per Sprint. It is where organisational priority conflicts get settled rather than being pushed onto teams.

**Q: Is the Spotify model a framework?**
> No. It described how one company organised at one point in time, and its authors warned against copying it. Taking the words squad and tribe without the culture changes nothing. Copy the questions, not the org chart.

**Q: How do you choose a framework?**
> By the problem: how many products, how the dependencies are shaped, regulation, and the appetite for reorganising. One product with a few teams suggests Nexus or LeSS. A regulated multi-vendor estate may suit SAFe. I would run a pilot and measure flow and outcomes.

**Q: What is the worst reason to scale?**
> Because it looks mature or a consultant sold it. Process around unsolved dependencies only hides them. Scaling a dysfunctional team just gives you the dysfunction at a larger size.

**Q: Can several teams run without any framework?**
> Yes. A shared backlog, a good architecture, CI and direct communication can be enough for a few teams. Add a framework only when you can name the problem it fixes.
