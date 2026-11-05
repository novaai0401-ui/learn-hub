---
title: Rapid-fire leadership Q&A
description: Forty short questions across the whole track with one- or two-sentence model answers, plus a Leitner-box drill to rehearse them.
minutes: 15
objectives:
  - Answer core leadership concept questions in one or two sentences
  - Rehearse with spaced repetition using a Leitner box
  - Identify the topics where your answers are still slow or vague
---

## Explain it like I'm 10

This lesson is a quick-fire review of the whole track: short questions with one- or two-sentence answers, plus a simple way to practise them so they stick.

**Picture it:** flash cards for times tables. You keep cards in boxes. Get a card right and it moves to the next box, which you check less often. Get it wrong and it goes back to box one, which you check every day. Soon you spend your time on the cards you find hardest.

**Tiny example:** "What is an error budget?" lives in box 2. You answer correctly, so it moves to box 3, checked every few days. "What is WSJF?" you get wrong, so it drops back to box 1.

**Words to know:**
- **Rapid-fire**: short questions answered in under 20 seconds.
- **Leitner box**: a flash-card system where cards move between boxes based on your answers.
- **Spaced repetition**: reviewing things at growing intervals to remember them longer.
- **Model answer**: a short, correct sample reply.
- **Recall**: pulling an answer from memory without looking.

## Concepts (answer each in under 20 seconds)

| # | Question | Model answer |
|---|---|---|
| 1 | STAR? | Situation, Task, Action, Result; Action ~60% of the answer. |
| 2 | CARL? | Context, Action, Result, Learning; makes reflection mandatory. |
| 3 | Senior vs staff in one line? | Senior delivers a team-sized problem; staff finds and solves multi-team problems through others and mechanisms. |
| 4 | StaffEng archetypes? | Tech Lead, Architect, Solver, Right Hand. |
| 5 | How many Amazon LPs? | Sixteen (two added in 2021). |
| 6 | Disagree and commit? | Argue with data before the decision, fully support it after. |
| 7 | RFC vs ADR? | RFC proposes and debates; ADR records a decision permanently. |
| 8 | Nygard ADR sections? | Title, Status, Context, Decision, Consequences. |
| 9 | Why non-goals? | Bound scope and pre-empt review debates. |
| 10 | One-way vs two-way door? | Irreversible decisions get care; reversible ones get speed. |
| 11 | Fowler's debt quadrant axes? | Reckless/prudent x deliberate/inadvertent. |
| 12 | How to prioritise debt? | Interest (cost per touch x touches) vs fix cost; hotspots first. |
| 13 | Purpose of code review? | Knowledge sharing and design feedback first, defects second. |
| 14 | Build vs buy first question? | Is it a differentiator? |
| 15 | PERT expected time? | (O + 4M + P) / 6. |
| 16 | PERT SD? | (P - O) / 6; variances add across independent tasks. |
| 17 | Brooks's law? | Adding people to a late project makes it later. |
| 18 | Little's law? | WIP = throughput x cycle time. |
| 19 | Critical path? | Longest dependent chain; sets earliest finish. |
| 20 | Risk exposure? | Probability x impact. |
| 21 | DORA metrics? | Five since 2024: deploy frequency, change lead time, failed deployment recovery time (throughput); change fail rate, deployment rework rate (instability). |
| 22 | Speed vs stability trade-off? | DORA says top performers achieve both. |
| 23 | Goodhart's law? | A measure that becomes a target stops measuring. |
| 24 | RICE? | Reach x Impact x Confidence / Effort. |
| 25 | WSJF? | Cost of Delay / Job Size; CoD = value + time criticality + risk reduction. |
| 26 | SBI? | Situation, Behavior, Impact (+ Intent in SBII). |
| 27 | Mentor vs sponsor? | Mentor advises; sponsor spends influence to create opportunities. |
| 28 | Psychological safety? | Shared belief it's safe to take interpersonal risks (Edmondson). |
| 29 | Project Aristotle's top factor? | Psychological safety. |
| 30 | RACI's A? | The single accountable owner who signs off. |
| 31 | DACI? | Driver, Approver, Contributors, Informed. |
| 32 | BLUF? | Bottom line up front. |
| 33 | Pyramid principle? | Answer first, then grouped arguments, then data (Minto). |
| 34 | Mitigate or root-cause first? | Mitigate. |
| 35 | Incident commander's job? | Coordinate, decide, communicate; not debug. |
| 36 | Blameless means? | Focus on contributing causes, not individuals, assuming good intent. |
| 37 | Error budget at 99.9% / 30 d? | About 43 minutes. |
| 38 | BATNA? | Best alternative to a negotiated agreement. |
| 39 | Vesting cliff? | No vesting until the cliff (often 12 months), then accrued portion vests. |
| 40 | First 30 days as a lead? | Listen and learn; ship something small; write "what I heard". |

