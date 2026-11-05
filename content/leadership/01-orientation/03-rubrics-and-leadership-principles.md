---
title: Rubrics and the Amazon Leadership Principles
description: How behavioral answers are actually scored, the common rubric dimensions, and why Amazon's 16 Leadership Principles are a useful universal checklist.
minutes: 12
objectives:
  - List the rubric dimensions most behavioral interviews score
  - Recall the 16 Amazon Leadership Principles and map stories to them
  - Explain what "strong hire" evidence looks like versus "lean no hire"
---

## Explain it like I'm 10

Interviewers do not score your answers by gut feeling alone. They use a rubric, a written list of what good looks like. Knowing common rubric points helps you tell stories that tick the boxes.

**Picture it:** a school talent show where judges have a score sheet: confidence, skill, originality, teamwork. A brilliant act that ignores two of those rows still scores lower than a good act that covers all four.

**Tiny example:** a story about fixing a bug might show "ownership" and "dive deep" but not "earn trust". Adding one sentence about how you kept your manager informed could cover a third row.

Amazon publishes 16 Leadership Principles, such as Customer Obsession and Ownership. Even if you are not interviewing at Amazon, they make a handy checklist of qualities most companies look for.

**Words to know:**
- **Rubric**: a written scoring guide with levels for each skill.
- **Dimension**: one row of the rubric, like communication or impact.
- **Leadership Principles**: Amazon's 16 named values used in its interviews.
- **Bar raiser**: an Amazon interviewer whose job is to keep hiring standards high.
- **Coverage**: how many rubric points your set of stories touches.

## What a rubric looks like

Behavioral rounds are increasingly **structured**: the interviewer has a list of questions and a rubric with anchored levels per dimension. A typical row:

| Dimension | 1 (no hire) | 2 (lean no) | 3 (lean hire) | 4 (strong hire) |
|---|---|---|---|---|
| Ownership | blames others, waits to be told | owns own tasks only | owns outcome of a project end to end | owns outcomes beyond their remit, fixes systemic causes |

Common dimensions across companies:

1. **Ownership / accountability:** do you own outcomes, including failures?
2. **Impact / results:** is there a measurable outcome at the right scope?
3. **Collaboration / conflict:** can you disagree productively?
4. **Influence / leadership:** do others change direction because of you?
5. **Growing others:** mentoring, feedback, hiring.
6. **Judgment / decision making:** do you weigh trade-offs and reverse when wrong?
7. **Dealing with ambiguity:** do you create structure?
8. **Communication:** clear, concise, adapted to audience.
9. **Self-awareness / learning:** do you reflect honestly?

## The Amazon Leadership Principles as a checklist

