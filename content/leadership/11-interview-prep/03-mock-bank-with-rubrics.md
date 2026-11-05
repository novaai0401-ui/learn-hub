---
title: Mock question bank with rubrics
description: Twenty senior/lead behavioral and leadership questions with "what good looks like" rubrics, a self-scoring tool, and a mock loop plan.
minutes: 18
objectives:
  - Practise the most frequently asked senior and lead questions against explicit rubrics
  - Score your own answers honestly with anchored criteria
  - Plan a mock loop that covers every competency
---

## Explain it like I'm 10

This lesson is a practice kit: twenty leadership questions, each with a description of what a strong, average and weak answer look like, and a way to run your own mock interviews.

**Picture it:** practising for a music exam. You have the list of pieces, the examiner's marking guide, and a friend who plays examiner. You play, they mark against the guide, and you see exactly which bar to practise.

**Tiny example:** question: "Tell me about your biggest failure." The rubric has five points: you owned it in the first sentence, put a number on the impact, limited the damage, fixed the system, and changed your own habits. Each point you clearly hit scores one. Hitting 3 of 5 is 60 percent, which lands in "lean hire"; 4 or 5 is "strong".

**Words to know:**
- **Mock interview**: a practice interview that copies the real thing.
- **Rubric**: a guide describing what each score level looks like.
- **Band**: a score range: strong, lean hire, lean no or no hire.
- **Self-scoring**: grading your own recorded answers against the rubric.
- **Mock loop**: several practice rounds arranged like a real interview day.

## How to use this bank

1. Pick a question; answer aloud in 2–3 minutes (record yourself or use a peer).
2. Score against the rubric: each "good looks like" item you clearly hit is a point.
3. Note which follow-up probe you would dread, and prepare for it.
4. Re-run weak questions after a few days (Leitner box from lesson 01).

## The bank

| # | Question | What good looks like (each is a rubric point) |
|---|---|---|
| 1 | Tell me about a time you disagreed with your manager. | private + data; options offered; respected decision; committed; relationship intact or better |
| 2 | Tell me about a conflict with a peer. | sought their view first; common goal; evidence/spike; clear decision; ongoing collaboration |
| 3 | Tell me about your biggest failure. | owned it in sentence one; real impact quantified; mitigation; systemic fix; personal change applied since |
| 4 | Tell me about influencing without authority. | started from their problem; written proposal; coalition/pre-wire; made adoption easy; measurable adoption |
| 5 | Tell me about pushing back on product. | understood the goal; options with costs; recommendation; respected product's call; outcome or experiment |
| 6 | Describe your hardest technical decision. | options and criteria; reversibility assessed; input gathered; documented (ADR); honest retrospective |
| 7 | Tell me about mentoring someone. | specific goals; restraint (coach not do); turning point; mentee outcome; scaled beyond you |
| 8 | How did you handle an under-performer? | diagnosed cause; clear expectations in writing; support; timeline and follow-through; fair outcome |
| 9 | Tell me about working with ambiguity. | reframed as outcome; listed assumptions; reduced riskiest unknown; shared plan; defined done |
| 10 | Tell me about delivering under a tight deadline. | scope negotiation (MoSCoW); risks surfaced early; protected the team; delivered; follow-ups shipped |
| 11 | Tell me about a production incident you owned. | calm coordination; mitigation first; clear comms; blameless postmortem; durable fixes |
| 12 | Describe a cross-team initiative you aligned. | shared problem statement; named decider; decision log; visible tracker; result across teams |
| 13 | Tell me about a migration you drove. | justified with data; pilot; codemods/tooling; tracked progress; finished and decommissioned |
| 14 | Why are you leaving? Why us? | toward not away; specific company facts; link to your experience; no negativity |
| 15 | How do you manage tech debt? | interest-based prioritisation; examples; funding mechanism; incremental not rewrite; metrics |
| 16 | How do you estimate a large project? | ranges and confidence; decomposition; reference class / PERT; assumptions; re-forecasting |
| 17 | How do you measure your team's effectiveness? | DORA / flow metrics; team-level trends; qualitative signals; Goodhart awareness; outcome metrics |
| 18 | How do you give hard feedback? | timely and private; SBI; asks intent; agrees next steps; follow-up |
| 19 | How do you set engineering standards? | automate first; paved road; RFC + pilot; baseline existing violations; owner |
| 20 | Build vs buy: walk me through a decision. | differentiator test; TCO incl. engineering time; risks/exit; isolation wrapper; outcome |

## Self-scoring