## Leitner-box drill

A Leitner box is spaced repetition with boxes: a correct answer moves the card up one box (reviewed less often), a miss sends it back to box 1. Review box 1 every session, box 2 every 2nd, box 3 every 4th.

```js run
function due(box, session) { return session % (2 ** (box - 1)) === 0; }
const cards = [{ id: 21, box: 1 }, { id: 25, box: 2 }, { id: 16, box: 3 }];
for (let s = 1; s <= 4; s++) console.log(`session ${s}: ${cards.filter(c => due(c.box, s)).map(c => c.id).join(",")}`);
```

## Exercise: Leitner update

Write `review(cards, results, maxBox)` where `results` maps card id to `true` (correct) or `false`. Correct moves a card up one box (capped at `maxBox`); wrong moves it to box 1; cards not in `results` are unchanged. Print each card as `id:box`, space-separated, then the count of cards in box 1.

```js exercise id=leitner
function review(cards, results, maxBox) {
  // TODO
}
review(
  [{ id: 1, box: 1 }, { id: 2, box: 3 }, { id: 3, box: 2 }, { id: 4, box: 3 }, { id: 5, box: 1 }],
  { 1: true, 2: false, 3: true, 4: true },
  3,
);
```

```text expect id=leitner
1:2 2:1 3:3 4:3 5:1
box1: 2
```

```js solution id=leitner
function review(cards, results, maxBox) {
  const next = cards.map(c => {
    if (!(c.id in results)) return c;
    return { ...c, box: results[c.id] ? Math.min(maxBox, c.box + 1) : 1 };
  });
  console.log(next.map(c => `${c.id}:${c.box}`).join(" "));
  console.log(`box1: ${next.filter(c => c.box === 1).length}`);
}
review(
  [{ id: 1, box: 1 }, { id: 2, box: 3 }, { id: 3, box: 2 }, { id: 4, box: 3 }, { id: 5, box: 1 }],
  { 1: true, 2: false, 3: true, 4: true },
  3,
);
```

## Interview check

**Q: In one sentence, what is the difference between a lead and a senior engineer?**
> A senior engineer is measured mainly by their own excellent output; a lead is measured by the output, growth and decisions of the team and the systems they shape.

**Q: Name two delivery metrics you'd never use for individual performance, and why.**
> Story points and PR or commit counts: they are easily gamed, punish collaboration such as reviewing and pairing, and say nothing about value delivered.

**Q: One-line answer: how do you handle a disagreement with your manager?**
> Privately and with data and options, respecting their decision rights, then committing fully once a decision is made.

**Q: One-line answer: what is your approach to tech debt?**
> Prioritise by the interest it charges on frequently touched code, fund it through a standing capacity allocation, and pay it down incrementally rather than by rewrite.

**Q: One-line answer: first thing you do in an incident?**
> Declare it with a severity, assign roles, check what changed, and mitigate (roll back or disable) before looking for root cause.
