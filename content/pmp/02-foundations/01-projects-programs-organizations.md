---
title: Projects, programs, portfolios and organizations
description: What makes work a project, how programs and portfolios differ, and how organization structure shapes PM authority.
minutes: 11
objectives:
  - Distinguish project, program, portfolio and operations
  - Relate structure to PM authority
  - Name PMO types
---

## Explain it like I'm 10

A project is temporary work to create something unique, like a new website. A program is a group of related projects managed together for extra benefits. A portfolio is all of an organisation's projects and programs, chosen to meet its goals. How a company is organised affects how much power the project manager has.

Think of a school fair. Building the cake stall is a project. The whole fair, with stalls, games and music working together, is a program. Everything the school does this year, fair, trips and new library, is the portfolio.

Tiny example: running payroll every month is not a project, because it repeats forever; that is operations. Building a new payroll system is a project.

Words to know:
- **Project**: temporary work with a start and end, creating something unique.
- **Operations**: ongoing, repeated work.
- **Program**: related projects managed together.
- **Portfolio**: the collection of all work chosen to reach strategy.
- **Functional, matrix, projectized**: organisation types, from manager-led to project-manager-led.
- **Governance**: the rules and people overseeing decisions.

## Definitions

A **project** is temporary work in a unique context that creates value. A **program** groups related projects to gain benefits you could not get managing them separately. A **portfolio** is a set of work chosen to meet strategy; its items need not be related. **Operations** are ongoing and repetitive.

| | Success measure | Change attitude |
|---|---|---|
| Project | Outcomes delivered | Controlled |
| Program | Benefits realized | Expected, managed |
| Portfolio | Strategic return | Rebalanced |

## Structure and authority

| Structure | PM authority | Who controls budget |
|---|---|---|
| Functional | Little | Functional manager |
| Weak matrix | Low | Functional manager |
| Balanced matrix | Low to moderate | Mixed |
| Strong matrix | Moderate to high | PM |
| Projectized | High to total | PM |

In a matrix, staff have two bosses, so negotiating with functional managers is core PM work.

**PMOs:** supportive (templates, low control), controlling (compliance, moderate control), directive (manages projects directly, high control).

```js run
const auth = { functional: 1, weak: 2, balanced: 3, strong: 4, projectized: 5 };
const sorted = Object.keys(auth).sort((a, b) => auth[b] - auth[a]);
console.log(sorted.join(" > "));
```

## Exercise: classify work

```js exercise id=cls
function classify(w) {
  // TODO: ongoing -> "operations"; else strategic -> "portfolio";
  // else relatedProjects>1 -> "program"; else "project"
  return "project";
}
for (const w of [{ ongoing: true }, { relatedProjects: 4 }, { strategic: true }, { relatedProjects: 1 }]) console.log(classify(w));
```
```text expect id=cls
operations
program
portfolio
project
```
```js solution id=cls
function classify(w) {
  if (w.ongoing) return "operations";
  if (w.strategic) return "portfolio";
  if ((w.relatedProjects || 0) > 1) return "program";
  return "project";
}
for (const w of [{ ongoing: true }, { relatedProjects: 4 }, { strategic: true }, { relatedProjects: 1 }]) console.log(classify(w));
```

## Going deeper: constraints and governance links

Portfolio decisions set funding; programs coordinate shared benefits; projects deliver outputs. A PMO may run gates, templates, and reporting. Organization cultures differ on hierarchy, risk taking and decision speed, which is why the outline asks you to assess culture before planning change. A **value stream** or product operating model funds stable teams rather than temporary projects. A PM in that setting works across teams on dependencies, compliance and release coordination.

## Interview check

**Q: When do projects become a program?**
> When coordinating them yields benefits unavailable separately, not merely because they share a sponsor.

**Q: A product team runs forever. Project?**
> No, it is ongoing product work, though discrete releases or initiatives inside it may be managed as projects.

**Q: In a functional organization, who assigns people?**
> The functional manager. The PM coordinates and influences.

**Q: What is a directive PMO?**
> One that takes direct control of projects by supplying the PMs.

**Q: Why does portfolio management cancel healthy projects?**
> A project can be on plan and still be a worse use of funds than alternatives given current strategy.
