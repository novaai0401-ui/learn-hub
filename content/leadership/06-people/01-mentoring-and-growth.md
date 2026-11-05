---
title: Mentoring and growing engineers
description: Mentoring versus coaching versus sponsorship, growth plans tied to the career ladder, and telling a mentoring story with measurable outcomes.
minutes: 13
objectives:
  - Distinguish mentoring, coaching and sponsorship and use each deliberately
  - Build a growth plan from a ladder gap analysis
  - Tell a mentoring story that shows the mentee's outcome, not your effort
---

## Explain it like I'm 10

Helping others grow is part of a lead's job. There are three different ways to help, and good leads pick the right one for the person and the moment.

**Picture it:** learning to ride a bike. A mentor tells you how they learned and gives tips. A coach asks questions like "what do you think made you wobble?" so you work it out. A sponsor says to the race organiser, "let her ride in the big race, she is ready."

**Tiny example:** a mid-level engineer wants to become senior. Using the career ladder, you agree two gaps: leading a design and mentoring someone. You give them a small design to lead, review it together, then put their name forward to present it.

**Words to know:**
- **Mentoring**: sharing your experience and advice.
- **Coaching**: asking questions so the person finds their own answer.
- **Sponsorship**: using your influence to create opportunities for someone.
- **Career ladder**: the written expectations for each level.
- **Growth plan**: agreed goals and actions to reach the next level.
- **Stretch assignment**: work slightly beyond someone's current level.

## Three different things

| Mode | You... | Example |
|---|---|---|
| **Mentoring** | share your experience and advice | "When I've led migrations, I start with a pilot team..." |
| **Coaching** | ask questions so they find the answer | "What options do you see? What would make option B fail?" |
| **Sponsorship** | spend your reputation to get them opportunities | "Priya should lead the design-system RFC; I'll back her in the review." |

Sponsorship is the one senior people under-use and the one that most changes careers, especially for under-represented engineers. *The Manager's Path* frames mentoring as one of the first leadership skills a senior engineer practices: it builds the habits (listening, giving context, adjusting to the person) that every later role needs.

## A growth plan from the ladder

1. Take the company's career ladder for the next level.
2. With the engineer, rate current evidence for each competency.
3. Pick **one or two** gaps (not all of them).
4. Find **real work** that exercises those gaps (stretch assignments beat courses).
5. Agree how you will both know it's working, and review monthly.

```js run
const ladder = { "technical design": 3, "code quality": 3, "project leadership": 3, "mentoring": 2, "communication": 3 };
const current = { "technical design": 3, "code quality": 4, "project leadership": 1, "mentoring": 2, "communication": 2 };
const gaps = Object.entries(ladder)
  .map(([c, need]) => ({ c, gap: need - (current[c] ?? 0) }))
  .filter(g => g.gap > 0)
  .sort((a, b) => b.gap - a.gap);
console.log(gaps);
console.log(`focus this quarter: ${gaps.slice(0, 2).map(g => g.c).join(" + ")}`);
```

## Outline: mentoring story

> A mid-level engineer, Sam, wanted to reach senior but had never led a project. I offered him the lead on our image-pipeline migration, a contained project with real stakes. We agreed two goals: write the design doc, and run the weekly stakeholder update. I reviewed his first doc draft with questions, not edits; he rewrote it twice. In the first stakeholder meeting I spoke only when asked. When the CDN vendor slipped, he came to me with a plan instead of a problem, which was the moment I knew it was working. He delivered in seven weeks, was promoted to senior the next cycle, and now mentors two people himself.

What makes it strong: the mentee's outcome (promotion, now mentoring others), your deliberate **restraint** (questions not edits, silence in meetings), and a specific turning point.

## Exercise: pick the mode

Write `mode(situation)` that returns:

- `"sponsor"` if `situation.opportunity` is true (a visible opportunity they could take)
- otherwise `"coach"` if `situation.theyHaveContext` is true (they can find the answer)
- otherwise `"mentor"`

Print `name: mode` for each.

```js exercise id=mentor-mode
function mode(s) {
  // TODO
  return "mentor";
}
const cases = [
  ["new hire asking how deploys work", { theyHaveContext: false, opportunity: false }],
  ["senior stuck choosing a cache strategy", { theyHaveContext: true, opportunity: false }],
  ["staff RFC lead needed", { theyHaveContext: true, opportunity: true }],
  ["junior wants to speak at the guild", { theyHaveContext: false, opportunity: true }],
];
for (const [n, s] of cases) console.log(`${n}: ${mode(s)}`);
```

```text expect id=mentor-mode
new hire asking how deploys work: mentor
senior stuck choosing a cache strategy: coach
staff RFC lead needed: sponsor
junior wants to speak at the guild: sponsor
```

```js solution id=mentor-mode
function mode(s) {
  if (s.opportunity) return "sponsor";
  if (s.theyHaveContext) return "coach";
  return "mentor";
}
const cases = [
  ["new hire asking how deploys work", { theyHaveContext: false, opportunity: false }],
  ["senior stuck choosing a cache strategy", { theyHaveContext: true, opportunity: false }],
  ["staff RFC lead needed", { theyHaveContext: true, opportunity: true }],
  ["junior wants to speak at the guild", { theyHaveContext: false, opportunity: true }],
];
for (const [n, s] of cases) console.log(`${n}: ${mode(s)}`);
```

## Interview check

**Q: Mentoring vs sponsorship?**
> Mentoring is advice and shared experience; sponsorship is actively using your influence to get someone opportunities and visibility (nominating them, backing them in rooms they are not in). Sponsorship has more career impact.

**Q: How do you grow a mid-level engineer to senior?**
> Gap analysis against the ladder, one or two focus areas, a real stretch assignment that exercises them, coaching rather than doing it for them, regular feedback, and evidence gathered for the promotion case.

**Q: How do you know mentoring worked?**
> The mentee's outcomes: they handle situations independently that they could not before, they get promoted or take on scope, and they start growing others.

**Q: How do you mentor without becoming a bottleneck?**
> Coach with questions, delegate real ownership, set up peer mentoring and pairing, and write down recurring advice (docs, guides) so it scales beyond you.

**Q: How do you mentor someone more experienced than you in some area?**
> Focus on the areas where you add value (organizational context, influence, the product), learn from them in theirs, and treat it as a two-way exchange. Mentoring is not a seniority contest.
