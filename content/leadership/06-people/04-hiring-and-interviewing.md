---
title: Hiring and interviewing others
description: Designing structured interviews, writing evidence-based feedback, calibrating interviewers, and reducing bias in hiring decisions.
minutes: 13
objectives:
  - Design a structured interview loop with a rubric per competency
  - Write interview feedback that is evidence-based and decision-ready
  - Explain common biases in hiring and the mechanisms that reduce them
---

## Explain it like I'm 10

Leads help choose who joins the team. Doing it well means asking every candidate the same planned questions, writing down evidence, and checking yourself for unfair bias.

**Picture it:** judging a cake contest. If one judge tastes chocolate cakes only and another just looks at the icing, the results are unfair. Fair judges agree on what to score, taste every cake the same way, write notes before chatting, and compare scores afterwards.

**Tiny example:** a weak note says "great culture fit". A strong note says "explained the caching trade-off clearly, missed the invalidation case, recovered when prompted." Panel members score separately first, so one loud opinion does not sway everyone.

**Words to know:**
- **Structured interview**: the same questions and scoring guide for every candidate.
- **Evidence-based feedback**: notes about what the candidate actually said or did.
- **Bias**: unfair leaning, such as favouring people like yourself.
- **Halo effect**: one strong point colouring the whole judgement.
- **Calibration**: interviewers comparing scores so they judge consistently.
- **Hiring bar**: the standard a candidate must meet.

## Why leads are asked about hiring

At lead level you will design loops, train interviewers and make hire decisions. "How do you interview?" and "tell me about a hire that didn't work out" are common. Amazon frames this as *Hire and Develop the Best*: every hire should raise the bar.

## Structured interviews

Research on selection methods (Schmidt and Hunter's 1998 meta-analysis is the classic reference) consistently finds **structured** interviews predict job performance better than unstructured ones. Structure means:

1. **Defined competencies** for the role and level, mapped to rounds so each round owns a few.
2. **Same core questions** for every candidate in a round.
3. **Anchored rubric:** what a 1, 2, 3 and 4 look like for each competency.
4. **Independent written feedback** before any discussion.
5. **Decision by evidence** in a debrief or hiring committee.

## Writing feedback

Good feedback is decision-ready: a recommendation, a score per competency, and **evidence quotes**.

```text
Recommendation: Hire (3/4) for Senior Front-End
Problem solving: 3 - decomposed the autocomplete into debounce, cache and race handling unprompted;
                     needed a hint on cancelling stale requests (AbortController).
Code quality:    4 - typed the API, wrote two edge-case tests without being asked.
Communication:   3 - thought aloud throughout; summary at the end was long.
Concerns: limited evidence on accessibility; suggest probing in design round.
```

Bad feedback: "Seemed smart, good culture fit, would have a beer with them." That is the **affinity bias** talking.

## Bias and mitigation

| Bias | Effect | Mitigation |
|---|---|---|
| Affinity / similar-to-me | favor people like you | rubric, diverse panel |
| Halo / horns | one strong or weak moment colors all scores | score each competency separately with evidence |
| Anchoring | first opinion in debrief sways the rest | write feedback before reading others; junior voices speak first |
| Confirmation | look for evidence for your first impression | same questions for everyone |
| "Culture fit" | homogeneity | assess "values" against explicit, written values instead |

## Calibration

The cell flags interviewers whose average score deviates strongly from the panel, the first thing a hiring lead looks at when calibrating.

```js run
const scores = {
  alex: [3, 3, 4, 2, 3],
  bina: [4, 4, 4, 4, 3],
  chris: [2, 1, 2, 2, 1],
  dana: [3, 2, 3, 3, 3],
};
const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
const panel = avg(Object.values(scores).flat());
for (const [who, s] of Object.entries(scores)) {
  const d = avg(s) - panel;
  console.log(`${who.padEnd(6)} avg ${avg(s).toFixed(1)} ${Math.abs(d) >= 0.75 ? (d > 0 ? "lenient?" : "harsh?") : ""}`.trimEnd());
}
```

A flag is a reason to look at the feedback, not proof: the harsh interviewer may own the hardest round.

## Exercise: hiring decision

Write `decide(feedback)` for an array of `{ interviewer, score }` (1–4). Rules:

- any score of `1` → `"no hire (strong no from <names>)"` (names comma-separated, in input order)
- else average >= 3 → `"hire"`
- else average >= 2.5 → `"discuss"`
- else `"no hire"`

```js exercise id=hire-decision
function decide(feedback) {
  // TODO
  return "";
}
console.log(decide([{ interviewer: "a", score: 3 }, { interviewer: "b", score: 4 }, { interviewer: "c", score: 3 }]));
console.log(decide([{ interviewer: "a", score: 3 }, { interviewer: "b", score: 2 }, { interviewer: "c", score: 3 }, { interviewer: "d", score: 2 }]));
console.log(decide([{ interviewer: "a", score: 4 }, { interviewer: "b", score: 1 }, { interviewer: "c", score: 4 }]));
console.log(decide([{ interviewer: "a", score: 2 }, { interviewer: "b", score: 2 }]));
```

```text expect id=hire-decision
hire
discuss
no hire (strong no from b)
no hire
```

```js solution id=hire-decision
function decide(feedback) {
  const strongNo = feedback.filter(f => f.score === 1).map(f => f.interviewer);
  if (strongNo.length) return `no hire (strong no from ${strongNo.join(",")})`;
  const avg = feedback.reduce((s, f) => s + f.score, 0) / feedback.length;
  if (avg >= 3) return "hire";
  if (avg >= 2.5) return "discuss";
  return "no hire";
}
console.log(decide([{ interviewer: "a", score: 3 }, { interviewer: "b", score: 4 }, { interviewer: "c", score: 3 }]));
console.log(decide([{ interviewer: "a", score: 3 }, { interviewer: "b", score: 2 }, { interviewer: "c", score: 3 }, { interviewer: "d", score: 2 }]));
console.log(decide([{ interviewer: "a", score: 4 }, { interviewer: "b", score: 1 }, { interviewer: "c", score: 4 }]));
console.log(decide([{ interviewer: "a", score: 2 }, { interviewer: "b", score: 2 }]));
```

Real debriefs are not averages: a strong no is discussed, not auto-applied. The rule simply encodes "never average away a red flag".

## Interview check

**Q: How do you design an interview loop for a senior front-end engineer?**
> Define the level's competencies, assign each to a round (coding, front-end system design, behavioral, collaboration), write consistent questions with anchored rubrics, train interviewers, require independent written feedback, and decide in a debrief based on evidence.

**Q: Why are structured interviews better?**
> They are more predictive of job performance and fairer, because every candidate is assessed on the same competencies with the same questions and anchored criteria, reducing the room for bias.

**Q: What is wrong with "culture fit"?**
> It tends to mean "similar to us" and drives homogeneity. Assess against explicit written values and behaviors instead ("values alignment" or "culture add").

**Q: Tell me about a hire that didn't work out. What do they want to hear?**
> Ownership of the decision, what signal you missed in the loop, how you handled the situation fairly once it was clear, and what you changed in the hiring process afterwards.

**Q: How do you calibrate interviewers?**
> Shadowing and reverse-shadowing, reviewing written feedback for evidence quality, comparing score distributions across interviewers, and periodic sessions scoring the same recorded or mock interview.
