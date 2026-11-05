---
title: STAR and CARL
description: The structure behind every behavioral answer, how long each part should take, and a checker that flags missing parts and too much "we".
minutes: 14
objectives:
  - Structure an answer as Situation, Task, Action, Result (and CARL as the compact variant)
  - Budget time so Action dominates and Result is quantified
  - Detect weak answers with an automated STAR checker
---

## Explain it like I'm 10

When asked "tell me about a time when...", a good answer has a clear shape. STAR is the most common shape: what the situation was, what your task was, what you did, and what happened.

**Picture it:** telling your family about a football match. "We were losing 2-0 (situation). I was the goalkeeper and had to stop more goals (task). I moved my defenders closer and dived for every shot (action). We drew 2-2 (result)." Most of the time should go on the action, and you should say "I" for what you did, not "we" for everything.

**Tiny example:** a two-minute answer might spend 20 seconds on situation and task, 70 seconds on action, and 30 seconds on result and what you learned.

CARL is a cousin: Context, Action, Result, Learning, which adds the lesson at the end.

**Words to know:**
- **STAR**: Situation, Task, Action, Result.
- **CARL**: Context, Action, Result, Learning.
- **Situation**: the background in a sentence or two.
- **Action**: the specific steps you took; the heart of the answer.
- **Result**: what changed, ideally with a number.
- **Pronoun ratio**: how often you say "I" versus "we"; too much "we" hides your part.

## STAR

| Part | Question it answers | Share of a 2–3 minute answer |
|---|---|---|
| **S**ituation | Where, when, what was at stake? | ~10–15% |
| **T**ask | What was *your* responsibility or goal? | ~10% |
| **A**ction | What did *you* do, step by step, and why? | ~60% |
| **R**esult | What changed, measured? What did you learn? | ~15–20% |

**CARL** (Context, Action, Result, Learning) merges S and T and makes the reflection explicit. Senior interviewers almost always ask "what would you do differently?", so build the **L** in either way.

## The common failures

1. **Situation sprawl.** Three minutes of org chart, thirty seconds of action. Fix: one or two sentences of context, then "my job was...".
2. **"We" everywhere.** The interviewer is hiring you. "We migrated to Next.js" tells them nothing about what you did. Use "we" for the team outcome and "I" for your actions.
3. **No numbers.** "It went much faster" versus "p95 build time dropped from 14 to 6 minutes". If you have no hard metric, use a proxy: number of teams adopting, incidents per quarter, review turnaround.
4. **No conflict or difficulty.** A story with no obstacle shows no judgment.
5. **No reflection.** Ending at the result misses the learning signal.

## A model answer, annotated

> **S:** Our checkout micro-frontend had grown to a 1.2 MB bundle and conversion on mobile had dropped 3% over two quarters.
> **T:** As the front-end lead for checkout, I owned getting mobile performance back within our 2.5 s LCP budget without freezing feature work.
> **A:** I profiled with Lighthouse CI and the Webpack bundle analyzer and found two duplicated copies of a date library and an eagerly loaded payments SDK. I proposed lazy-loading the SDK behind the payment step and wrote a short RFC because it changed how the platform team shared dependencies through Module Federation. The platform lead objected that lazy-loading would delay the payment form; I prototyped it with prefetch on hover and showed the delay was under 100 ms on a mid-range Android device. I paired with two engineers on the change and added a bundle-size check to CI.
> **R:** Bundle dropped to 640 KB, mobile LCP from 3.6 s to 2.2 s, and conversion recovered within a month. The CI check has since caught four regressions. **L:** I would have added the budget check before the problem, not after; I now set budgets at the start of any new micro-frontend.

## The STAR checker

The cell encodes the rules above against a structured story. It counts first-person singular versus plural pronouns in the Action, checks that the Result contains a number, and checks each part is present.

