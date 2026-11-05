---
title: Psychological safety
description: What psychological safety is (and is not), the research behind it, how a lead builds it day to day, and how to tell a story about it.
minutes: 12
objectives:
  - Define psychological safety and distinguish it from comfort or low standards
  - Describe behaviors that build or destroy it
  - Measure it roughly with a team survey and act on the result
---

## Explain it like I'm 10

Psychological safety is a team's shared belief that it is safe to speak up, ask a "silly" question, or admit a mistake without being punished or embarrassed. Research shows such teams learn and perform better.

**Picture it:** a classroom where you can put your hand up and say "I do not understand" without anyone laughing. Pupils there ask more, so the teacher finds confusion early. It does not mean nobody is ever told their work needs fixing; high standards and safety go together.

**Tiny example:** after a bug, a lead says, "Thanks for flagging it so fast. What made it easy to miss?" rather than "Who did this?" Next time, people report problems sooner.

A rough survey asks people to agree or disagree with statements; some are worded the opposite way, so their scores are flipped before averaging.

**Words to know:**
- **Psychological safety**: feeling safe to take interpersonal risks in a team.
- **Amy Edmondson**: the researcher who defined the term.
- **Project Aristotle**: Google's study that found it was the top factor in effective teams.
- **Interpersonal risk**: speaking up in a way that might make you look bad.
- **Reverse scoring**: flipping the score of negatively worded survey items.

## Definition

Amy Edmondson (Harvard, 1999) defined team psychological safety as a shared belief that **the team is safe for interpersonal risk-taking**: asking questions, admitting mistakes, disagreeing, proposing half-formed ideas, without fear of embarrassment or punishment.

Google's **Project Aristotle** (re:Work, 2015) studied 180+ teams and found psychological safety was the most important of five dynamics of effective teams (with dependability, structure and clarity, meaning, and impact).

## What it is not

It is **not** being nice, avoiding conflict, or lowering standards. Edmondson's framing pairs safety with accountability:

```text
                      low standards        high standards
  high safety         comfort zone         LEARNING ZONE
  low safety          apathy zone          anxiety zone
```

The aim is high safety *and* high standards: people can say "I broke it" or "I think this design is wrong" precisely because the bar matters.

## What a lead does

- **Model fallibility:** "I don't know", "I was wrong about the cache", "here is my mistake from last week". Leaders go first.
- **Respond productively to bad news:** thank the messenger. How you react to the first incident report determines whether you get the second.
- **Invite input explicitly:** "What am I missing?" and call on quieter people; let juniors speak first in reviews.
- **Blameless postmortems** (module 08).
- **Frame work as learning:** "We haven't done this before; we will get things wrong; tell me early."
- **Stop contempt immediately:** sarcasm in reviews, eye-rolling at questions. Silence from the lead endorses it.

## A rough survey

Edmondson's research uses a seven-item survey with some reverse-scored items (agreement with a negative statement means *less* safety). A simplified version:

```js run
const questions = [
  { q: "If you make a mistake on this team, it is often held against you.", reverse: true },
  { q: "Members of this team are able to bring up problems and tough issues.", reverse: false },
  { q: "It is safe to take a risk on this team.", reverse: false },
  { q: "It is difficult to ask other members of this team for help.", reverse: true },
];
const responses = [ [2, 6, 5, 3], [1, 7, 6, 2], [5, 3, 2, 6] ]; // 1..7 agreement, one row per person
const score = r => r.map((v, i) => (questions[i].reverse ? 8 - v : v));
const perPerson = responses.map(r => score(r).reduce((a, b) => a + b, 0) / r.length);
console.log(perPerson.map(x => x.toFixed(2)));
console.log(`team mean: ${(perPerson.reduce((a, b) => a + b, 0) / perPerson.length).toFixed(2)} / 7`);
```

The third person scores much lower than the others. A low **outlier** is often more important than the mean: one person feeling unsafe is a conversation you need to have (carefully, if responses are anonymous).

## Exercise: reverse scoring

Write `safetyScore(answers, reverse)` where `answers` are 1–7 and `reverse` is an array of booleans. Reverse items are scored as `8 - v`. Return the mean rounded to 2 decimals as a number. Then print `"learning"` if the score >= 5 and `standardsHigh` is true, `"comfort"` if >= 5 and not, `"anxiety"` if < 5 and `standardsHigh`, else `"apathy"`.

```js exercise id=safety-score
function safetyScore(answers, reverse) {
  // TODO
  return 0;
}
function zone(score, standardsHigh) {
  // TODO
  return "";
}
const rev = [true, false, false, true];
const s1 = safetyScore([2, 6, 5, 3], rev);
const s2 = safetyScore([6, 3, 2, 6], rev);
console.log(s1, zone(s1, true));
console.log(s2, zone(s2, true));
console.log(zone(6, false), zone(2, false));
```

```text expect id=safety-score
5.5 learning
2.25 anxiety
comfort apathy
```

```js solution id=safety-score
function safetyScore(answers, reverse) {
  const total = answers.reduce((s, v, i) => s + (reverse[i] ? 8 - v : v), 0);
  return Math.round((total / answers.length) * 100) / 100;
}
function zone(score, standardsHigh) {
  if (score >= 5) return standardsHigh ? "learning" : "comfort";
  return standardsHigh ? "anxiety" : "apathy";
}
const rev = [true, false, false, true];
const s1 = safetyScore([2, 6, 5, 3], rev);
const s2 = safetyScore([6, 3, 2, 6], rev);
console.log(s1, zone(s1, true));
console.log(s2, zone(s2, true));
console.log(zone(6, false), zone(2, false));
```

## Interview check

**Q: What is psychological safety?**
> A shared belief within a team that it is safe to take interpersonal risks: ask questions, admit mistakes, disagree, raise concerns, without fear of punishment or humiliation (Edmondson, 1999).

**Q: Does psychological safety mean lowering the bar?**
> No. Combined with high standards it produces a learning zone; safety without standards is a comfort zone, and standards without safety produce anxiety and hidden problems.

**Q: How do you build it as a lead?**
> Model fallibility, react to bad news with thanks, invite dissent explicitly, run blameless postmortems, and shut down contempt immediately.

**Q: What did Project Aristotle find?**
> Google's study of its teams found psychological safety was the most important of five dynamics of effective teams, ahead of dependability, structure and clarity, meaning and impact.

**Q: How would you notice low psychological safety?**
> Silence in meetings, issues surfacing late or in private, no one admitting mistakes, incidents discovered by customers first, the same few voices in every discussion, and low anonymous survey scores or outliers.
