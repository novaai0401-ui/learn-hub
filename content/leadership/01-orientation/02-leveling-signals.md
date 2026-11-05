---
title: Leveling signals for senior, staff and lead
description: What separates senior from staff from lead in an interview, the four staff archetypes, and how to pitch your stories at the right altitude.
minutes: 13
objectives:
  - Describe the scope, ambiguity, influence and time-horizon signals for each level
  - Name the four StaffEng archetypes and say which one a role wants
  - Distinguish the IC tech-lead path from the engineering-manager path
---

## Explain it like I'm 10

Companies place engineers on levels, like senior, staff and lead. Interviewers decide your level by how big a problem your stories show you handling and how far your influence reached.

**Picture it:** three pupils describe fixing a broken classroom computer. One fixed it. One noticed every computer in the school had the same fault and wrote a guide. One got the school to change how it buys computers. Same story, three different "altitudes".

**Tiny example:** "I sped up our page" sounds senior. "I found that six teams had the same slowness, set a shared budget, and got them all under it" sounds staff.

There are also different shapes of staff role: some steer a single team's tech, some design across many teams, some fix the hardest problems, some act as the leader's right hand.

**Words to know:**
- **Scope**: how large an area your work affects.
- **Altitude**: the level of detail versus big picture a story shows.
- **Staff archetypes**: Tech Lead, Architect, Solver and Right Hand.
- **Tech lead**: guides a team's technical work.
- **Engineering manager**: responsible for people, hiring and careers.
- **Ambiguity**: how unclear the problem was when you started.

## The four axes

