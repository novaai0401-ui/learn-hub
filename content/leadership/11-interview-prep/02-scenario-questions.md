---
title: Scenario and situational questions
description: Hypothetical "what would you do if..." leadership scenarios with structured model answers, and a triage tool that turns a messy situation into a first-48-hours plan.
minutes: 16
objectives:
  - Answer hypothetical scenarios with a structure (clarify, stabilise, diagnose, act, follow up)
  - Prioritise competing fires by impact and urgency
  - Back hypothetical answers with a real example where possible
---

## Explain it like I'm 10

Some questions are not "tell me about a time" but "what would you do if...". These scenario questions test your judgement on the spot.

**Picture it:** a teacher asks, "If you arrived at school and the classroom was flooded, what would you do?" A good answer has an order: make sure everyone is safe, tell the right adult, find a dry room, then work out what caused it. Doing things in a sensible order matters more than any single step.

**Tiny example:** "You join and find two senior engineers who refuse to work together." First 48 hours: meet each privately, listen, look for facts in their work, find the shared goal, then bring them together with clear roles.

**Words to know:**
- **Situational question**: a hypothetical "what would you do".
- **Behavioural question**: a "tell me about a time" question about the past.
- **Triage**: sorting problems by urgency and importance.
- **First 48 hours plan**: your immediate actions in priority order.
- **Stabilise**: stop the immediate harm before fixing root causes.

## Situational vs behavioral

Behavioral: "Tell me about a time..." (past). Situational: "What would you do if..." (hypothetical). For situational questions use a structure, then **anchor it in experience**: "...and that's roughly what I did when X happened."

