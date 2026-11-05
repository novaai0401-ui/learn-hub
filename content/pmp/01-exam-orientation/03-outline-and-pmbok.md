---
title: The 26 tasks and the PMBOK Guide editions
description: A map of the outline's domains and tasks, and how the Sixth, Seventh and Eighth PMBOK editions differ.
minutes: 12
objectives:
  - Name every task group in each domain
  - Explain why the track still teaches ten knowledge areas
  - Separate Seventh and Eighth edition structures
---

## Explain it like I'm 10

The exam outline lists 26 tasks a project manager does, grouped into three domains. The PMBOK Guide is PMI's reference book about project management, and it has changed a lot between editions. The exam follows the outline, not one edition of the book.

Think of a school syllabus and a textbook. The syllabus says what will be tested; the textbook is one helpful source, and newer textbooks may organise things differently.

Tiny example: People has 8 tasks, Process has 10, and Business Environment has 8, which adds up to 26. Risk and change control sit in Business Environment, not Process.

Words to know:
- **Task**: one thing a project manager is expected to do.
- **Domain**: a group of tasks.
- **PMBOK Guide**: "A Guide to the Project Management Body of Knowledge".
- **Sixth edition**: the older version built around processes.
- **Seventh edition**: the 2021 version built around 12 principles and 8 performance domains.
- **Eighth edition**: the November 2025 version with 6 principles and 7 performance domains.

## The 26 tasks, paraphrased

| People (8) | Process (10) | Business Environment (8) |
|---|---|---|
| Common vision | Integrated plan and delivery | Governance |
| Conflict | Scope | Compliance |
| Leading the team | Value-based delivery | Changes |
| Engaging stakeholders | Resources | Impediments and issues |
| Aligning expectations | Procurement | Risk |
| Managing expectations | Finance | Continuous improvement |
| Knowledge transfer | Quality | Organizational change |
| Communication | Schedule | External environment |
| | Status evaluation | |
| | Closure | |

Note the placement: **risk and change control sit in Business Environment**, and stakeholders and communication in People.

## PMBOK editions

Details of the Eighth Edition below are from secondary sources (PMI's text is paywalled).

| Edition | Year | Structure |
|---|---|---|
| Sixth | 2017 | 49 processes, 5 process groups, 10 knowledge areas |
| Seventh | 2021 | 12 principles, 8 performance domains, no process list |
| Eighth | Nov 2025 | **6 principles, 7 performance domains, 5 focus areas, about 40 processes** |

Eighth Edition principles: holistic view, focus on value, embed quality, lead accountably, integrate sustainability, build an empowered culture. Domains: governance, scope, schedule, finance, stakeholders, resources, risk. Focus areas: initiating, planning, executing, monitoring and controlling, closing.

The ten classic knowledge areas (integration, scope, schedule, cost, quality, resources, communications, risk, procurement, stakeholders) remain the vocabulary of most practitioners and of this track, even where the Eighth Edition regroups them.

The outline itself warns that it differs from the Guide. Study from the outline first.

```js run
const eco = { People: 8, Process: 10, "Business Environment": 8 };
const total = Object.values(eco).reduce((a, b) => a + b);
console.log(`${total} tasks`);
```

## Exercise: domain lookup

```js exercise id=dom
const map = { conflict: "People", finance: "Process", risk: "Business Environment" };
// TODO add entries so these print correctly, then print each "topic -> domain"
const ask = ["conflict", "changes", "closure", "communication", "compliance"];
for (const t of ask) console.log(`${t} -> ${map[t]}`);
```
```text expect id=dom
conflict -> People
changes -> Business Environment
closure -> Process
communication -> People
compliance -> Business Environment
```
```js solution id=dom
const map = { conflict: "People", finance: "Process", risk: "Business Environment",
  changes: "Business Environment", closure: "Process", communication: "People", compliance: "Business Environment" };
const ask = ["conflict", "changes", "closure", "communication", "compliance"];
for (const t of ask) console.log(`${t} -> ${map[t]}`);
```

## Interview check

**Q: Which domain holds risk in the current outline?**
> Business Environment, along with changes, compliance and governance.

**Q: Is the PMBOK Guide enough to pass?**
> No. The exam tests applied judgement, including agile practice the Guide treats lightly. PMI says the outline and Guide differ.

**Q: What did the Eighth Edition bring back?**
> Process guidance, reported as about 40 non-prescriptive processes across five focus areas, on top of principles and domains.

**Q: Knowledge areas or domains: which should a practitioner use?**
> Both. Knowledge areas name the work; performance domains and principles describe outcomes and behaviour.

**Q: What is an enabler in the outline?**
> An illustrative example of the work under a task, explicitly not exhaustive.
