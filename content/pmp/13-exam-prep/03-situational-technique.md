---
title: Answering situational questions
description: A repeatable method for scenario items, elimination rules, and multi-response and case tactics.
minutes: 10
objectives:
  - Find what the stem asks
  - Apply answer priorities
  - Work a case set
---

## Explain it like I'm 10

Most PMP questions describe a situation and ask what to do. A good technique is to read the last line first, find the key issue, cross out wrong answers, and pick the most proactive, collaborative and ethical choice.

Think of a teacher asking, "Your friend is upset. What do you do first?" Rushing to tell the principal is too much. Talking to your friend to understand comes first.

Tiny example: "A team member misses deadlines. What first?" Talk privately to understand the cause, rather than escalating to their manager or replacing them.

Words to know:
- **Situational question**: a scenario asking for the best action.
- **First step**: the earliest correct action, often to analyse or talk.
- **Proactive**: acting early to prevent problems.
- **Distractor**: a wrong answer that seems right.
- **Case question**: a longer scenario with several questions.
- **Graphic question**: a question built around a chart or picture.

## Method

1. Read the last sentence: *first*, *next*, *best*, *most likely*?
2. Find the approach: predictive, agile or hybrid.
3. Note where you are in the process, and has the event already occurred?
4. Eliminate rule-breakers (escalate first, ignore, fire, skip process).
5. Choose the proactive, collaborative, process-respecting option, in the PM's authority.

## Priorities

- **Assess before acting**, but act if a plan exists.
- **Talk directly** before escalating.
- **Use the team**: coach rather than decide for them.
- **Never** change a baseline without control.
- **Value and safety** win over preference.

## Cases and graphics

Case sets come first, and you cannot return after the break, so finish them. Read questions before re-reading the scenario. For graphics, read axes and legends first. On multiple response, the count needed is normally stated.

```js run
const rule = o => /escalate|ignore|fire/.test(o);
console.log(["Meet the team", "Escalate to sponsor"].filter(o => !rule(o.toLowerCase())));
```

## Exercise: first-step classifier

```js exercise id=sit2
function first(s) {
  // plan exists -> "execute plan"; issue not analyzed -> "analyze"; conflict -> "talk directly"; else "review plan"
  return "";
}
console.log(first({ risk: "occurred", plan: true })); console.log(first({ change: true })); console.log(first({ conflict: true })); console.log(first({ quiet: true }));
```
```text expect id=sit2
execute plan
analyze
talk directly
review plan
```
```js solution id=sit2
function first(s) {
  if (s.plan) return "execute plan";
  if (s.change) return "analyze";
  if (s.conflict) return "talk directly";
  return "review plan";
}
console.log(first({ risk: "occurred", plan: true })); console.log(first({ change: true })); console.log(first({ conflict: true })); console.log(first({ quiet: true }));
```

## Worked item

"A sprint team says a compliance item cannot fit this sprint, and the release is in three weeks. What should the project manager do next?" Cues: agile, and *next*. Rule out "add it anyway" (ignores the team) and "drop it" (compliance). Between "escalate to the sponsor" and "work with the product owner to reprioritize", the second is within the role and keeps a single backlog. It wins.

For multiple response, judge each option on its own instead of comparing pairs. For enhanced matching or drag-and-drop, place the certain items first. PMI lists these formats in the outline; the mock here is single answer only, so practise them elsewhere too.

## Interview check

**Q: Why is escalate usually wrong?**
> It skips the PM's own authority, though it fits when authority is exceeded.

**Q: "First" versus "best"?**
> First is sequence; best is overall.

**Q: When two answers seem right?**
> Choose the one closer in process, or more proactive.

**Q: Agile cue words?**
> Sprint, backlog, PO, or team self-managing.

**Q: Why finish case sets carefully?**
> You cannot go back after the break.
