---
title: Toil and on-call health
description: Defining toil, the 50 percent cap, and sustainable on-call.
minutes: 9
objectives:
  - Identify toil
  - Calculate the toil share
  - Describe on-call load limits
---

The SRE book defines **toil** as work that is manual, repetitive, automatable, tactical, without enduring value, and which grows with the service. Not all boring work is toil, and meetings are overhead instead. Google aims to keep toil below 50% of an SRE's time so engineering work can reduce future load.

On-call guidance: the book suggests a maximum of about two incidents per 12-hour shift so each can be handled properly; follow the sun where possible; compensate people; every page should be actionable. Prioritise reducing noise: alert on symptoms, not causes. The book also caps on-call at 25% of an SRE's time, which sets the rota size: at least eight engineers at one site, or six per site for two sites. Toil grows with the service, so if the team size must grow with traffic, the design has a scaling bug.

```js run
const week = { deployTicket: 6, certRenewal: 4, projects: 25, meetings: 5 };
const toil = week.deployTicket + week.certRenewal;
console.log(toil / 40);
```

## Exercise: toil report

```js exercise id=toil
// Return "NN% ok" or "NN% over" (over if strictly above 50%), rounded percent of total hours.
function report(items) {
  return ""; // TODO
}
console.log(report([{ h: 10, toil: true }, { h: 30, toil: false }]));
console.log(report([{ h: 24, toil: true }, { h: 16, toil: false }]));
```

```text expect id=toil
25% ok
60% over
```

```js solution id=toil
function report(items) {
  const total = items.reduce((s, i) => s + i.h, 0);
  const t = items.filter(i => i.toil).reduce((s, i) => s + i.h, 0);
  const pct = Math.round(t / total * 100);
  return `${pct}% ${pct > 50 ? "over" : "ok"}`;
}
console.log(report([{ h: 10, toil: true }, { h: 30, toil: false }]));
console.log(report([{ h: 24, toil: true }, { h: 16, toil: false }]));
```

## Exercise: pager load

```js exercise id=oncall
// Average incidents per shift, 1 dp, then "ok" or "over" (above 2).
function load(incidents, shifts) {
  return ""; // TODO
}
console.log(load(14, 7));
console.log(load(18, 7));
```

```text expect id=oncall
2.0 ok
2.6 over
```

```js solution id=oncall
function load(incidents, shifts) {
  const a = incidents / shifts;
  return `${a.toFixed(1)} ${a > 2 ? "over" : "ok"}`;
}
console.log(load(14, 7));
console.log(load(18, 7));
```

## Interview check

**Q: What is toil?**
> Manual, repetitive, automatable work with no lasting value, scaling with service size.

**Q: How do you reduce on-call pages?**
> Delete non-actionable alerts, alert on SLO burn, fix top noise sources, and auto-remediate.

**Q: Is writing a deployment script toil?**
> No, that is engineering. Running it by hand each week is.

**Q: How do you get time for toil reduction?**
> Show hours spent, cost them, and cap toil; error budget policies can reclaim time.

**Q: Who should be on call?**
> The people who build the service, with training and shadowing, so the feedback reaches design.
