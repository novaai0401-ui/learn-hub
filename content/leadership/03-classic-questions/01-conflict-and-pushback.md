---
title: Conflict with peers and managers, and pushing back on product
description: Model-answer outlines for disagreement questions, the beats every good conflict answer hits, and how to say no to product without losing trust.
minutes: 15
objectives:
  - Structure a conflict answer around understanding, data, options and relationship
  - Push back on a product requirement with trade-offs instead of a flat no
  - Recognise the red flags interviewers listen for in conflict stories
---

## Explain it like I'm 10

"Tell me about a disagreement" checks whether you can disagree well: stay respectful, focus on facts, and reach a decision. "Pushing back on product" checks whether you can say no or "not yet" while keeping trust.

**Picture it:** two friends building a sandcastle disagree about where the moat goes. A good ending is not "I won". It is: they listened, tested the water flow, agreed, and the castle stood. If they could not agree, they asked an adult, then both helped with the chosen plan.

**Tiny example:** product wants infinite scroll on every listing page, about six weeks of work with SEO and accessibility risks. Instead of "no", you offer options with costs: all of it in six weeks, a hybrid in three, or a one-week experiment behind a flag. You recommend one, and product makes the call.

Good answers hit six beats, in order: the stakes, understanding their reasons, the common goal you share, the data, how it was decided, and the relationship afterwards.

**Words to know:**
- **Conflict**: a real disagreement about what to do.
- **Pushback**: respectfully challenging a request.
- **Trade-off**: giving up one thing to get another.
- **Escalation**: asking someone with authority to decide.
- **Beat**: one required step in a good answer.

## What the question is really asking

"Tell me about a conflict with a peer" scores whether you can **disagree on substance while keeping the relationship**, and whether you **resolve** conflict rather than avoid or escalate it immediately. Amazon maps it to *Have Backbone; Disagree and Commit* and *Earn Trust*.

## The six beats

A strong conflict answer, in order:

1. **Stakes:** what was being decided and why it mattered.
2. **Understand:** you sought their reasoning first ("I asked her to walk me through why she wanted a shared Redux store across micro-frontends").
3. **Common goal:** you found what you both wanted (fast checkout, fewer incidents).
4. **Data / experiment:** you replaced opinion with evidence (spike, benchmark, prototype, user data).
5. **Decision:** how it was decided (agreement, a decider, a time-boxed trial) and that you committed, even if it went against you.
6. **Relationship:** how you worked together afterwards.

### Outline: conflict with a peer

> Peer wanted a single global Redux store shared across micro-frontends; I believed it would couple release cycles. I asked for a 30-minute session to list each of our concerns. We agreed the goal was consistent cart state without coordinated deploys. I built a two-day spike with a small event-bus contract plus per-app stores, and we measured: no shared deploys needed, 4 KB extra. She raised that the event contract needed versioning, which I had missed, and we added it. We co-authored the ADR. Six months later two new teams onboarded without touching each other's code.

### Outline: conflict with your manager

Same beats, plus **respect for decision rights**: you disagree in private, with data, propose options, and if the manager still decides against you, you commit and help it succeed. Best stories include one where the manager was right and you learned something.

## Pushing back on product

Never "no". Offer **options with costs**:

| Option | Scope | Cost | Risk |
|---|---|---|---|
| A. Full request | infinite scroll on all listing pages | 6 weeks | SEO and accessibility regressions, memory on low-end phones |
| B. Hybrid | infinite scroll on search, paginated category pages with "load more" | 3 weeks | low |
| C. Experiment first | infinite scroll on one page behind a flag, A/B for 2 weeks | 1 week | low, gives data |

Then recommend one, with the reason, and let product own the product decision. You own the engineering risk statement. Pushback stories that end with "and product agreed with my option B" are fine; stories where the experiment proved *you* wrong are often even better.

## Beat checker

The cell checks an answer outline against the six beats and reports which ones are missing.

```js run
const BEATS = ["stakes", "understand", "common-goal", "data", "decision", "relationship"];
function checkBeats(outline) {
  const present = new Set(outline.map(s => s.beat));
  const missing = BEATS.filter(b => !present.has(b));
  const flags = outline.filter(s => /\b(stupid|incompetent|wrong again|went over (his|her|their) head)\b/i.test(s.text));
  return { missing, redFlags: flags.map(f => f.text) };
}
console.log(checkBeats([
  { beat: "stakes", text: "We disagreed on a shared store." },
  { beat: "data", text: "I built a spike and measured." },
  { beat: "decision", text: "I went over his head to the director." },
]));
```

## Exercise: beats in order

Order matters: data before understanding reads as "I proved them wrong". Write `inOrder(outline)` that returns `true` only if the beats that are present appear in the same relative order as `BEATS` (missing beats are allowed; no beat may appear after a later one). Print the result for each outline.

```js exercise id=beats-order
const BEATS = ["stakes", "understand", "common-goal", "data", "decision", "relationship"];
function inOrder(outline) {
  // TODO
  return true;
}
console.log(inOrder(["stakes", "understand", "data", "decision"]));
console.log(inOrder(["stakes", "data", "understand", "decision"]));
console.log(inOrder(["understand", "common-goal", "relationship"]));
console.log(inOrder(["decision", "stakes"]));
```

```text expect id=beats-order
true
false
true
false
```

```js solution id=beats-order
const BEATS = ["stakes", "understand", "common-goal", "data", "decision", "relationship"];
function inOrder(outline) {
  let last = -1;
  for (const b of outline) {
    const i = BEATS.indexOf(b);
    if (i < last) return false;
    last = i;
  }
  return true;
}
console.log(inOrder(["stakes", "understand", "data", "decision"]));
console.log(inOrder(["stakes", "data", "understand", "decision"]));
console.log(inOrder(["understand", "common-goal", "relationship"]));
console.log(inOrder(["decision", "stakes"]));
```

## Interview check

**Q: Tell me about a time you disagreed with your manager. What must the answer show?**
> That you disagreed directly and privately, with data and options; respected their decision rights; committed fully once decided; and kept or improved the relationship. Bonus if you learned they were right.

**Q: When is escalation appropriate in a peer conflict?**
> After you have tried to understand and resolve it directly, when the decision is genuinely blocked or outside both your authority, and ideally jointly ("let's take both options to the architect together"). Escalating first is a red flag.

**Q: How do you push back on a product requirement?**
> Present options with costs, risks and a recommendation, propose an experiment if the disagreement is about user value, and leave the product call to product while owning the engineering risk.

**Q: What are red flags in conflict answers?**
> Contempt for the other person, "I was right and they eventually saw it", avoiding the conflict entirely, escalating immediately, or a story with no real disagreement.

**Q: What if you lost the argument?**
> Say so and show you committed and helped it succeed. Explain what you learned or what data later showed. Interviewers trust candidates who can lose gracefully.