Amazon publishes 16 Leadership Principles (14 until 2021, when *Strive to be Earth's Best Employer* and *Success and Scale Bring Broad Responsibility* were added). Every Amazon interviewer is assigned two or three to probe. Even if you are not interviewing at Amazon, the list is the most widely copied behavioral rubric, so it works as a coverage checklist:

| # | Principle | Typical question |
|---|---|---|
| 1 | Customer Obsession | Tell me about a time you went beyond what the customer asked. |
| 2 | Ownership | Tell me about something outside your area you fixed. |
| 3 | Invent and Simplify | Tell me about a simplification you drove. |
| 4 | Are Right, A Lot | Tell me about a decision with incomplete data. |
| 5 | Learn and Be Curious | What did you learn recently, and how? |
| 6 | Hire and Develop the Best | Tell me about someone you grew. |
| 7 | Insist on the Highest Standards | Tell me about raising a quality bar. |
| 8 | Think Big | Tell me about a bold vision you drove. |
| 9 | Bias for Action | Tell me about a calculated risk you took quickly. |
| 10 | Frugality | Tell me about doing more with less. |
| 11 | Earn Trust | Tell me about receiving hard feedback. |
| 12 | Dive Deep | Tell me about a problem you only solved by going deep. |
| 13 | Have Backbone; Disagree and Commit | Tell me about disagreeing with your manager. |
| 14 | Deliver Results | Tell me about delivering under pressure. |
| 15 | Strive to be Earth's Best Employer | How did you make your team a better place to work? |
| 16 | Success and Scale Bring Broad Responsibility | Tell me about considering second-order effects of your work. |

## Scoring a story against the rubric

The cell models an interviewer's scoring sheet: each piece of evidence the candidate gives is tagged with a dimension and a strength, and the dimension score is the best evidence seen (interviewers anchor on the strongest example, but a single red flag can cap a dimension).

```js run
const evidence = [
  { dim: "ownership", strength: 3, note: "owned checkout migration end to end" },
  { dim: "ownership", strength: 4, note: "fixed the shared CI cache other teams relied on" },
  { dim: "conflict", strength: 2, note: "escalated to manager quickly" },
  { dim: "conflict", redFlag: true, note: "called peer 'incompetent'" },
  { dim: "growing-others", strength: 3, note: "mentored two juniors to mid" },
];
const scores = {};
for (const e of evidence) {
  const s = scores[e.dim] ?? { best: 0, capped: false };
  if (e.redFlag) s.capped = true; else s.best = Math.max(s.best, e.strength);
  scores[e.dim] = s;
}
for (const [dim, s] of Object.entries(scores)) console.log(`${dim}: ${s.capped ? Math.min(s.best, 1) : s.best}`);
```

A single contemptuous remark about a colleague capped the conflict dimension at 1. This mirrors real debriefs: **red flags (blame, contempt, dishonesty, no reflection) outweigh polish.**

## Exercise: principle coverage

Given stories tagged with Amazon LP numbers, return the list of principle numbers (1–16) with no story, and the story that covers the most principles. Print both as in the expected output.

```js exercise id=lp-coverage
function coverage(stories) {
  // TODO: return { uncovered: number[], best: string }
  return { uncovered: [], best: "" };
}
const stories = [
  { name: "perf budget", lps: [1, 7, 8, 12] },
  { name: "outage", lps: [2, 11, 12, 14] },
  { name: "mentoring", lps: [6, 15] },
  { name: "pushback", lps: [1, 13, 4, 9, 3] },
];
const r = coverage(stories);
console.log(r.uncovered.join(","));
console.log(r.best);
```

```text expect id=lp-coverage
5,10,16
pushback
```

```js solution id=lp-coverage
function coverage(stories) {
  const seen = new Set(stories.flatMap(s => s.lps));
  const uncovered = [];
  for (let i = 1; i <= 16; i++) if (!seen.has(i)) uncovered.push(i);
  let best = stories[0];
  for (const s of stories) if (s.lps.length > best.lps.length) best = s;
  return { uncovered, best: best.name };
}
const stories = [
  { name: "perf budget", lps: [1, 7, 8, 12] },
  { name: "outage", lps: [2, 11, 12, 14] },
  { name: "mentoring", lps: [6, 15] },
  { name: "pushback", lps: [1, 13, 4, 9, 3] },
];
const r = coverage(stories);
console.log(r.uncovered.join(","));
console.log(r.best);
```

## Interview check

**Q: What makes an answer "strong hire" rather than "lean hire"?**
> Scope and causality. Lean hire: you did good work on your task. Strong hire: you owned an outcome beyond your remit, your specific actions clearly caused the result, it is quantified, and you reflect on what you would do differently.

**Q: Which behaviors cap a score regardless of the story?**
> Blaming others, contempt for colleagues or users, taking credit for team work, inability to name any mistake, and inconsistencies under follow-up that suggest the story is embellished.

**Q: How many Amazon Leadership Principles are there and which were added most recently?**
> Sixteen. "Strive to be Earth's Best Employer" and "Success and Scale Bring Broad Responsibility" were added in 2021.

**Q: What does "Disagree and Commit" really mean?**
> Raise your disagreement clearly and with data before a decision, and once the decision is made, commit fully to making it succeed, without sabotage or "I told you so". It does not mean silently going along.

**Q: Why prepare against a rubric even if the company does not publish one?**
> Because nearly all structured behavioral rubrics score the same handful of dimensions. Covering them deliberately means no interviewer leaves with an empty box.
