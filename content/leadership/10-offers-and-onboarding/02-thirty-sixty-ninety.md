---
title: A 30/60/90-day plan for a new lead role
description: Learn, contribute, then lead - a concrete first-90-days plan for a new front-end lead, and how to present it when an interviewer asks.
minutes: 13
objectives:
  - Structure the first 90 days as listen and learn, early wins, then direction
  - Pick early wins that build credibility without premature big changes
  - Present a 30/60/90 plan in an interview with concrete actions and outcomes
---

## Explain it like I'm 10

A 30/60/90-day plan says what you will do in your first three months in a new role: first learn, then contribute, then lead. Interviewers ask about it to see if you will start wisely.

**Picture it:** joining a new football team. In the first month you learn the players, the drills and the coach's style. In the second you play well in your position and score a goal or two. In the third you start suggesting new tactics, because now people trust you.

**Tiny example:** days 1 to 30: one-on-ones with every engineer, product and design partner; read past incidents. Days 31 to 60: fix one painful build issue. Days 61 to 90: propose a three-month technical roadmap. Changing big things in week one is a warning sign.

**Words to know:**
- **30/60/90 plan**: goals for the first 30, 60 and 90 days.
- **Learn / contribute / lead**: the usual three phases.
- **Quick win**: a small, visible improvement made early.
- **Roadmap**: a plan of upcoming work over months.
- **Listening tour**: early conversations to understand people and problems.

## Why interviewers ask

"What would you do in your first 90 days?" tests whether you **listen before changing things**, understand that trust comes before influence, and can turn vague expectations into a plan. Michael Watkins's *The First 90 Days* popularised the framing; its core advice is to match your strategy to the situation (start-up, turnaround, realignment, sustaining success) and to secure early wins.

## The shape

| Phase | Theme | Actions | Outputs |
|---|---|---|---|
| Days 1–30 | **Listen and learn** | 1:1s with every engineer, the PM, designer, adjacent leads and your manager; read ADRs, postmortems, roadmaps; ship a small change through the full pipeline; join on-call shadowing | a written "what I heard" summary, validated with the team |
| Days 31–60 | **Contribute and early wins** | fix one or two pain points everyone agrees on (flaky tests, slow CI, an unclear on-call runbook); start regular rituals (1:1s, design reviews); take ownership of a project | visible improvement, trust, relationships |
| Days 61–90 | **Set direction** | propose a technical vision and a short roadmap (RFC); agree standards; align with product on next quarter; set metrics baselines | an agreed plan for the next two quarters |

**Anti-pattern:** arriving and announcing a rewrite in week two. Even if you are right, you have not earned the trust to make it stick, and you do not yet know why things are the way they are (Chesterton's fence: don't remove a fence until you know why it was put up).

## Questions for your first 1:1s

- What is going well that I should not break?
- What is the most frustrating part of your week?
- If you were me, what would you change first?
- What do you want to be doing in a year?
- How do you like to receive feedback?

## Plan builder

```js run
const activities = [
  { a: "1:1s with all 7 engineers", phase: 30 },
  { a: "Ship a change end to end", phase: 30 },
  { a: "Read last 6 months of postmortems", phase: 30 },
  { a: "Fix flaky e2e suite (top complaint)", phase: 60 },
  { a: "Start fortnightly design review", phase: 60 },
  { a: "RFC: front-end platform roadmap", phase: 90 },
  { a: "Agree DORA baselines with team", phase: 90 },
];
for (const p of [30, 60, 90]) {
  console.log(`Day ${p}:`);
  for (const x of activities.filter(x => x.phase === p)) console.log(`  - ${x.a}`);
}
```

## Exercise: validate the plan

Write `validate(plan)` that checks a plan (`[{ a, phase, kind }]`, kind is `"learn"`, `"win"` or `"direction"`) and prints each problem on its own line, or `ok`:

- `direction work in first 30 days: <a>` for each `direction` item with `phase === 30`
- `no learning in first 30 days` if there is no `learn` item with `phase === 30`
- `no early win by day 60` if there is no `win` item with `phase <= 60`

```js exercise id=plan-validate
function validate(plan) {
  // TODO
}
validate([
  { a: "Announce Next.js rewrite", phase: 30, kind: "direction" },
  { a: "Fix CI cache", phase: 90, kind: "win" },
  { a: "1:1s", phase: 60, kind: "learn" },
]);
console.log("--");
validate([
  { a: "1:1s", phase: 30, kind: "learn" },
  { a: "Fix flaky tests", phase: 60, kind: "win" },
  { a: "Roadmap RFC", phase: 90, kind: "direction" },
]);
```

```text expect id=plan-validate
direction work in first 30 days: Announce Next.js rewrite
no learning in first 30 days
no early win by day 60
--
ok
```

```js solution id=plan-validate
function validate(plan) {
  const problems = [];
  for (const x of plan) if (x.kind === "direction" && x.phase === 30) problems.push(`direction work in first 30 days: ${x.a}`);
  if (!plan.some(x => x.kind === "learn" && x.phase === 30)) problems.push("no learning in first 30 days");
  if (!plan.some(x => x.kind === "win" && x.phase <= 60)) problems.push("no early win by day 60");
  console.log(problems.length ? problems.join("\n") : "ok");
}
validate([
  { a: "Announce Next.js rewrite", phase: 30, kind: "direction" },
  { a: "Fix CI cache", phase: 90, kind: "win" },
  { a: "1:1s", phase: 60, kind: "learn" },
]);
console.log("--");
validate([
  { a: "1:1s", phase: 30, kind: "learn" },
  { a: "Fix flaky tests", phase: 60, kind: "win" },
  { a: "Roadmap RFC", phase: 90, kind: "direction" },
]);
```

## Interview check

**Q: What would you do in your first 30 days as a lead?**
> Listen and learn: 1:1s with the team and stakeholders, read the ADRs, postmortems and roadmap, ship something small through the whole pipeline, shadow on-call, and write up what I heard to validate with the team.

**Q: Why not make big changes immediately?**
> Without context you may break something for reasons you don't understand, and without trust changes don't stick. Early small wins build the credibility needed for bigger direction-setting later.

**Q: What makes a good early win?**
> A pain point most of the team agrees on, achievable in a few weeks, visible in its effect (CI time, flaky tests, a runbook), and done with the team rather than for them.

**Q: How do you adapt the plan to the situation?**
> In a turnaround (failing project, incidents) you act faster on stabilisation; in a sustaining-success team you protect what works and change little; in a new team you spend more time on hiring and foundations. Diagnose the situation first.

**Q: What do you deliver by day 90?**
> An agreed technical direction and short roadmap, standards and rituals in place, baselines for delivery and quality metrics, and strong relationships with product, design and adjacent teams.
