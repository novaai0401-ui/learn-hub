---
title: Running a retrospective
description: Derby and Larsen's five phases, safety, and root cause.
minutes: 10
objectives:
  - Facilitate the five phases
  - Use five whys
  - Produce an action that sticks
---

## Explain it like I'm 10

A retrospective is a team meeting at the end of each Sprint to look at how they worked and agree on improvements. A good one follows five phases, so it ends in real actions instead of just complaints.

Think of a football team watching a match replay together, spotting what went wrong, and choosing one thing to practise this week.

Tiny example: last time the team agreed 3 actions and finished only 1. Following through on 1 of 3 is about 33%, so this time they pick fewer, smaller actions with clear owners.

Words to know:
- **Retrospective**: a meeting about improving the team's way of working.
- **Five phases**: set the stage, gather data, generate insights, decide what to do, close.
- **Action item**: a specific improvement with an owner.
- **Psychological safety**: feeling safe to speak up without punishment.
- **Derby and Larsen**: authors of the five-phase structure.

## Five phases

From *Agile Retrospectives*: **Set the stage, Gather data, Generate insights, Decide what to do, Close.** Most teams skip insights and jump from moans to actions.

Norman Kerth's Prime Directive, in short: assume everyone did their best with what they knew, their skills, their resources and the situation. The action should be small, owned, and checked at the next retro; many teams put the top one into the Sprint Backlog. The Guide says the most impactful improvements are addressed as soon as possible and may even go into the next Sprint Backlog; the 2017 rule that at least one must be included is gone.

Use **five whys** with care: there may be several causes, so stop at something you can change.

```js run
const retro = [["Set the stage", 5], ["Gather data", 15], ["Generate insights", 20], ["Decide", 15], ["Close", 5]];
let t = 0;
for (const [p, m] of retro) { console.log(`${t}-${t + m} ${p}`); t += m; }
```

## Exercise: action follow-through

Print the percent of actions completed from a list of booleans.

```js exercise id=ft
const a = [true, false, true, true];
console.log("0%");
```

```text expect id=ft
75%
```

```js solution id=ft
const a = [true, false, true, true];
console.log(`${a.filter(Boolean).length / a.length * 100}%`);
```

## Interview check

**Q: Name the five phases.**
> Set the stage, gather data, generate insights, decide what to do, close. Teams often skip generating insights and leap to actions, which treats symptoms. That is why it is worth protecting time for the middle phase.

**Q: Team says retros are pointless. Why?**
> Usually no action follows. Reduce to one owned action and check it. I would also check safety and format, and ask the team to pick the topic. If the same problem returns, it may need escalating beyond the team.

**Q: Should managers attend?**
> Attendance is the Scrum Team. Outsiders reduce safety unless invited by the team.

**Q: Is the PO in the retro?**
> Yes. The PO is a member of the Scrum Team. The Guide has the Scrum Team inspect how the last Sprint went, including interactions, so excluding the PO keeps a real source of friction unaddressed. If safety is the concern, deal with that directly.

**Q: Retro topic is out of team's control. Now?**
> Separate circles of control and influence, and turn it into an organisational impediment.
