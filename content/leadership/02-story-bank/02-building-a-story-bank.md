---
title: Building a story bank
description: Mining your career for 8 to 12 strong stories, tagging them against competencies, and picking the right one under pressure.
minutes: 13
objectives:
  - Mine your experience systematically for candidate stories
  - Build a story-by-competency matrix and spot gaps
  - Select the best story for a question without reusing one too often in a loop
---

## Explain it like I'm 10

Instead of memorising answers to hundreds of questions, you prepare a small set of strong true stories and learn which questions each one can answer.

**Picture it:** a toolbox with ten good tools rather than a thousand flimsy ones. A hammer can hang a picture or fix a chair. In the same way, one story about a tricky migration can answer "conflict", "influence" and "hard deadline" questions.

**Tiny example:** you list 10 stories down the side of a grid and skills like conflict, failure, mentoring and ambiguity across the top. You tick which skills each story shows. When a question comes, pick a story that fits; if a skill has only one story, save that story for that question.

**Words to know:**
- **Story bank**: your prepared set of 8 to 12 real stories.
- **Competency**: a skill interviewers test, like ownership or conflict handling.
- **Matrix**: the grid of stories against competencies.
- **Mining**: going back through your career to find good stories.
- **Rarest-first**: using a story for the skill that has the fewest other stories, so you do not run out.

## Why a bank, not a script

You cannot predict the exact questions, but you can predict the **competencies**. With 8–12 well-prepared stories, each tagged with three or four competencies, you can answer almost any behavioral question by picking and re-angling a story. Memorized scripts sound rehearsed and break under follow-up; a bank of deeply remembered stories does not.

## Mining stories

Walk through each role of the last 5–7 years (older stories read as stale at 13+ years, unless they are uniquely strong) and list:

- projects you led or significantly shaped
- the worst incident you were involved in
- a decision you would reverse
- a time you changed someone's mind, or they changed yours
- a person you grew, and a person you struggled with
- a time you said no, or should have
- anything you started that others adopted

For each, write a **one-line hook**, the **numbers**, your **specific actions**, and the **difficulty**. Prefer stories where the difficulty was people or ambiguity, not just technology: those carry senior signals.

## The matrix

| Story | Conflict | Failure | Influence | Mentoring | Ambiguity | Delivery | Tech decision | Incident |
|---|---|---|---|---|---|---|---|---|
| Module Federation migration | x | | x | | x | x | x | |
| Black Friday checkout outage | | x | | | | | | x |
| Junior to mid in 9 months | | | | x | | | | |
| Pushed back on "infinite scroll everywhere" | x | | x | | | | x | |

Rules of thumb:

- Every column needs **at least two** stories (the interviewer may ask for "another example").
- One story should not carry more than one question **in the same interview**. Across a loop you may reuse a story with a different angle, but if four interviewers hear the same story, the debrief notices thin experience.
- Have a **failure** story that is genuinely yours and had real consequences.

## Picking a story

The cell simulates story selection during a loop: for each question competency, pick the story that covers it with the highest strength, skipping stories already used in that round.

```js run
const bank = [
  { name: "mf-migration", tags: { influence: 3, ambiguity: 3, decision: 3, conflict: 2 } },
  { name: "bf-outage", tags: { incident: 3, failure: 3, ownership: 3 } },
  { name: "junior-growth", tags: { mentoring: 3 } },
  { name: "infinite-scroll", tags: { conflict: 3, influence: 2 } },
  { name: "flaky-ci", tags: { ownership: 2, influence: 2, decision: 1 } },
];
function pick(questions) {
  const used = new Set();
  return questions.map(q => {
    const best = bank.filter(s => s.tags[q] && !used.has(s.name))
      .sort((a, b) => b.tags[q] - a.tags[q])[0];
    if (best) used.add(best.name);
    return `${q} -> ${best ? best.name : "(no story!)"}`;
  });
}
console.log(pick(["conflict", "influence", "mentoring", "ownership", "failure"]).join("\n"));
```

Notice that `failure` got no story because `bf-outage` was spent on `ownership`. A smarter selection would save the rarest stories for the competencies that only they cover. That is the exercise.

## Exercise: rarest-first selection

Write `assign(bank, questions)` that answers the questions **in order of how few stories cover them** (fewest first; ties keep the original question order), picking the strongest unused story each time. Return the result in the **original question order** as `question -> story` lines, using `(no story!)` if none is left.

```js exercise id=story-assign
function assign(bank, questions) {
  // TODO
  return questions.map(q => `${q} -> (no story!)`);
}
const bank = [
  { name: "mf-migration", tags: { influence: 3, ambiguity: 3, decision: 3, conflict: 2 } },
  { name: "bf-outage", tags: { incident: 3, failure: 3, ownership: 3 } },
  { name: "junior-growth", tags: { mentoring: 3 } },
  { name: "infinite-scroll", tags: { conflict: 3, influence: 2 } },
  { name: "flaky-ci", tags: { ownership: 2, influence: 2, decision: 1 } },
];
console.log(assign(bank, ["conflict", "influence", "mentoring", "ownership", "failure"]).join("\n"));
```

```text expect id=story-assign
conflict -> infinite-scroll
influence -> mf-migration
mentoring -> junior-growth
ownership -> flaky-ci
failure -> bf-outage
```

```js solution id=story-assign
function assign(bank, questions) {
  const cover = q => bank.filter(s => s.tags[q]).length;
  const order = questions.map((q, i) => ({ q, i })).sort((a, b) => cover(a.q) - cover(b.q) || a.i - b.i);
  const used = new Set();
  const out = new Array(questions.length);
  for (const { q, i } of order) {
    const best = bank.filter(s => s.tags[q] && !used.has(s.name)).sort((a, b) => b.tags[q] - a.tags[q])[0];
    if (best) used.add(best.name);
    out[i] = `${q} -> ${best ? best.name : "(no story!)"}`;
  }
  return out;
}
const bank = [
  { name: "mf-migration", tags: { influence: 3, ambiguity: 3, decision: 3, conflict: 2 } },
  { name: "bf-outage", tags: { incident: 3, failure: 3, ownership: 3 } },
  { name: "junior-growth", tags: { mentoring: 3 } },
  { name: "infinite-scroll", tags: { conflict: 3, influence: 2 } },
  { name: "flaky-ci", tags: { ownership: 2, influence: 2, decision: 1 } },
];
console.log(assign(bank, ["conflict", "influence", "mentoring", "ownership", "failure"]).join("\n"));
```

## Interview check

**Q: How many stories should a senior candidate prepare?**
> Eight to twelve deep stories, each tagged with several competencies, with at least two stories per core competency so you can answer "give me another example".

**Q: Can you reuse a story across interviewers?**
> Occasionally, with a different angle, but not as your main answer in several rounds. Debriefs compare notes, and heavy reuse suggests a narrow range of experience.

**Q: How old can a story be?**
> Prefer the last five or so years. Older stories are fine if uniquely strong, but most of your examples should reflect the level you are interviewing for now.

**Q: Why prefer stories where the hard part was people or ambiguity?**
> Because senior and lead rubrics score influence, conflict and ambiguity. Purely technical difficulty shows depth but not leadership, and depth is already tested in design rounds.

**Q: What do you write down for each story?**
> A hook, the numbers, your specific actions with reasoning, the obstacle, the result, and what you learned or would change. That is enough to tell it naturally without a script.
