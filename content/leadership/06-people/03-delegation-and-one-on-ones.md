---
title: Delegation and 1:1s
description: Delegating outcomes rather than tasks, matching the level of delegation to the person, and running 1:1s that belong to the report.
minutes: 13
objectives:
  - Choose a delegation level based on the person's skill and the task's risk
  - Explain why leads who do not delegate cap their team's throughput
  - Build a 1:1 agenda that prioritises the report's topics
---

## Explain it like I'm 10

Delegation means handing someone not just a task, but the goal and the freedom to decide how. A one-on-one is a regular private chat between a lead and a team member that is mainly about the team member.

**Picture it:** asking a friend to "buy these five items" is a task. Saying "we need snacks for six people for under ten pounds, you choose" is delegating the outcome. A new helper may need the list; an experienced one just needs the goal.

**Tiny example:** four levels of delegation: Tell ("do it this way"), Recommend ("look into it, I decide"), Decide and inform ("you choose, tell me what"), and Own ("it's yours, shout if you need help"). You pick the level by two things: how skilled the person is, and how risky the task is. A junior changing the live CDN setup gets "Tell"; a junior building a small internal page gets "Decide and inform", because mistakes there are cheap lessons.

In a one-on-one, the team member brings the agenda: worries, growth, ideas. Status updates belong elsewhere.

**Words to know:**
- **Delegation**: giving someone responsibility for an outcome.
- **Level of delegation**: how much decision power you hand over.
- **Micromanagement**: controlling every detail of someone's work.
- **One-on-one (1:1)**: a regular private meeting between a lead and a report.
- **Report**: a person whose work you lead.

## Why leads struggle to delegate

Senior engineers became leads by being the best at doing the work. The trap is to keep doing it: you take the hardest tickets, review every PR, and make every decision. The team's throughput is then capped at yours, people stop growing, and you burn out. *The Manager's Path* calls out exactly this transition: your job shifts from doing to enabling.

## Levels of delegation

Delegate **outcomes**, with a level of autonomy matched to skill and risk:

| Level | Name | Meaning |
|---|---|---|
| 1 | Tell | "Do it this way." |
| 2 | Recommend | "Look into it and recommend; I decide." |
| 3 | Decide and inform | "You decide, tell me what you chose." |
| 4 | Own | "It's yours; tell me if you need help." |

(Similar to Jurgen Appelo's seven delegation levels in Management 3.0, compressed to four.)

High skill + low risk → level 4. Moderate skill + high risk → level 2, with a check-in; low skill + high risk → level 1. Low skill + low risk is the best **growth** opportunity: level 3, and accept the mistakes.

```js run
function delegationLevel(skill, risk) { // 1..5 each
  if (skill >= 4 && risk <= 3) return 4;
  if (skill >= 3) return risk >= 4 ? 2 : 3;
  return risk >= 4 ? 1 : 3;
}
const work = [
  ["senior: own perf budget CI check", 5, 2],
  ["mid: payment SDK upgrade", 3, 5],
  ["junior: internal admin page", 2, 1],
  ["junior: change prod CDN config", 1, 5],
];
for (const [w, s, r] of work) console.log(`level ${delegationLevel(s, r)}  ${w}`);
```

## 1:1s

Whether you are a manager or a lead with mentees, regular 1:1s are the main channel for trust, feedback and growth.

- **The agenda belongs to them.** Their topics first. Status updates belong in standup or the tracker, not here.
- **Regular and protected:** weekly or fortnightly, rarely cancelled. Cancelling 1:1s tells people they are low priority.
- **Mix of topics** over time: what's on their mind, blockers, feedback both ways, career growth (monthly or so), and wellbeing.
- **Shared running doc** with notes and action items, so commitments are visible.

## Exercise: 1:1 agenda builder

Write `agenda(items, minutes)` where each item is `{ topic, owner: "report" | "lead", mins, urgent? }`. Order: urgent items first, then report items, then lead items (stable within each group). Include items while they fit in `minutes`; skip ones that do not fit and continue with later ones. Print each as `<mins>m <topic>` and finally `deferred: <topics>` (comma-separated) or `deferred: none`.

```js exercise id=one-on-one
function agenda(items, minutes) {
  // TODO
}
agenda([
  { topic: "project status", owner: "lead", mins: 10 },
  { topic: "career: staff promo case", owner: "report", mins: 15 },
  { topic: "on-call burnout", owner: "report", mins: 10, urgent: true },
  { topic: "feedback on RFC", owner: "lead", mins: 5 },
  { topic: "conference talk idea", owner: "report", mins: 10 },
], 30);
```

```text expect id=one-on-one
10m on-call burnout
15m career: staff promo case
5m feedback on RFC
deferred: conference talk idea,project status
```

```js solution id=one-on-one
function agenda(items, minutes) {
  const rank = i => (i.urgent ? 0 : i.owner === "report" ? 1 : 2);
  const ordered = items.map((it, idx) => ({ it, idx })).sort((a, b) => rank(a.it) - rank(b.it) || a.idx - b.idx).map(x => x.it);
  let left = minutes; const deferred = [];
  for (const i of ordered) {
    if (i.mins <= left) { console.log(`${i.mins}m ${i.topic}`); left -= i.mins; }
    else deferred.push(i.topic);
  }
  console.log(`deferred: ${deferred.length ? deferred.join(",") : "none"}`);
}
agenda([
  { topic: "project status", owner: "lead", mins: 10 },
  { topic: "career: staff promo case", owner: "report", mins: 15 },
  { topic: "on-call burnout", owner: "report", mins: 10, urgent: true },
  { topic: "feedback on RFC", owner: "lead", mins: 5 },
  { topic: "conference talk idea", owner: "report", mins: 10 },
], 30);
```

Order: burnout(10, left 20), career(15, left 5), talk(10 → deferred), status(10 → deferred), RFC feedback(5, fits). The project status item is deferred, which is the right call for a 1:1.

## Interview check

**Q: How do you decide what to delegate?**
> Delegate outcomes, choosing the autonomy level by the person's skill and the task's risk. Keep for yourself only what genuinely needs your unique context, and deliberately hand off low-risk work as growth opportunities.

**Q: A task you delegated is going worse than if you had done it. What do you do?**
> Check whether it is actually failing or just different. If it is at risk, coach with questions and offer support at agreed check-ins rather than taking it back; only step in if the risk becomes unacceptable, and debrief afterwards.

**Q: What is a 1:1 for?**
> The report's agenda: concerns, blockers, feedback both ways, career growth and wellbeing. It builds trust and catches problems early. It is not a status meeting.

**Q: How often should you cancel 1:1s?**
> Rarely; reschedule instead. Frequent cancellation signals low priority and removes the main channel for early warnings.

**Q: Why is not delegating a performance problem for a lead?**
> It caps team throughput at the lead's capacity, makes the lead a bottleneck and single point of failure, and stops others growing, which hurts retention and the team's future capacity.
