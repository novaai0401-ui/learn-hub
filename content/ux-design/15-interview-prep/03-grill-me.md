---
title: Grill me
description: A mock round with escalating follow-ups.
minutes: 20
objectives:
  - Defend each answer through three levels of follow-up
---

## Explain it like I'm 10

This lesson is a pretend interview with a strict interviewer who keeps asking harder follow-ups. You practise defending your choices with reasons and evidence, not just definitions.

It is like a spelling bee where each right answer earns a harder word. You learn to stay calm, back up your answer, and say how you would find out when you do not know.

Tiny example: "How would you improve sign-up?" "Find where people drop off." "How?" "Analytics on each step, then usability tests." "Only 5 users?" "Five is enough to find big problems, not to measure rates; I would confirm with an A/B test." "And if the test is underpowered?" "Run longer or test a bigger change."

Words to know:
- Mock round: a practice interview.
- Follow-up: a harder question building on your answer.
- Drop-off: where users stop part way through a flow.
- Analytics: data on how people use a product.
- Usability test: watching people try tasks.
- Underpowered: too few users to detect a real effect.

Cover the answers, speak aloud, then compare.

**Round 1: "Our checkout converts badly."**

- *Where do you start?* Funnel analytics by step, device, and segment, plus CWV by page.
- *Mobile step 2 drops.* Watch replays and test five users. Check keyboard type, autofill, errors, INP.
- *Replays show users stuck on address.* Autocomplete, single field, fewer required items.
- *How do you prove it?* A/B test with sample size, primary metric, and guardrails.
- *Only 3,000 visits a month.* A/B will not reach power on a small lift, so use before-and-after with caution, plus tests.

**Round 2: "Build our design system."**

- *First step?* Audit UI inventory.
- *Team refuses to adopt.* Find why; maybe it is slower. Fix that, offer codemods.
- *Brand wants custom date picker.* Style a tested primitive; building one is an accessibility cost.
- *Micro-frontends use different React versions.* Ship tokens as CSS and web-standard styles, and isolate components.

**Round 3: "Accessibility audit found 200 issues."**

- *Order?* Blockers on core tasks, then shared components, since one fix closes many.
- *Legal wants it by Friday.* Publish a roadmap and statement, and fix blockers.
- *How do you stop regressions?* CI axe, system components, review checklist, AT testing.

**Round 4: "PM wants a countdown timer."**

- *Real deadline?* Fine if true. If fake, it is a dark pattern, and may be illegal.
- *It lifted conversion 8%.* Check refunds, complaints and repeat purchases.

```js run
const rounds = ["checkout", "design system", "a11y audit", "dark pattern"];
rounds.forEach((r, i) => console.log(`Round ${i + 1}: ${r}, 5 min, 3 follow-ups`));
```

## Exercise

```js exercise id=power
// Weeks needed: perArm*2/weeklyVisitors, rounded up, minimum 2.
function weeks(perArm, weekly) {
  return 0;
}
console.log(weeks(3528, 10000), weeks(14112, 700));
```

```text expect id=power
2 41
```

```js solution id=power
function weeks(perArm, weekly) {
  return Math.max(2, Math.ceil((perArm * 2) / weekly));
}
console.log(weeks(3528, 10000), weeks(14112, 700));
```

## Interview check

**Q: Interviewer disagrees with you. What now?**

> Ask what they have seen, restate the trade-off, and update if warranted.

**Q: How deep should follow-ups go?**

> Until you reach numbers or an honest "I'd verify".

**Q: Should you fill silence?**

> No. Pause to structure.

**Q: How do you show leadership in answers?**

> Say how you changed the team's process and not just one screen.

**Q: How do you end an answer?**

> With measured outcome.

