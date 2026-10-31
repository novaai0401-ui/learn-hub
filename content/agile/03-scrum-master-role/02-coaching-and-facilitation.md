---
title: Coaching and facilitation
description: Powerful questions, GROW, listening, and decision rules.
minutes: 12
objectives:
  - Use powerful questions and GROW
  - Facilitate a decision with a clear rule
---

## Coaching

Listen at three levels: your reaction, the person, the room. Ask open, non-leading questions: "What outcome would make this worth your time?" "What have you already tried?" **GROW**: Goal, Reality, Options, Will. "Have you considered X?" is advice in disguise.

## Facilitation

A facilitator owns the process and stays neutral on content. State purpose, output, timebox, and **how we will decide**.

- **1-2-4-All**: alone, pairs, fours, whole group.
- **Fist of five**: 3 or more means I can support it.
- **Dot voting**: quick prioritisation.
- **Decider with input**: a named person decides after hearing all.

Silent writing first is the best single fix for dominant voices.

```js run
function fist(votes) {
  const low = votes.filter(v => v < 3);
  return low.length ? `discuss: ${low.length} low vote(s)` : "consent";
}
console.log(fist([4, 5, 3, 3]));
console.log(fist([4, 2, 5, 1]));
```

## Exercise: dot vote

Print the top option.

```js exercise id=dot
const votes = ["ci", "tests", "ci", "docs", "tests", "ci"];
// TODO
console.log("");
```

```text expect id=dot
ci
```

```js solution id=dot
const votes = ["ci", "tests", "ci", "docs", "tests", "ci"];
const c = {};
for (const v of votes) c[v] = (c[v] || 0) + 1;
console.log(Object.keys(c).sort((a, b) => c[b] - c[a])[0]);
```

## Interview check

**Q: What makes a question powerful?**
> It is open, short, curious, and I do not hold the answer. For example: "What would have to be true for this to work?" If I already have an answer in mind, it is advice disguised as a question.

**Q: How do you handle a dominant voice?**
> Change the process with silent writing and round robins, then speak to them privately.

**Q: When should a Scrum Master not facilitate?**
> When they have a stake in the outcome. Rotate facilitators. I would also step back so that I can take part in a Retrospective about my own role, and so the team builds the skill.

**Q: Consensus versus consent?**
> Consensus means all agree. Consent means no reasoned objection; it is faster and fine for safe-to-try decisions.

**Q: A meeting ends with no decision. What failed?**
> Usually no stated decision rule or owner. Next time I state the purpose, the output and how we decide at the start. If information is missing, the outcome should be a named person fetching it by a date.
