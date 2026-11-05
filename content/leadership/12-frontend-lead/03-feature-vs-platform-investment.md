---
title: Balancing feature work against platform investment
description: Capacity allocation, making the business case for platform work, and answering "how do you get time for tech investment?"
minutes: 12
objectives:
  - Explain standing capacity allocation and when to change it
  - Build a payback-based case for platform work
  - Handle platform work that has no time-saving case
---

## Explain it like I'm 10

A team can spend its time on new features users see, or on platform work that makes future work faster and safer. Leads must balance the two and explain why platform work is worth it.

**Picture it:** a farmer can plant more crops this year, or spend some days fixing the water pipes. Fixing pipes grows nothing today, but every later harvest is easier. The farmer who never fixes pipes eventually spends all day carrying buckets.

**Tiny example:** 70 percent roadmap features, 20 percent platform and debt, 10 percent exploration. A faster build saving 15 minutes per engineer a day for 10 engineers saves 150 minutes, two and a half hours, daily. If it takes one engineer-week (40 hours) of work, it pays back in about 16 working days, a little over three weeks.

Not every benefit is time saved: some platform work cuts risk, like fewer outages, or makes hiring easier.

**Words to know:**
- **Feature work**: changes users directly see.
- **Platform investment**: tooling, infrastructure and foundations.
- **Capacity allocation**: the share of team time given to each kind of work.
- **Business case**: the argument, often with numbers, for doing the work.
- **Payback**: how long until savings exceed the cost.

## The question behind the question

"How do you balance features and platform work?" is checking whether you see engineering investment as a **business decision you can argue for**, not a favour you ask for or a fight with product.

## Model answer structure

1. **Standing allocation.** Agree a default split with product, for example roughly 70% roadmap, 20% platform and debt, 10% exploration. The exact numbers matter less than having a standing budget, so investment is not negotiated item by item every sprint.
2. **Make the case in their currency.** Express each investment as lead time, incidents, conversion, or engineer-hours returned, with a payback period.
3. **Flex the split by evidence.** Spend more on platform when DORA or flow metrics degrade, or incidents cluster in one area. Spend less around a critical launch, with a written agreement on when it comes back.
4. **Ship platform work incrementally.** Deliver value every sprint (one route, one package), so it can be paused without being wasted.
5. **Report back.** Show what the 20% bought last quarter. That is how you keep the budget.

## Not everything is time saved

Some investments do not pay back in hours: accessibility compliance, security patching, a framework version reaching end of life, or design tokens for a coming rebrand. Argue them on **risk** (legal, security, support end date) or **option value** (what they make possible), not on fake hour estimates.

```js run
// capacity split for a 6-person team, 10-day sprint (person-days)
const capacity = 6 * 10;
const split = { roadmap: 0.7, platform: 0.2, explore: 0.1 };
for (const [k, v] of Object.entries(split)) console.log(`${k}: ${Math.round(capacity * v)} person-days`);
```

## Exercise: payback triage

Each investment has `costEngWeeks` (1 engineer-week = 40 h) and `hoursSavedPerWeek` across the org. Write `triage(i)` returning:

- `"n/a justify on other value"` if `hoursSavedPerWeek` is 0
- otherwise `"<payback>w fund"` if payback (weeks, `Math.ceil(costHours / hoursSavedPerWeek)`) is at most 26, else `"<payback>w defer"`

Print `name: result`.

```js exercise id=payback-triage
function triage(i) {
  // TODO
  return "";
}
const items = [
  { name: "build cache", costEngWeeks: 6, hoursSavedPerWeek: 40 },
  { name: "storybook migration", costEngWeeks: 10, hoursSavedPerWeek: 12 },
  { name: "lint autofix", costEngWeeks: 1, hoursSavedPerWeek: 3 },
  { name: "design tokens", costEngWeeks: 4, hoursSavedPerWeek: 0 },
];
for (const i of items) console.log(`${i.name}: ${triage(i)}`);
```

```text expect id=payback-triage
build cache: 6w fund
storybook migration: 34w defer
lint autofix: 14w fund
design tokens: n/a justify on other value
```

```js solution id=payback-triage
function triage(i) {
  if (i.hoursSavedPerWeek === 0) return "n/a justify on other value";
  const weeks = Math.ceil((i.costEngWeeks * 40) / i.hoursSavedPerWeek);
  return `${weeks}w ${weeks <= 26 ? "fund" : "defer"}`;
}
const items = [
  { name: "build cache", costEngWeeks: 6, hoursSavedPerWeek: 40 },
  { name: "storybook migration", costEngWeeks: 10, hoursSavedPerWeek: 12 },
  { name: "lint autofix", costEngWeeks: 1, hoursSavedPerWeek: 3 },
  { name: "design tokens", costEngWeeks: 4, hoursSavedPerWeek: 0 },
];
for (const i of items) console.log(`${i.name}: ${triage(i)}`);
```

## Interview check

**Q: Product says there is no time for platform work this quarter. What do you do?**
> Do not escalate first. Show the cost of not doing it in their terms (lead time trend, incidents, specific features slowed down), propose the smallest slice that keeps risk acceptable, and agree when the standing allocation resumes. If the risk is serious (security, end of life), escalate it as a risk decision with a named owner, not as a complaint.

**Q: How much capacity should go to platform and debt?**
> There is no universal number; 15 to 25% is a common default. The point is a standing budget agreed with product, adjusted by evidence such as falling DORA metrics, incident clusters or an upcoming launch.

**Q: How do you avoid platform work that nobody uses?**
> Start from a measured pain of real product teams, ship to one consuming team first, and measure adoption. A platform is a product, so internal users decide whether it succeeded.

**Q: Give an example of investment that does not pay back in time.**
> Upgrading off an end-of-life framework, accessibility remediation, or a CSP rollout. You justify these by risk and compliance, not hours saved.

**Q: What is the failure mode of "we'll do it after the launch"?**
> There is always another launch. Without a written commitment and a standing allocation, the investment never happens and the debt compounds. Agree the date and the size up front.
