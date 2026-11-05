---
title: HEART and goals-signals-metrics
description: Google's framework for choosing UX metrics at product scale.
minutes: 11
objectives:
  - Explain HEART categories
  - Apply Goals, Signals, Metrics
  - Distinguish vanity and guardrail metrics
---

## Explain it like I'm 10

HEART is Google's framework for choosing UX measurements. It covers Happiness, Engagement, Adoption, Retention and Task success. For each, you set a goal, choose a signal that shows progress, and turn it into a metric.

It is like checking whether a new school library works. Are pupils happy with it? Do they visit often? Are new pupils starting to use it? Do they keep coming back? Can they find books?

Tiny example: goal, "people find recipes easily". Signal, "they search and open a recipe". Metric, "share of searches followed by opening a recipe within 30 seconds", currently 62 percent. That is task success. Retention could be "share of users returning next week".

Words to know:
- HEART: happiness, engagement, adoption, retention, task success.
- Goal: what you want to achieve.
- Signal: a user action that shows progress toward the goal.
- Metric: a number you track over time.
- Adoption: new users starting to use something.
- Retention: users who keep coming back.

## HEART

Rodden, Hutchinson and Fu (Google, CHI 2010):

| Category | Example metric |
|---|---|
| Happiness | SUS, CSAT, satisfaction |
| Engagement | Sessions per user, depth |
| Adoption | New users of a feature |
| Retention | Users returning after 30 days |
| Task success | Completion, time, error rate |

Pick the categories that matter for this feature. Happiness and task success suit a tool; retention suits a subscription.

**GSM**: Goal (what success is), Signal (behaviour that shows it), Metric (a number). Starting from metrics leads to vanity numbers like page views. Set **guardrails**: things that must not worsen, such as latency and support contacts. Note Goodhart's law: a measure that becomes a target stops being a good measure.

```js run
const gsm = { category: "Task success", goal: "Users can invite a teammate quickly", signal: "Invite sent within first session", metric: "% new admins sending invite on day 1" };
for (const [k, v] of Object.entries(gsm)) console.log(k.padEnd(9), v);
```

## Exercise

```js exercise id=retain
// Day-N retention: share of cohort active on day N, as whole percent.
const users = [{ days: [0, 1, 7] }, { days: [0] }, { days: [0, 7] }, { days: [0, 1] }];
function retention(us, n) {
  return 0;
}
console.log(retention(users, 1), retention(users, 7));
```

```text expect id=retain
50 50
```

```js solution id=retain
const users = [{ days: [0, 1, 7] }, { days: [0] }, { days: [0, 7] }, { days: [0, 1] }];
function retention(us, n) {
  return Math.round((us.filter(u => u.days.includes(n)).length / us.length) * 100);
}
console.log(retention(users, 1), retention(users, 7));
```

## Interview check

**Q: What does HEART stand for?**

> Happiness, Engagement, Adoption, Retention, Task success.

**Q: Must you use all five?**

> No, pick those relevant.

**Q: How would you measure a new search?**

> Goal: find things fast. Signals: refinements, clicks. Metrics: success rate, time to first click, zero-result rate. Guardrail: latency.

**Q: Vanity metric?**

> Numbers that rise without value, such as page views.

**Q: Is engagement always good?**

> No. In a support tool, more time can mean failure.

