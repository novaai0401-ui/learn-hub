---
title: Leaders who serve
description: What the Scrum Master serves, servant leadership, and the stances you switch between.
minutes: 12
objectives:
  - List how the SM serves team, PO and organisation
  - Explain servant leadership without sounding soft
  - Choose a stance for a situation
---

## Explain it like I'm 10

A Scrum Master leads by helping others succeed, not by giving orders. This is called servant leadership. They serve three groups: the team, the Product Owner, and the wider organisation. Serving does not mean doing everyone's chores.

Think of a sports coach. The coach does not play the match or fetch everyone's water. The coach helps players get better, solves things blocking them, and teaches them to need the coach less over time.

Tiny example: a new team needs the Scrum Master to explain every rule (learning stage). Months later they run their own retrospectives well (mastery stage), and the coach steps back.

Words to know:
- **Servant leadership**: leading by serving and growing others.
- **Stance**: a way of helping, such as teacher, coach, mentor or facilitator.
- **Shu-ha-ri**: a martial-arts idea of three stages: follow the rules, adapt them, go beyond them.
- **Secretary trap**: a Scrum Master doing admin for the team instead of helping it grow.

## Three customers

The Guide says Scrum Masters are "true leaders who serve". Older Guides said "servant-leader", an idea from Greenleaf in 1970.

- **Team**: coach self-management and cross-functionality; focus on high-value Increments; cause removal of impediments; ensure events happen, are positive and timeboxed.
- **Product Owner**: techniques for the Product Goal and backlog; clear items; empirical planning; stakeholder collaboration.
- **Organisation**: lead, train and coach adoption; plan implementations; remove barriers between stakeholders and teams.

## Servant, not secretary

The goal is the team's growth, and authority comes from influence. It is not taking notes and booking rooms. A strong SM says no, challenges a VP, and becomes less needed.

| Stance | When |
|---|---|
| Teacher | They do not know it |
| Facilitator | They need a neutral process to reach their decision |
| Coach | The knowledge is inside; questions draw it out |
| Mentor | Sharing experience |
| Change agent | The system is the barrier |
| Impediment remover | The team cannot resolve it |

```js run
function stance(s) {
  if (!s.knowsConcept) return "teacher";
  if (s.needsDecision) return "facilitator";
  if (s.systemic) return "change agent";
  return "coach";
}
console.log(stance({ knowsConcept: false }));
console.log(stance({ knowsConcept: true, needsDecision: true }));
console.log(stance({ knowsConcept: true, systemic: true }));
```

## Exercise: shu-ha-ri

Teams mature through Shu (follow), Ha (adapt), Ri (transcend). Write `style(months)` returning "directive" below 6, "coaching" below 18, else "delegating". The thresholds are invented for practice.

```js exercise id=shu
function style(months) { return "?"; }
console.log([2, 6, 17, 18].map(style).join(" "));
```

```text expect id=shu
directive coaching coaching delegating
```

```js solution id=shu
function style(months) { return months < 6 ? "directive" : months < 18 ? "coaching" : "delegating"; }
console.log([2, 6, 17, 18].map(style).join(" "));
```

## Interview check

**Q: What does a Scrum Master do once the team is mature?**
> Shift outward: PO techniques, organisational impediments, cross-team flow, developing leaders.

**Q: Coaching versus mentoring?**
> Coaching asks so the person finds their answer. Mentoring shares your experience.

**Q: Is the Scrum Master a project manager?**
> No. Scope goes to the PO, the plan to the Developers. The SM owns effectiveness and has no task authority.

**Q: Should a Scrum Master be technical?**
> Not required, but it helps you spot quality problems and earn credibility. Without that background, I would rely on asking the Developers good questions, and learn enough to read the pipeline and the DoD.

**Q: How do you know you are doing well?**
> The team solves more without me, Sprint Goals are met, flow and defects improve, and people feel safe speaking.
