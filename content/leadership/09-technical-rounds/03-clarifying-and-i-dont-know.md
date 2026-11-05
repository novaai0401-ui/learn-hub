---
title: Clarifying questions and handling "I don't know"
description: Asking the questions that change the design, and turning gaps in knowledge into a demonstration of reasoning instead of a dead end.
minutes: 12
objectives:
  - Ask clarifying questions grouped by users, scale, constraints and scope
  - Respond to an unknown with honesty plus reasoning from first principles
  - Avoid bluffing, which costs more than not knowing
---

## Explain it like I'm 10

Good questions early can completely change the right design. And when you do not know something, how you handle it can still show strong thinking.

**Picture it:** building a dog house. "How big is the dog?" changes everything; "what colour?" changes little. Ask the first kind. If someone asks you how a particular glue works and you do not know, saying "I am not sure, but I would guess it works like this, and I would check by testing it on scrap wood" is far better than bluffing or freezing.

**Tiny example:** "Design an autocomplete." Strong clarifying questions: how many users, how fast must results show, does it need typo tolerance, is it on mobile? A good "I don't know": "I have not used that API, but here is how I would reason about it, and here is how I would confirm."

**Words to know:**
- **Clarifying question**: a question that pins down requirements.
- **Assumption**: something you decide to treat as true and say aloud.
- **Constraint**: a limit, like time, memory or traffic.
- **Bluffing**: pretending to know; usually spotted.
- **Reasoning aloud**: showing how you would work out an unknown answer.

## Clarifying questions that matter

A clarifying question is good if **its answer would change what you build**. Group them so you do not miss a category:

| Category | Examples |
|---|---|
| Users and use cases | Who uses it? Most important journey? Mobile or desktop share? |
| Scale | How many users, items, requests? Growth? |
| Constraints | Latency target? Offline? Browsers to support? Accessibility level (WCAG 2.2 AA)? |
| Data | Where does it come from? Freshness needed? Consistency? |
| Scope | What is explicitly out of scope? Is auth already solved? |
| Success | How will we know it works? Which metric? |

In coding rounds the equivalent is: input size, value ranges, duplicates, sortedness, empty input, expected behavior on invalid input, and whether to optimise for time or memory.

Do not ask 20 questions in a row. Ask the 4–6 that matter most, **state assumptions for the rest**, and move on: "I'll assume we support the last two versions of evergreen browsers; tell me if that's wrong."

```js run
const bank = {
  users: ["Who is the primary user?", "Mobile vs desktop split?"],
  scale: ["How many concurrent users?", "How many items per list?"],
  constraints: ["Latency or Core Web Vitals targets?", "Offline support needed?", "Accessibility level?"],
  data: ["How fresh must data be?"],
  scope: ["What is out of scope?"],
};
function pickQuestions(prompt) {
  const picks = [bank.users[0], bank.scale[0], bank.scope[0]];
  if (/real-?time|live|chat|collab/i.test(prompt)) picks.push(bank.data[0]);
  if (/mobile|field|travel/i.test(prompt)) picks.push(bank.constraints[1]);
  if (/dashboard|list|feed|table/i.test(prompt)) picks.push(bank.scale[1]);
  return picks;
}
console.log(pickQuestions("Design a live collaborative dashboard"));
```

## "I don't know"

Every senior candidate hits a question at the edge of their knowledge. What scores well:

1. **Say it plainly.** "I haven't used CRDTs in production."
2. **Share what you do know** and reason from first principles. "I know the problem they solve is merging concurrent edits without a central lock; my understanding is that operations are designed to commute, so replicas converge regardless of order..."
3. **Say how you would find out.** "I'd prototype with Yjs and read the paper on its algorithm before committing."
4. **Offer a related strength.** "Where I have depth is optimistic UI with server reconciliation; I can walk through that."

What scores badly: **bluffing**. Interviewers often probe precisely because they know the topic well, and a confident wrong answer damages trust in everything else you said. Amazon's *Earn Trust* and *Learn and Be Curious* both reward the honest version.

## Exercise: grade the response

Write `grade(answer)` that awards one point for each of:

- `honest`: contains `don't know`, `haven't used`, `not sure` or `not familiar` (case-insensitive)
- `reasoning`: contains `because`, `I think`, `my understanding` or `I'd expect` (case-insensitive)
- `next-step`: contains `I'd prototype`, `I would check`, `I'd read`, `look it up` or `find out` (case-insensitive)

Return `"<score>/3 <present tags joined by +>"`, or `"0/3 bluff?"` if none are present.

```js exercise id=idk-grade
function grade(answer) {
  // TODO
  return "0/3 bluff?";
}
console.log(grade("I haven't used CRDTs, but my understanding is operations commute. I'd prototype with Yjs."));
console.log(grade("CRDTs are just a kind of database."));
console.log(grade("I'm not sure, I would check the docs."));
```

```text expect id=idk-grade
3/3 honest+reasoning+next-step
0/3 bluff?
2/3 honest+next-step
```

```js solution id=idk-grade
const TAGS = [
  ["honest", /don't know|haven't used|not sure|not familiar/i],
  ["reasoning", /because|I think|my understanding|I'd expect/i],
  ["next-step", /I'd prototype|I would check|I'd read|look it up|find out/i],
];
function grade(answer) {
  const hit = TAGS.filter(([, re]) => re.test(answer)).map(([t]) => t);
  return hit.length ? `${hit.length}/3 ${hit.join("+")}` : "0/3 bluff?";
}
console.log(grade("I haven't used CRDTs, but my understanding is operations commute. I'd prototype with Yjs."));
console.log(grade("CRDTs are just a kind of database."));
console.log(grade("I'm not sure, I would check the docs."));
```

## Interview check

**Q: What makes a clarifying question good?**
> Its answer changes the design or solution. Prioritise users, scale, constraints, data freshness and scope; state assumptions for the rest instead of asking everything.

**Q: The interviewer says "you decide" when you ask a question. What now?**
> State a sensible assumption, briefly justify it, and note how the design would change if it were different. They are testing whether you can make reasonable calls under ambiguity.

**Q: How do you handle a question you cannot answer?**
> Say you don't know, reason from what you do know, describe how you would find out, and if useful bridge to a related area where you have depth. Never bluff.

**Q: Why is bluffing so costly?**
> Interviewers often probe areas they know well; a confident wrong answer makes them doubt your other answers and scores against trust and self-awareness.

**Q: How many clarifying questions before you start?**
> Usually four to six in a design round, fewer in coding: enough to remove the ambiguity that would change the approach, within the first five minutes or so, then state remaining assumptions and proceed.
