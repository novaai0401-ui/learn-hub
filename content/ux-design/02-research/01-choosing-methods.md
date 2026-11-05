---
title: Choosing a research method
description: Attitudinal versus behavioural, qualitative versus quantitative, generative versus evaluative.
minutes: 12
objectives:
  - Place a method on the NN/g landscape axes
  - Pick a method for a given question
  - Explain sample size differences between qual and quant
---

## Explain it like I'm 10

UX research means learning about users so you design the right thing. Different methods answer different questions. Some study what people say, others what people do. Some give stories, others numbers. Some explore new ideas, others test an existing design.

It is like learning why pupils skip breakfast at school. You can ask them, which is what they say, or watch the canteen, which is what they do. You can chat with five pupils for deep reasons, or survey 500 for numbers.

Tiny example: to learn why carts are abandoned, you watch 6 shoppers try to check out, behavioural and qualitative. To learn how many abandon, you look at analytics for 10,000 visits, behavioural and quantitative.

Words to know:
- Attitudinal: about what people say and feel.
- Behavioural: about what people actually do.
- Qualitative: rich detail and reasons, often from few people.
- Quantitative: numbers from many people.
- Generative research: exploring to find new needs and ideas.
- Evaluative research: testing whether a design works.
- Analytics: data on how people use a product.

## The two axes

| | Qualitative (why, how) | Quantitative (how many) |
|---|---|---|
| **Behavioural** (what people do) | Usability tests, field studies | Analytics, A/B tests, tree tests |
| **Attitudinal** (what people say) | Interviews, focus groups | Surveys, SUS, card sort statistics |

The key rule: **what people say and what they do differ**. Ask about the future and you get fiction. Prefer
behaviour, and use attitude to explain it.

A second axis is timing. **Generative** research finds problems before you design (interviews, diary
studies, field studies). **Evaluative** research tests a solution (usability tests, A/B tests).
Evaluative work splits into **formative** (find problems, small n) and **summative** (measure, larger n).

Triangulate: analytics show *where* users drop, tests show *why*, and an A/B test proves the fix.

```js run
const methods = [
  { name: "Usability test", q: "why", b: true }, { name: "Interview", q: "why", b: false },
  { name: "A/B test", q: "how many", b: true }, { name: "Survey", q: "how many", b: false },
];
const pick = (asks, behaviour) => methods.find(m => m.q === asks && m.b === behaviour).name;
console.log(pick("why", true));
console.log(pick("how many", true));
```

## Exercise

```js exercise id=pick
// Return "generative" or "evaluative" for a stage: "before-design" or "have-solution".
function kind(stage) {
  return "";
}
console.log(kind("before-design"));
console.log(kind("have-solution"));
```

```text expect id=pick
generative
evaluative
```

```js solution id=pick
function kind(stage) {
  return stage === "before-design" ? "generative" : "evaluative";
}
console.log(kind("before-design"));
console.log(kind("have-solution"));
```

## Interview check

**Q: Analytics show a 40% drop at step 3. What next?**

> Analytics gave the where. Run a few usability tests or watch session replays for the why, form a hypothesis, then A/B test if traffic allows.

**Q: Why not simply ask users what they want?**

> Stated preference predicts behaviour poorly. Ask about past behaviour and observe.

**Q: Formative versus summative?**

> Formative finds problems during design with few people. Summative measures against a benchmark with enough people for confidence intervals.

**Q: You have no researcher and one week.**

> Five remote moderated tests on the riskiest flow, plus existing analytics and support tickets. Support tickets are free research.

**Q: Are focus groups good usability research?**

> No. Group dynamics distort opinion and nobody does a task. They suit exploring attitudes only.