```js run
function checkStar(story) {
  const issues = [];
  for (const part of ["situation", "task", "action", "result"]) {
    if (!story[part] || story[part].trim().length < 10) issues.push(`missing ${part}`);
  }
  const words = (story.action ?? "").toLowerCase().match(/\b[a-z']+\b/g) ?? [];
  const i = words.filter(w => ["i", "my", "me", "i'm", "i've"].includes(w)).length;
  const we = words.filter(w => ["we", "our", "us", "we're", "we've"].includes(w)).length;
  const ratio = i + we === 0 ? 0 : i / (i + we);
  if (ratio < 0.6) issues.push(`action is ${Math.round(ratio * 100)}% "I" (aim for 60%+)`);
  if (!/\d/.test(story.result ?? "")) issues.push("result has no number");
  if (!story.learning) issues.push("no learning");
  const total = ["situation", "task", "action", "result"].reduce((n, p) => n + (story[p]?.length ?? 0), 0);
  const actionShare = (story.action?.length ?? 0) / total;
  if (actionShare < 0.4) issues.push(`action is only ${Math.round(actionShare * 100)}% of the answer`);
  return issues.length ? issues : ["looks solid"];
}

console.log(checkStar({
  situation: "Our team had a slow build and everyone was frustrated with it.",
  task: "We needed to fix it.",
  action: "We looked at the config and we changed some loaders and our builds got faster.",
  result: "Builds were much faster.",
}));
```

## Exercise: pronoun ratio

Write `iRatio(text)` returning the percentage (rounded to the nearest integer) of first-person **singular** pronouns (`i`, `me`, `my`) among all first-person pronouns (`i`, `me`, `my`, `we`, `us`, `our`), case-insensitive, whole words only. Return `0` when there are none.

```js exercise id=i-ratio
function iRatio(text) {
  // TODO
  return 0;
}
console.log(iRatio("I profiled the bundle and my RFC convinced us; we shipped it."));
console.log(iRatio("We did it. Our team rocks."));
console.log(iRatio("The build was fixed."));
console.log(iRatio("I wrote it, I tested it, I shipped it, then we celebrated."));
```

```text expect id=i-ratio
50
0
0
75
```

```js solution id=i-ratio
function iRatio(text) {
  const words = text.toLowerCase().match(/\b[a-z]+\b/g) ?? [];
  const singular = words.filter(w => ["i", "me", "my"].includes(w)).length;
  const plural = words.filter(w => ["we", "us", "our"].includes(w)).length;
  if (singular + plural === 0) return 0;
  return Math.round((singular / (singular + plural)) * 100);
}
console.log(iRatio("I profiled the bundle and my RFC convinced us; we shipped it."));
console.log(iRatio("We did it. Our team rocks."));
console.log(iRatio("The build was fixed."));
console.log(iRatio("I wrote it, I tested it, I shipped it, then we celebrated."));
```

## Exercise: find the missing parts

Write `missingParts(story)` returning the STAR+L part names (`situation`, `task`, `action`, `result`, `learning`) that are absent or blank (only whitespace), in that order, joined by `,`; return `"none"` if all are present.

```js exercise id=star-missing
function missingParts(story) {
  // TODO
  return "none";
}
console.log(missingParts({ situation: "x", task: "y", action: "z", result: "r", learning: "l" }));
console.log(missingParts({ situation: "x", action: "  ", result: "r" }));
console.log(missingParts({}));
```

```text expect id=star-missing
none
task,action,learning
situation,task,action,result,learning
```

```js solution id=star-missing
function missingParts(story) {
  const parts = ["situation", "task", "action", "result", "learning"];
  const miss = parts.filter(p => !story[p] || !story[p].trim());
  return miss.length ? miss.join(",") : "none";
}
console.log(missingParts({ situation: "x", task: "y", action: "z", result: "r", learning: "l" }));
console.log(missingParts({ situation: "x", action: "  ", result: "r" }));
console.log(missingParts({}));
```

## Interview check

**Q: What share of a STAR answer should be Action?**
> Roughly 60%. Situation and Task are context; the interviewer scores what you did and why, then the measured result.

**Q: Is it wrong to say "we"?**
> No, but use it for team outcomes and context. Your actions should be "I". If the interviewer has to ask "what did you specifically do?", the answer was too "we"-heavy.

**Q: What if the result was not measurable?**
> Use the best proxy you have (adoption, incident count, review turnaround, survey results, a decision that was made) and be honest that it is a proxy. Never invent numbers; follow-ups will expose them.

**Q: What is CARL and why might you prefer it?**
> Context, Action, Result, Learning. It folds Situation and Task together, which keeps the setup short, and makes reflection a mandatory part, which senior rubrics score.

**Q: How long should a behavioral answer be?**
> About two to three minutes for the first pass, then let the interviewer steer with follow-ups. Long monologues use up the time they need for other questions and hide the signal.