A reliable structure: **Clarify** (what do I know, what don't I?), **Stabilise** (stop the bleeding), **Diagnose** (root causes, talk to people), **Act** (options, decide, communicate), **Follow up** (verify, prevent recurrence).

## Ten scenarios with model outlines

**1. Two senior engineers on your team are in open conflict over the state-management approach and it's slowing the team.**
> Talk to each privately to understand positions and what each optimises for. Bring them together around shared goals and criteria; propose a time-boxed spike or a decision matrix; name the decider (you, if it's your call). Record an ADR, ask both to commit, and watch for lingering friction in reviews.

**2. You join a team where deploys happen monthly and every release breaks something.**
> Learn first (why monthly? what breaks?). Measure DORA baselines. Early wins: automated smoke tests and rollback. Then shrink batch size: feature flags, trunk-based development, CI gates, more frequent deploys. Report trend improvements to leadership.

**3. Product insists on a launch date your team says is impossible.**
> Get the estimate as a range with assumptions; find what is driving the date (contract, event, competitor). Offer options: reduced scope (MoSCoW), phased launch, added specific help, or a later date. Recommend one, let product decide scope, and escalate jointly if no option is acceptable.

**4. A high performer tells you they're thinking of leaving.**
> Thank them for telling you; ask what is driving it and what they want. Address what you can (scope, growth, compensation conversation with the manager, project choice) without promises you can't keep. If they still leave, support the transition and learn from it.

**5. Your on-call engineers are paged 30 times a week, mostly at night.**
> Classify pages (actionable or not, by source). Delete or tune non-actionable alerts this week. Fix the top repeat causes with funded work (error-budget policy). Track pages per week and out-of-hours pages as a team metric.

**6. Leadership asks you to adopt micro-frontends because another company did.**
> Ask what problem it solves for us (team autonomy? deploy coupling?). Quantify the current pain, compare with a modular monolith in a decision matrix, pilot with one team if justified, and present the trade-off honestly.

**7. A junior engineer's PR introduced a production bug that took checkout down.**
> Mitigate first. Blameless postmortem: why could one PR take down checkout (no canary, no test, no feature flag)? Support the junior publicly; fix the system. Private coaching on what to check next time.

**8. Your manager asks you to also lead a second team, doubling your scope.**
> Clarify expectations, duration and what you can drop. Delegate more: identify leads in each team. Set up shared rituals and a simple status mechanism. Revisit after a month and raise it if quality is suffering.

**9. Two teams depend on each other's API changes and both are blocked.**
> Get both leads together, agree a contract-first approach (schema, mocks), sequence the work, and name a decider. If priorities conflict, escalate jointly with a written trade-off.

**10. You realise halfway through a migration that the chosen approach was wrong.**
> Stop and assess: cost to continue vs switch, what's salvageable. Write it up honestly with options, recommend, and communicate early. Treat the original decision as a learning in an ADR that supersedes the old one.

## Triage tool

```js run
function triage(issues) {
  return issues
    .map(i => ({ ...i, score: i.impact * 2 + i.urgency }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .map((i, idx) => `${idx + 1}. [${i.score}] ${i.name} -> ${i.impact >= 4 && i.urgency >= 4 ? "today" : i.impact >= 3 ? "this week" : "backlog"}`);
}
console.log(triage([
  { name: "checkout errors up 3%", impact: 5, urgency: 5 },
  { name: "two seniors in conflict", impact: 4, urgency: 3 },
  { name: "flaky CI", impact: 3, urgency: 2 },
  { name: "design-system upgrade", impact: 2, urgency: 1 },
]).join("\n"));
```

## Exercise: first-48-hours plan

Write `firstSteps(scenario)` returning the ordered list of the five structure steps, `clarify`, `stabilise`, `diagnose`, `act`, `follow-up`, but **skipping `stabilise`** when `scenario.ongoingImpact` is false. Each step is printed as `<n>. <step>: <text>` where text comes from `scenario.notes[step]` or `"TBD"` if missing.

```js exercise id=first-steps
function firstSteps(scenario) {
  // TODO
}
firstSteps({ ongoingImpact: true, notes: { clarify: "which pages, since when", stabilise: "roll back release 42", act: "canary stage" } });
console.log("--");
firstSteps({ ongoingImpact: false, notes: { clarify: "talk to both engineers", diagnose: "criteria they optimise", act: "spike + ADR", "follow-up": "watch reviews" } });
```

```text expect id=first-steps
1. clarify: which pages, since when
2. stabilise: roll back release 42
3. diagnose: TBD
4. act: canary stage
5. follow-up: TBD
--
1. clarify: talk to both engineers
2. diagnose: criteria they optimise
3. act: spike + ADR
4. follow-up: watch reviews
```

```js solution id=first-steps
function firstSteps(scenario) {
  const steps = ["clarify", "stabilise", "diagnose", "act", "follow-up"].filter(s => s !== "stabilise" || scenario.ongoingImpact);
  steps.forEach((s, i) => console.log(`${i + 1}. ${s}: ${scenario.notes[s] ?? "TBD"}`));
}
firstSteps({ ongoingImpact: true, notes: { clarify: "which pages, since when", stabilise: "roll back release 42", act: "canary stage" } });
console.log("--");
firstSteps({ ongoingImpact: false, notes: { clarify: "talk to both engineers", diagnose: "criteria they optimise", act: "spike + ADR", "follow-up": "watch reviews" } });
```

## Interview check

**Q: How do you answer "what would you do if..."?**
> With a clear structure (clarify, stabilise if needed, diagnose, act, follow up), naming the trade-offs and who you would involve, then anchoring it in a real experience where you did something similar.

**Q: You inherit a team with low morale. First steps?**
> 1:1s to understand causes, quick fixes for visible frustrations, honest communication about what you can and cannot change, then structural fixes (workload, clarity of goals, recognition, on-call load), measured with a regular pulse survey.

**Q: Your team missed three sprint goals in a row. What do you do?**
> Diagnose before acting: over-commitment, interruptions, unclear stories, dependencies or estimation bias. Look at data (carry-over, unplanned work share), discuss in a retro, and change one thing at a time (smaller commitments, WIP limits, better refinement).

**Q: An executive asks you directly to bypass your manager on a decision. What do you do?**
> Be helpful but transparent: give the executive the information, and tell your manager promptly. Avoid making decisions outside your remit without your manager's knowledge.

**Q: You strongly disagree with a decision already made by your director. What now?**
> If you have new information, bring it privately and concisely. If not, disagree and commit, and help it succeed; record your concerns if they matter for future decisions.
