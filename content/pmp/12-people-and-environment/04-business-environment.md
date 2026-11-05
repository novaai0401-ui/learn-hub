---
title: Governance, compliance and organizational change
description: The new heavyweight domain, including compliance, external change, sustainability, and AI.
minutes: 12
objectives:
  - Set escalation thresholds
  - Plan compliance
  - Handle external change and AI use
---

## Explain it like I'm 10

Projects sit inside a business world of rules, laws and change. Governance sets who decides what. Compliance means following laws and standards. The external environment includes markets and regulations, and organisational change helps people adopt what projects create. Sustainability and AI are newer concerns.

Think of a school club. The head teacher sets the rules (governance), the club must follow safety laws (compliance), and new government rules might change what clubs can do (external environment).

Tiny example: a new privacy law appears mid-project. You check the impact, escalate through governance, update the plan, and make sure the team complies.

Words to know:
- **Governance**: the structure and rules for decisions and oversight.
- **Compliance**: meeting legal and regulatory requirements.
- **Escalation**: raising issues to the right authority level.
- **External environment**: markets, laws and forces outside the project.
- **Organizational change management**: helping people adopt new ways.
- **Sustainability**: considering environmental and social effects.

## Governance

Roles, decision rights, gates, escalation thresholds, success metrics, using **organizational process assets**. **Enterprise environmental factors** are external or internal conditions you do not directly control, such as law or culture.

## Compliance

Find requirements early, classify, assess threats and consequences, build into the plan, measure. Compliance is not a tradeoff with schedule. Noncompliance can mean fines and shutdown.

## External environment

Survey regulation, technology, geopolitics and markets; reassess scope or backlog when they move.

## Organizational change

Assess culture and readiness. **ADKAR:** awareness, desire, knowledge, ability, reinforcement. **Kotter:** eight steps, from urgency to anchoring. Benefits fail if people do not adopt.

## Sustainability and AI

PMI's outline names both as drivers. Treat sustainability as a requirement and risk category. For AI tools: assist, do not abdicate. Check accuracy, keep data confidential, respect policy, disclose use, and keep a human accountable.

```js run
const esc = v => Math.abs(v) >= .1 ? "sponsor" : Math.abs(v) >= .05 ? "PMO" : "PM";
console.log(esc(.07));
```

## Exercise: escalation

Cost variance under 5% stays with PM, 5% to below 10% goes to the PMO, 10% or more to steering. A compliance breach always goes to steering.

```js exercise id=esc
function esc(variance, breach) {
  // TODO
  return "";
}
console.log(esc(.03, false)); console.log(esc(-.07, false)); console.log(esc(.12, false)); console.log(esc(.01, true));
```
```text expect id=esc
PM
PMO
steering
steering
```
```js solution id=esc
function esc(v, b) {
  const a = Math.abs(v);
  return b || a >= .1 ? "steering" : a >= .05 ? "PMO" : "PM";
}
console.log(esc(.03, false)); console.log(esc(-.07, false)); console.log(esc(.12, false)); console.log(esc(.01, true));
```

## Going deeper: compliance and governance worked through

Example: a health app. List requirements (privacy law, accessibility, security standard). Classify as legal, safety, security or sustainability. Name threats (third-party analytics SDK). Choose methods (data protection assessment, automated checks, audit trail). Weigh consequences (fines, licence loss, reputational harm). Measure (controls passed, findings closed). Keep compliance items in the plan or backlog with owners.

**Success metrics** belong in governance: define outcome, measure, baseline, target and owner. Governance **escalation paths** should say who decides at each threshold, so decisions do not stall.

**External scanning:** PESTLE (political, economic, social, technological, legal, environmental) is a handy checklist. Agree a regular review, assess scope or backlog effect, then rank. **Sustainability in practice:** low-carbon supplier criteria, life-cycle cost, reuse, and reporting. **AI in practice:** forecasts and risk drafts need checks for bias and error; do not put restricted data into unapproved tools; the PM stays accountable. **Impediments:** rank by impact, choose an intervention, and keep reassessing.

## Interview check

**Q: OPA versus EEF?**
> OPAs are your organization's assets you can use; EEFs are conditions you must work within.

**Q: New regulation arrives mid-project?**
> Assess impact, raise changes, and update the plan. Compliance is not optional.

**Q: Team uses a public AI tool with client data?**
> Stop it, check policy and any breach duty, then define an approved way.

**Q: Why is adoption the PM's concern?**
> Value comes from use. Plan change management.

**Q: How does sustainability enter the plan?**
> As requirements, procurement criteria, metrics, and risks.
