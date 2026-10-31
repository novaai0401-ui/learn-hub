---
title: Personas, journey maps and JTBD
description: Three ways to carry research into decisions, and when each one misleads.
minutes: 14
objectives:
  - Build a persona that drives decisions
  - Map a journey with pain points
  - Write a job story and contrast it with a user story
---

## Personas

A persona is a fictional archetype built from research: goals, context, behaviours, frustrations. Age and hobby
details are decoration if they change no decision. Types: **proto-personas** (team assumptions, labelled as
such) and **research-based** ones. Failure mode: invented, unused posters. Include accessibility
needs, and an **anti-persona** to say who you are not designing for.

## Journey maps

A journey map follows one persona through one scenario over time: stages, actions, thoughts, emotions, pain
points, touchpoints, opportunities. A **service blueprint** adds backstage staff and systems. A journey map
is the deliverable that makes cross-team gaps visible.

```js run
const journey = [["Discover", 3], ["Sign up", 2], ["First use", -2], ["Invite team", -1], ["Renew", 1]];
for (const [stage, mood] of journey) console.log(stage.padEnd(12), mood >= 0 ? " ".repeat(5) + "+".repeat(mood) : " ".repeat(5 + mood) + "-".repeat(-mood));
const worst = journey.reduce((a, b) => (b[1] < a[1] ? b : a));
console.log("Lowest point:", worst[0]);
```

## Jobs to be done

JTBD (Christensen, Ulwick, Klement variants) says people *hire* a product to make progress in a situation. It
frames competition by job: the classic milkshake case competed with bananas and boredom on a morning commute.
The **job story** format differs from a user story because it uses context over role:

```text
User story: As a manager, I want to export a report, so that I can share it.
Job story:  When I'm preparing for Monday's review, I want the numbers in one place,
            so I can answer questions without opening three tools.
```

The user story presumes an export. The job story leaves room for a shared link. Use personas for empathy
and communication, journeys for gaps over time, and JTBD for what to build.

## Exercise

```js exercise id=low
// Return stage names with negative mood, worst first.
const journey = [["Discover", 3], ["Sign up", 2], ["First use", -2], ["Invite team", -1], ["Renew", 1]];
function pains(j) {
  return [];
}
console.log(pains(journey).join(" > "));
```

```text expect id=low
First use > Invite team
```

```js solution id=low
const journey = [["Discover", 3], ["Sign up", 2], ["First use", -2], ["Invite team", -1], ["Renew", 1]];
function pains(j) {
  return j.filter(s => s[1] < 0).sort((a, b) => a[1] - b[1]).map(s => s[0]);
}
console.log(pains(journey).join(" > "));
```

## Interview check

**Q: What makes a persona useful?**

> It is built on evidence and changes decisions. If removing a detail changes nothing, it is noise.

**Q: Job story versus user story?**

> Job stories anchor on situation and motivation; user stories anchor on role and often imply the solution.

**Q: Journey map versus service blueprint?**

> Journey is the user's view; blueprint adds backstage people and systems.

**Q: Criticism of personas?**

> They can stereotype and go stale, and they can replace talking to users.

**Q: Which do you use for a B2B dashboard?**

> Distinct role personas for buyer and daily user, because they differ, plus jobs for feature priority.