```js run
const rubric = {
  q3: ["owned it first", "impact quantified", "mitigation", "systemic fix", "personal change"],
};
function selfScore(q, hits) {
  const items = rubric[q];
  const got = items.filter(i => hits.includes(i));
  const pct = got.length / items.length;
  const band = pct >= 0.8 ? "strong" : pct >= 0.6 ? "lean hire" : pct >= 0.4 ? "lean no" : "no hire";
  return { score: `${got.length}/${items.length}`, band, missing: items.filter(i => !hits.includes(i)) };
}
console.log(selfScore("q3", ["owned it first", "mitigation", "systemic fix"]));
```

## Designing a mock loop

A mock loop for a front-end lead role should cover: one coding round (component or algorithm), one front-end system design, two behavioral/leadership rounds with different competencies, and one hiring-manager style round (motivation, 30/60/90, questions to ask). Ask your mock interviewers to write feedback against the rubric **before** debriefing with you.

## Exercise: band the answers

Write `band(hits, total)` using the same thresholds as the cell (`>= 0.8` strong, `>= 0.6` lean hire, `>= 0.4` lean no, else no hire). Then write `loopVerdict(bands)` that returns `"no hire"` if any band is `"no hire"`, `"hire"` if at least half the bands are `"strong"` and none is `"lean no"`, otherwise `"discuss"`. Print as shown.

```js exercise id=mock-band
function band(hits, total) {
  // TODO
  return "";
}
function loopVerdict(bands) {
  // TODO
  return "";
}
const a = [band(5, 5), band(4, 5), band(3, 5), band(5, 5)];
const b = [band(5, 5), band(2, 5), band(4, 5)];
const c = [band(1, 5), band(5, 5)];
console.log(a.join(","), "=>", loopVerdict(a));
console.log(b.join(","), "=>", loopVerdict(b));
console.log(c.join(","), "=>", loopVerdict(c));
```

```text expect id=mock-band
strong,strong,lean hire,strong => hire
strong,lean no,strong => discuss
no hire,strong => no hire
```

```js solution id=mock-band
function band(hits, total) {
  const p = hits / total;
  return p >= 0.8 ? "strong" : p >= 0.6 ? "lean hire" : p >= 0.4 ? "lean no" : "no hire";
}
function loopVerdict(bands) {
  if (bands.includes("no hire")) return "no hire";
  const strong = bands.filter(b => b === "strong").length;
  if (strong >= bands.length / 2 && !bands.includes("lean no")) return "hire";
  return "discuss";
}
const a = [band(5, 5), band(4, 5), band(3, 5), band(5, 5)];
const b = [band(5, 5), band(2, 5), band(4, 5)];
const c = [band(1, 5), band(5, 5)];
console.log(a.join(","), "=>", loopVerdict(a));
console.log(b.join(","), "=>", loopVerdict(b));
console.log(c.join(","), "=>", loopVerdict(c));
```

## Design-style leadership questions

These blend system design with leadership; practise them as 20-minute discussions:

- **"Design the front-end platform for 15 teams shipping to one product."** Good looks like: micro-frontend vs modular monolith trade-off, shared design system and tokens, paved-road tooling (shared Webpack/Next config, CI templates on Tekton/Harness), ownership model, versioning and contract tests, performance budgets, governance via RFCs/ADRs, rollout plan.
- **"Design an engineering process for a team going from 5 to 25 engineers."** Good looks like: team topology splits, on-call rotations, RFC process, code ownership, hiring loop, onboarding, metrics.
- **"Design how your org handles incidents."** Good looks like: severity definitions, roles, tooling, comms cadence, postmortem process, action-item tracking, SLOs and error budgets.

## Interview check

**Q: How should you use a rubric when practising?**
> Answer aloud first, then score only the rubric items you clearly hit; identify the missing ones and the follow-up you would dread, and re-practise those answers after a gap.

**Q: What is the most common reason senior candidates score "lean hire" instead of "strong"?**
> Stories pitched at the wrong altitude (team-scoped tasks rather than multi-team outcomes), too much "we", and missing reflection or durable mechanisms.

**Q: How do you design a mock loop for yourself?**
> Mirror the real loop: one coding, one front-end system design, two behavioral rounds with different competencies, and a hiring-manager round; ask mock interviewers for written rubric feedback.

**Q: How do you answer "design the front-end platform for 15 teams"?**
> Clarify goals (autonomy, consistency, performance), compare composition approaches, then cover shared design system, paved-road tooling and CI templates, ownership and versioning, performance budgets and governance, with a phased rollout and adoption plan.

**Q: What should your final preparation week look like?**
> Two or three full mock loops, re-practise weak rubric items, refresh the story bank matrix and numbers, research each company for "why us", prepare questions per interviewer, and rest before the day.
