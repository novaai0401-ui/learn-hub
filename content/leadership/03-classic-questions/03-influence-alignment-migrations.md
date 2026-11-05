---
title: Influence without authority, cross-team alignment and driving a migration
description: How staff-level candidates show they change direction across teams they do not manage, with a stakeholder map and a migration tracker.
minutes: 15
objectives:
  - Describe the tools of influence without authority (writing, data, coalitions, making it easy)
  - Map stakeholders by power and interest and choose an engagement strategy
  - Tell a migration story with phases, metrics and a clear finish line
---

## Explain it like I'm 10

Senior people often need other teams to change direction, even though those teams do not report to them. That is influence without authority. A big example is getting many teams to move to new tooling, a migration.

**Picture it:** you want every class in school to switch to a new recycling bin. You are not the head teacher. So you find out what each class cares about, show that the new bin is easier, get a popular teacher to try it first, and keep a chart on the wall of which classes have switched.

**Tiny example:** 12 front-end apps need to move to Module Federation. You meet the leads, map who is keen and who is worried, pilot with one friendly team, write a codemod so the change is cheap, then keep a tracker: 2 done, 4 in progress, 6 to go, with a weekly update.

**Words to know:**
- **Influence without authority**: changing what others do without being their boss.
- **Stakeholder**: anyone affected by or able to affect the work.
- **Stakeholder map**: a chart of people by how much they care and how much power they have.
- **Alignment**: teams agreeing on a shared direction.
- **Migration**: moving systems from an old way to a new one.
- **Module Federation**: a Webpack feature that loads code from separately deployed apps at runtime.

## Influence without authority

This is the defining staff-level question. You do not manage the people who need to change. The tools that actually work:

1. **Write it down.** An RFC or one-pager makes the problem and proposal concrete and reviewable. People argue with documents more productively than with opinions in meetings.
2. **Lead with their problem, not yours.** "Your team spends ~6 hours a sprint on dependency conflicts" beats "we should adopt a shared design system".
3. **Bring data.** Measurements, a prototype, a spike.
4. **Build a coalition early.** Pre-wire key stakeholders one-on-one before the big meeting, so no one is surprised.
5. **Make the right thing the easy thing.** Codemods, templates, a paved-road CLI, a lint rule that autofixes. Adoption follows low cost.
6. **Give credit away.** Early adopters who get visible credit become advocates.

## Stakeholder map

The classic power/interest grid tells you how to engage each stakeholder:

```text
            high interest
                 |
  Keep informed  |  Manage closely
  (low power)    |  (high power)
 ----------------+----------------  power ->
  Monitor        |  Keep satisfied
  (low power)    |  (high power)
                 |
            low interest
```

```js run
function quadrant({ power, interest }) {
  if (power >= 5 && interest >= 5) return "manage closely";
  if (power >= 5) return "keep satisfied";
  if (interest >= 5) return "keep informed";
  return "monitor";
}
const people = [
  { name: "VP Eng", power: 9, interest: 4 },
  { name: "Checkout TL", power: 6, interest: 9 },
  { name: "Search dev", power: 2, interest: 8 },
  { name: "Finance", power: 3, interest: 1 },
];
for (const p of people) console.log(`${p.name.padEnd(12)} ${quadrant(p)}`);
```

## Cross-team alignment

When several teams must agree (a shared API contract, a design-system version, a micro-frontend shell upgrade):

- Agree the **problem statement** first; disagreements about solutions are often disagreements about the problem.
- Name the **decider** explicitly (DACI, see module 07). Consensus is nice; a deadline with a named decider is reliable.
- Publish a **decision log** so later joiners do not re-litigate.
- Keep a **shared tracker** visible to everyone.

## Driving a migration

Migrations are the most common staff story (staffeng.com calls them one of the core staff projects). A credible migration answer has:

