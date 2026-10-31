---
title: Usability testing
description: Moderated and unmoderated tests, the think-aloud protocol, and what five users really means.
minutes: 14
objectives:
  - Plan and moderate a test without biasing it
  - Derive the five-user claim and state its limits
  - Report findings with severity
---

## Running a test

1. Write realistic **tasks** as scenarios with goals, without using UI labels. "You need to send last month's
   invoice to your accountant", not "Click Export".
2. Recruit representative users, including assistive technology users.
3. Use **think-aloud**: ask them to narrate. Do not help. Answer questions with "What would you do if I weren't here?"
4. Record success, time, errors, and a post-task rating such as the Single Ease Question (SEQ, 1 to 7).
5. Debrief, then rank findings by severity.

| Variant | Good for | Weakness |
|---|---|---|
| Moderated | Probing why, early prototypes | Slow, facilitator effects |
| Unmoderated | Scale, speed, metrics | Cannot probe |
| Guerrilla | Cheap early checks | Unrepresentative users |

The **Hawthorne effect** (people act differently when watched) cannot be removed, so test tasks and not people. Say so to participants.

## Five users

Nielsen and Landauer modelled the share of problems found as `1 - (1 - L)^n`, with L about 0.31 per user.

```js run
const found = (n, L = 0.31) => 1 - (1 - L) ** n;
for (const n of [1, 3, 5, 10, 15]) console.log(n, (found(n) * 100).toFixed(1) + "%");
```

Five users find roughly 84% **if** L is 0.31. The claim assumes one user group, one set of tasks, and fairly
common problems. A rare problem with L = 0.05 is found only about 23% of the time. So the honest advice is
several rounds of five, per segment, with fixes in between. It is not a rule for quantitative
benchmarks, where 20 or more participants are typical for useful confidence intervals.

## Exercise

```js exercise id=five
// Smallest n so that 1-(1-L)^n >= target.
function usersNeeded(L, target) {
  return 0;
}
console.log(usersNeeded(0.31, 0.85));
console.log(usersNeeded(0.1, 0.85));
```

```text expect id=five
6
19
```

```js solution id=five
function usersNeeded(L, target) {
  let n = 1;
  while (1 - (1 - L) ** n < target) n++;
  return n;
}
console.log(usersNeeded(0.31, 0.85));
console.log(usersNeeded(0.1, 0.85));
```

## Interview check

**Q: Why five users?**

> Each finds about 31% of problems, so five find about 84% of common ones, and the curve then flattens. Spend the budget on repeated rounds.

**Q: When is five wrong?**

> Multiple distinct user groups, rare problems, or quantitative benchmarks.

**Q: A participant asks "should I click this?"**

> Reflect it back: "What would you do if I weren't here?" Answering destroys the observation.

**Q: How do you test without a designer's prototype?**

> Test a live page, a competitor, or a coded flag build.

**Q: How do you prioritise findings?**

> Severity from frequency, impact and persistence. Fix blockers on the core tasks first.