Most leveling guides (company ladders, StaffEng, *The Manager's Path*) describe levels along roughly the same axes:

| Axis | Senior | Staff / Lead | Principal |
|---|---|---|---|
| **Scope** | a feature or a service; one team | several teams or a product area | an org or the company |
| **Ambiguity** | given a problem, finds the solution | given an area, finds the problems | given a business goal, finds the area |
| **Influence** | through code and reviews in their team | through RFCs, alignment, mentoring across teams | through strategy, org design, exec relationships |
| **Time horizon** | weeks to a quarter | 2–4 quarters | 1–3 years |
| **Multiplier** | makes their own work great | makes a team or several teams better | changes how the org works |

The key shift from senior to staff: **you stop being measured by your own output and start being measured by the output of the people and systems around you.** Your stories must show that.

## The same story told at two levels

Story: "We had slow page loads on the product listing page."

- **Senior altitude:** "I profiled the page, found a 900 KB bundle, introduced route-level code splitting and image lazy loading, and cut LCP from 4.1 s to 2.3 s."
- **Staff altitude:** "I noticed three teams had the same LCP regressions. I wrote an RFC for a performance budget enforced in CI, got the teams to agree on budgets per route, built the check into the shared Webpack config, and ran a session on how to read the report. Over two quarters p75 LCP across 14 routes went from 3.8 s to 2.4 s and no regression has shipped since."

Same technical core. The second shows cross-team scope, a mechanism that outlives you, and influence through writing.

## StaffEng archetypes

Will Larson's *Staff Engineer* (staffeng.com) describes four common shapes of staff-plus roles:

| Archetype | What they do | Interview signal they want |
|---|---|---|
| **Tech Lead** | guides the approach and execution of one team (or a few) | delivery, planning, unblocking, mentoring |
| **Architect** | owns direction and quality across a critical technical area | RFCs, long-term design, cross-team standards |
| **Solver** | digs into arbitrarily hard problems wherever they are | depth, debugging, ambiguous high-stakes problems |
| **Right Hand** | extends an executive's reach across the org | org-wide initiatives, alignment, judgment |

Most companies use one or two. A "Lead Front-End Engineer" role for a micro-frontend platform is usually **Tech Lead** with some **Architect**. Read the job description and pick stories accordingly.

## Tech lead vs engineering manager

*The Manager's Path* (Camille Fournier) treats the tech lead as a stepping stone and a role in its own right: a TL still writes code, but spends a large share of time on design, project management and helping the team. An EM owns people: hiring, performance, career growth. Many "Lead" titles mix both. **Ask the recruiter which it is**: number of direct reports, percentage of time coding, who writes performance reviews.

## Altitude checker

The cell below scores a story description by which leveling markers it contains. It is a crude keyword heuristic (real interviewers read meaning, not keywords), but it makes the point that staff-level stories mention mechanisms and multiple teams.

```js run
const markers = {
  senior: [/\bI (built|fixed|implemented|profiled)\b/i, /\bfeature\b/i],
  staff: [/\bteams\b/i, /\bRFC\b/, /\bstandard|budget|guideline\b/i, /\bquarters?\b/i, /\bmentor/i],
};
function altitude(text) {
  const hits = lvl => markers[lvl].filter(r => r.test(text)).length;
  const s = hits("senior"), st = hits("staff");
  return st >= 3 ? "staff" : st >= 1 || s >= 1 ? "senior" : "unclear";
}
console.log(altitude("I profiled the page and fixed the bundle for the feature."));
console.log(altitude("I wrote an RFC for a performance budget across three teams over two quarters."));
console.log(altitude("It went well."));
```

## Exercise: level a candidate

Write `level(evidence)` where `evidence` is `{ teams, horizonQuarters, mechanisms, mentees }`. Return:

- `"staff"` if `teams >= 3` **and** `horizonQuarters >= 2` **and** `mechanisms >= 1`
- `"senior"` if `teams >= 1` and either `mechanisms >= 1` or `mentees >= 1`
- otherwise `"mid"`

Then print a level for each candidate as `name: level`.

```js exercise id=level-candidate
function level(e) {
  // TODO
  return "mid";
}
const cands = [
  ["Asha", { teams: 4, horizonQuarters: 3, mechanisms: 2, mentees: 1 }],
  ["Ben", { teams: 1, horizonQuarters: 1, mechanisms: 0, mentees: 2 }],
  ["Chen", { teams: 3, horizonQuarters: 1, mechanisms: 1, mentees: 0 }],
  ["Dee", { teams: 1, horizonQuarters: 4, mechanisms: 0, mentees: 0 }],
];
for (const [n, e] of cands) console.log(`${n}: ${level(e)}`);
```

```text expect id=level-candidate
Asha: staff
Ben: senior
Chen: senior
Dee: mid
```

```js solution id=level-candidate
function level(e) {
  if (e.teams >= 3 && e.horizonQuarters >= 2 && e.mechanisms >= 1) return "staff";
  if (e.teams >= 1 && (e.mechanisms >= 1 || e.mentees >= 1)) return "senior";
  return "mid";
}
const cands = [
  ["Asha", { teams: 4, horizonQuarters: 3, mechanisms: 2, mentees: 1 }],
  ["Ben", { teams: 1, horizonQuarters: 1, mechanisms: 0, mentees: 2 }],
  ["Chen", { teams: 3, horizonQuarters: 1, mechanisms: 1, mentees: 0 }],
  ["Dee", { teams: 1, horizonQuarters: 4, mechanisms: 0, mentees: 0 }],
];
for (const [n, e] of cands) console.log(`${n}: ${level(e)}`);
```

## Interview check

**Q: What is the difference between a senior and a staff engineer?**
> Scope and leverage. A senior engineer delivers excellent work on a team-sized problem. A staff engineer finds and frames problems across several teams, and gets results through other people and durable mechanisms (RFCs, standards, platforms), over a horizon of several quarters.

**Q: Name the StaffEng archetypes.**
> Tech Lead, Architect, Solver and Right Hand (Will Larson, staffeng.com). Most companies emphasize one or two of them.

**Q: You are interviewing for "Lead Engineer". What do you clarify first?**
> Whether it is an IC tech-lead role or people management: direct reports, who writes reviews, percentage of hands-on coding, and which teams it spans. The answer changes which stories you lead with.

**Q: How do you make a single-team story sound bigger without exaggerating?**
> You do not inflate. You surface what was genuinely leveraged: the mechanism you created, who else adopted it, what you taught, and the longer-term outcome. If a story truly is single-team, use it for depth questions and use a different story for scope.

**Q: Why is "mechanism" such a strong signal?**
> A mechanism (CI check, template, standard, on-call process) keeps producing results after you stop working on it. That is the definition of leverage, and leverage is what staff-plus levels pay for.