| Phase | What you did |
|---|---|
| Justify | why migrate, cost of not migrating, measurable goal |
| De-risk | spike, pilot with one friendly team, rollback plan |
| Make it easy | codemods, adapter layer, docs, office hours |
| Run it | strangler-fig incremental cutover, tracker, weekly update |
| Finish | turn off the old path, delete code, celebrate; the last 10% is where migrations die |

### Outline: Webpack 4 to Webpack 5 Module Federation migration

> Twelve front-end apps shipped as one monolithic bundle; any team's change required a full regression and a coordinated release. I proposed moving to Module Federation (Webpack 5) with a host shell. I piloted with the search team, wrote a codemod for the shared-deps config, and ran office hours. A tracker showed each app's status; I posted a weekly update to engineering leads. Eleven apps moved in two quarters; the twelfth (legacy admin) I negotiated to freeze and retire instead. Release coordination meetings stopped; median lead time went from 9 days to 2.

## Exercise: migration forecast

Write `forecast(apps, perWeek)` where each app is `{ name, status }` with status `done`, `in-progress` or `todo`. Print:

1. `"<done>/<total> done (<pct>%)"`, pct rounded to the nearest integer.
2. `"remaining: <n>, weeks: <w>"` where `n` counts in-progress and todo apps, and `w = Math.ceil(n / perWeek)`.
3. `"blocked: <names>"` for apps with `blocked: true`, comma-separated, or `"blocked: none"`.

```js exercise id=migration-forecast
function forecast(apps, perWeek) {
  // TODO
}
forecast([
  { name: "search", status: "done" },
  { name: "checkout", status: "done" },
  { name: "account", status: "in-progress" },
  { name: "admin", status: "todo", blocked: true },
  { name: "cms", status: "todo" },
  { name: "help", status: "done" },
  { name: "promo", status: "todo" },
], 2);
```

```text expect id=migration-forecast
3/7 done (43%)
remaining: 4, weeks: 2
blocked: admin
```

```js solution id=migration-forecast
function forecast(apps, perWeek) {
  const done = apps.filter(a => a.status === "done").length;
  const n = apps.length - done;
  console.log(`${done}/${apps.length} done (${Math.round((done / apps.length) * 100)}%)`);
  console.log(`remaining: ${n}, weeks: ${Math.ceil(n / perWeek)}`);
  const blocked = apps.filter(a => a.blocked).map(a => a.name);
  console.log(`blocked: ${blocked.length ? blocked.join(",") : "none"}`);
}
forecast([
  { name: "search", status: "done" },
  { name: "checkout", status: "done" },
  { name: "account", status: "in-progress" },
  { name: "admin", status: "todo", blocked: true },
  { name: "cms", status: "todo" },
  { name: "help", status: "done" },
  { name: "promo", status: "todo" },
], 2);
```

## Interview check

**Q: How do you influence a team you have no authority over?**
> Start from their problem, write a clear proposal, bring data or a prototype, pre-wire key people one-on-one, make adoption cheap (codemods, templates), and give them visible credit. Authority is replaced by clarity and reduced cost.

**Q: Why do migrations stall at 80–90%?**
> The last apps are the hardest and least motivated, the original sponsor loses attention, and running two systems feels "good enough". Counter it with an explicit finish line, a decommission date, targeted help for the long tail, or a decision to retire instead of migrate.

**Q: What is the strangler-fig pattern?**
> Incrementally replacing a legacy system by routing slices of traffic or functionality to the new system until the old one can be removed, instead of a big-bang rewrite. In front-end terms: route-by-route or widget-by-widget cutover behind a shell or proxy.

**Q: What is pre-wiring?**
> Meeting key stakeholders individually before a group decision meeting to hear objections, adjust the proposal and ensure no one is surprised. The meeting then confirms rather than debates.

**Q: How do you show a cross-team project succeeded?**
> With outcome metrics (lead time, incidents, adoption count), a decommissioned old path, and evidence it sustained after your involvement.
