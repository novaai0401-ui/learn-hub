---
title: Delivering stories and surviving follow-ups
description: How interviewers probe a story, the follow-up questions you must have answers for, and how to quantify results honestly.
minutes: 12
objectives:
  - Anticipate the standard follow-up probes and prepare for each
  - Quantify results as before/after with a relative change
  - Recover when a story goes off the rails
---

## Explain it like I'm 10

Telling the first version of a story is the easy part. Good interviewers then ask follow-up questions to check it is real and to see how deep your part went.

**Picture it:** you tell a friend you built a tree house. They ask: "How did you get the planks up? What would you change? Who helped? What went wrong?" If you really built it, you can answer. If you only watched, the answers get vague fast.

**Tiny example:** you say "load time dropped 40 percent". A follow-up is "from what to what, measured how?" A strong reply: "from 5 seconds to 3 at the 75th percentile, measured with real-user monitoring over two weeks".

Be honest with numbers: if you do not know exactly, give a range and say how you know it.

**Words to know:**
- **Follow-up / probe**: a question that digs deeper into your story.
- **Quantify**: put a number on a result.
- **Baseline**: the value before your change.
- **Percentile (p75)**: the value that 75 percent of measurements are at or below.
- **Recovery**: calmly fixing a story that is going badly, such as admitting a gap.

## Interviewers dig, deliberately

A trained interviewer treats your first answer as an index, then drills into one or two points. The standard probes:

| Probe | What they test |
|---|---|
| "What did *you* specifically do?" | attribution: you vs the team |
| "Why did you choose that over X?" | judgment, alternatives considered |
| "Who disagreed, and how did you handle it?" | conflict and influence |
| "How did you measure that?" | honesty of the result |
| "What would you do differently?" | self-awareness |
| "What happened after you left / six months later?" | durability, mechanisms |
| "What was the hardest part?" | whether there was any real difficulty |

Amazon calls this **diving deep**: interviewers are coached to keep asking until they reach the level of detail only someone who did the work would know. If your story is borrowed or inflated, this is where it collapses.

## Quantifying honestly

Express results as **before → after, relative change, timeframe**: "p75 LCP 3.6 s → 2.2 s (39% lower) within six weeks." If you only know approximations, say "roughly". If you lack data, say how you would have measured it, which is itself a senior signal.

Good metric families for front-end leads:

- **User:** Core Web Vitals (LCP, INP, CLS), conversion, error rate, accessibility issues
- **Delivery:** lead time, deploy frequency, change failure rate, build time, PR cycle time
- **Quality:** escaped defects, flaky test rate, incident count
- **People:** promotion of mentees, onboarding time to first PR, retention, eNPS

## Probe generator

The cell inspects a structured story and lists the follow-ups an interviewer is most likely to ask, based on what is thin. Use it on your own bank: if the list is long, the story is not ready.

```js run
function probes(s) {
  const out = [];
  if (!s.myActions || s.myActions.length < 2) out.push("What did you specifically do?");
  if (!s.alternatives?.length) out.push("What alternatives did you consider?");
  if (!s.metric) out.push("How did you measure success?");
  if (!s.opposition) out.push("Did anyone disagree? How did you handle it?");
  if (!s.learning) out.push("What would you do differently?");
  if (!s.afterwards) out.push("What happened six months later?");
  return out;
}
console.log(probes({
  myActions: ["profiled bundle", "wrote RFC", "paired on change"],
  alternatives: ["SSR only", "drop SDK"],
  metric: { name: "LCP", before: 3.6, after: 2.2, unit: "s" },
  opposition: "platform lead worried about payment form delay",
}));
```

## When a story goes wrong

- **You realize mid-answer it is the wrong story.** Say so: "Actually, a better example is..." Interviewers value the self-correction.
- **You do not remember a detail.** "I don't remember the exact number; it was in the range of X, and the order of magnitude is what drove the decision." Never fabricate.
- **The interviewer seems unconvinced.** Ask: "Would it help if I went deeper into the decision or the people side?" This hands them the steering wheel.

## Exercise: format a result

Write `formatResult(m)` for `m = { name, before, after, unit, weeks }` returning `"<name> <before><unit> -> <after><unit> (<pct>% <lower|higher>) in <weeks> weeks"`, where `pct` is the absolute relative change rounded to the nearest integer. If `before === after`, return `"<name> unchanged"`.

```js exercise id=format-result
function formatResult(m) {
  // TODO
  return "";
}
console.log(formatResult({ name: "LCP", before: 3.6, after: 2.2, unit: "s", weeks: 6 }));
console.log(formatResult({ name: "deploys/week", before: 4, after: 10, unit: "", weeks: 12 }));
console.log(formatResult({ name: "build", before: 14, after: 14, unit: "min", weeks: 2 }));
```

```text expect id=format-result
LCP 3.6s -> 2.2s (39% lower) in 6 weeks
deploys/week 4 -> 10 (150% higher) in 12 weeks
build unchanged
```

```js solution id=format-result
function formatResult(m) {
  if (m.before === m.after) return `${m.name} unchanged`;
  const pct = Math.round(Math.abs((m.after - m.before) / m.before) * 100);
  const dir = m.after < m.before ? "lower" : "higher";
  return `${m.name} ${m.before}${m.unit} -> ${m.after}${m.unit} (${pct}% ${dir}) in ${m.weeks} weeks`;
}
console.log(formatResult({ name: "LCP", before: 3.6, after: 2.2, unit: "s", weeks: 6 }));
console.log(formatResult({ name: "deploys/week", before: 4, after: 10, unit: "", weeks: 12 }));
console.log(formatResult({ name: "build", before: 14, after: 14, unit: "min", weeks: 2 }));
```

## Interview check

**Q: The interviewer keeps asking "why?" on one decision. What is happening?**
> They are diving deep to verify you made the decision and understood its trade-offs. Answer with the alternatives you rejected and the specific constraint that ruled each one out.

**Q: You cannot remember the exact metric. What do you say?**
> Give the honest range or order of magnitude and say it is approximate. Fabricated precision is a red flag when the follow-up asks how it was measured.

**Q: What is a good answer to "what would you do differently?"**
> A specific, non-trivial change in your own behavior or approach, with the reason ("I would have set the budget at project start, because retrofitting it cost a sprint"), not "nothing" and not a disguised boast.

**Q: Why ask about "six months later"?**
> To see whether the result lasted and whether you built a mechanism rather than a one-off fix. Durable outcomes are a staff-level signal.

**Q: How do you recover from starting with the wrong story?**
> Name it and switch: "a better example is...". Self-correcting quickly shows judgment; ploughing on with a poor fit wastes the time and the signal.
