---
title: Scrum Master and team anti-patterns
description: Zombie Scrum, status stand-ups, and how to spot them.
minutes: 11
objectives:
  - Recognize common anti-patterns
  - Propose a first move for each
---

## Explain it like I'm 10

An anti-pattern is a common habit that looks helpful but actually hurts. Scrum Masters and teams fall into many, like turning the Daily Scrum into a report to the boss, or always carrying unfinished work into the next Sprint.

Think of brushing your teeth for only 5 seconds every morning. You did "brush", but it does not do the job. Anti-patterns are doing the motion without the purpose.

Tiny example: a team plans 10 items each Sprint and finishes 6, so 4 of 10, which is 40%, carry over every time. That pattern says they are over-planning or getting interrupted, and it should be discussed in the retrospective.

Words to know:
- **Anti-pattern**: a common response that backfires.
- **Carry-over**: unfinished Sprint work moved into the next Sprint.
- **Status meeting**: a meeting reporting to a manager, which the Daily Scrum is not.
- **Zombie Scrum**: going through the events with no real delivery or learning.
- **Mini-waterfall**: building in week 1 and testing in week 2, instead of finishing items together.

| Anti-pattern | Symptom | First move |
|---|---|---|
| Scrum secretary | SM updates Jira | Hand back ownership |
| SM as team lead | SM assigns work | Let silence work; ask the team |
| Status stand-up | Developers report to the SM | Step back; talk to the goal |
| Zombie Scrum | Events run; no customer, no learning | Bring real users to the Review |
| Mini-waterfall | Dev week 1, test week 2 | Swarm and limit WIP |
| Carry-over normalised | 30% rolls every Sprint | Slice smaller, plan less |
| Hardening Sprint | Quality at the end | Tighten DoD, automate |
| Velocity as target | Points inflate | Stop reporting upward |
| Retro with no change | Same items repeat | One action, owner, check |
| Water-Scrum-Fall | Sprints inside a yearly plan | Show forecast; shrink the batch |
| Scrumbut | "We do Scrum, but no retros" | Ask what removing it hid |

```js run
const s = { smUpdatesBoard: true, retroActions: 0, carryOverPct: 35 };
const flags = [];
if (s.smUpdatesBoard) flags.push("scrum secretary");
if (s.retroActions === 0) flags.push("retro with no change");
if (s.carryOverPct > 20) flags.push("carry-over normalised");
console.log(flags.join("; "));
```

## Exercise: carry-over rate

Print mean carry-over percent to 1 decimal (20%, 25%, 10% gives 18.3).

```js exercise id=carry
const s = [{ p: 30, f: 24 }, { p: 40, f: 30 }, { p: 30, f: 27 }];
console.log(0);
```

```text expect id=carry
18.3
```

```js solution id=carry
const s = [{ p: 30, f: 24 }, { p: 40, f: 30 }, { p: 30, f: 27 }];
const m = s.reduce((a, x) => a + (x.p - x.f) / x.p * 100, 0) / s.length;
console.log(m.toFixed(1));
```

## Interview check

**Q: What is zombie Scrum?**
> Going through the motions: events run but no feedback, drive or learning. The term comes from Barry Overeem and Christiaan Verwijs. The signs are no stakeholders at Reviews and no one caring whether the goal is met. The fix starts with real customer contact.

**Q: Why is a hardening Sprint an anti-pattern?**
> It admits Increments were not Done. Fix the DoD and automate. It also defers risk, so the true state of the product stays unknown until late. If regulation requires a final step, bring that work into the Sprint as far as possible.

**Q: The Daily Scrum is a status report to you. What now?**
> Stop being the audience; ask how the Sprint Goal looks. I may stand aside, or skip it for a while, since it is the Developers' event. The conversation should turn to what threatens the Sprint Goal today.

**Q: Team wants to drop retros.**
> Ask what makes them useless; usually no action results. Change the format, focus on one change.

**Q: How do you detect mini-waterfall?**
> A cumulative flow diagram with the test band bulging late, and a burndown flat then cliffing.
