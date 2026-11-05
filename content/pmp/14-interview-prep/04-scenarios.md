---
title: Design scenarios
description: Two end-to-end planning scenarios.
minutes: 15
objectives:
  - Structure an unknown programme
  - Present a recovery
---

## Explain it like I'm 10

Design scenarios are big interview questions about running a complex project: an ERP rollout across 5 countries, rescuing a slipping bank migration, or launching an AI feature in a regulated insurer. You talk through how you would plan, govern and deliver.

Think of being asked how you would organise a school sports day for 5 schools. You would cover who decides, the schedule, safety rules, and what to do if it rains.

Tiny example: a bank migration has a budget of 5M, has earned 2M of work and spent 3M, so CPI is about 0.67 and the forecast is 7.5M, with a regulator date that cannot move. A good answer narrows scope to the regulated minimum, adds capacity on the critical path, phases the rest, and re-baselines through change control.

Words to know:
- **ERP**: enterprise resource planning, big business software for finance, HR and more.
- **Recovery**: getting a failing project back on track.
- **Regulated industry**: one with strict legal rules, like banking or insurance.
- **Governance**: how decisions and oversight are organised.
- **Phased rollout**: delivering in stages, such as one country at a time.

## Scenario 1: ERP rollout, 18 months, five countries

Hybrid. Predictive for data migration, cutover and compliance; agile for configuration and reports. Governance: steering monthly, thresholds at ±5% and ±10%. Stakeholders: country leads, finance, works council. Risks: data quality, adoption, vendor dependency. Contract: phased, with milestone payments and a capped T&M for change. Value: benefits owner, baselines captured before go-live, and hypercare.

## Scenario 2: Recovery of a slipping bank migration

State: BAC 5M, EV 2M, AC 3M, regulator date fixed. CPI 0.67, EAC 7.5M. Options: narrow scope to regulated minimum, add crash capacity on critical path, phase the rest. Recommend, present to sponsor, re-baseline through change control, and weekly risk-burn review.

## Scenario 3: A new AI feature in a regulated insurer

Value is uncertain and compliance is strict. Discovery runs as timeboxed experiments with stop rules; production release passes model-risk and privacy gates. Stakeholders: legal, actuaries, customers, unions. Metrics: decision accuracy, complaints, time saved. Risks: bias, data leakage, supplier lock-in. Fund in tranches, and let each release a further stage. Keep a human in the decision until evidence supports otherwise.

```js run
const b = 5e6, e = 2e6, a = 3e6;
console.log((e / a).toFixed(2), b / (e / a));
```

## Exercise: recovery

```js exercise id=rec
const b = 5e6, e = 2e6, a = 3e6;
// TODO TCPI to BAC to 2 decimals
```
```text expect id=rec
1.50
```
```js solution id=rec
const b = 5e6, e = 2e6, a = 3e6;
console.log(((b - e) / (b - a)).toFixed(2));
```

## Interview check

**Q: What does TCPI 1.5 say?**
> We need 1.50 per dollar against 0.67 so far, so the original budget is out of reach without changing scope or money.

**Q: First deliverable in a rescue?**
> An honest forecast with options, since every later decision depends on it.

**Q: How do you phase hybrid?**
> Align gates to releases, define integration milestones, and keep one risk register.

**Q: Who owns benefits?**
> A named business owner who measures them after closure, against a baseline taken before go-live.

**Q: What makes a design answer senior?**
> Explicit trade-offs, governance, numbers, and what you would do if the assumptions fail.
