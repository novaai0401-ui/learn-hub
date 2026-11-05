---
title: Blameless postmortems
description: Why postmortems are blameless, what goes in one, the limits of "five whys", writing action items that actually get done, and telling the story in an interview.
minutes: 14
objectives:
  - Explain blamelessness as defined in the Google SRE book
  - Write a postmortem with timeline, impact, contributing factors and owned action items
  - Distinguish strong action items (mechanisms) from weak ones ("be careful")
---

## Explain it like I'm 10

After an incident, the team writes a postmortem: what happened, why, and what will change. Blameless means looking for the causes in the system, not punishing the person who pressed the button.

**Picture it:** a pupil trips over a bag in the corridor. Blaming the pupil teaches everyone to hide trips. Asking "why was the bag there, why are there no hooks?" leads to hooks, and nobody trips again.

**Tiny example:** a bad config was deployed. Why? No review. Why? The tool allowed direct edits. Why? It was built in a hurry. Asking "why" repeatedly helps, but real incidents usually have several causes, so do not stop at one. Action items need an owner and a date, such as "Priya adds config review, by 10 May."

Time to detect runs from the problem starting to someone noticing; time to mitigate runs from noticing to the harm stopping; total impact is start to harm stopped. If detection took 17 of 29 minutes, better alerts are the most valuable fix.

**Words to know:**
- **Postmortem**: a written review of an incident.
- **Blameless**: focused on systems and process, not personal fault.
- **Five whys**: asking "why" repeatedly to find deeper causes.
- **Contributing factor**: one of several causes.
- **Action item**: a specific fix with an owner and due date.
- **Timeline**: the record of events with times.

## Why blameless

The Google SRE book (chapter 15, "Postmortem Culture") defines a blameless postmortem as one that focuses on the **contributing causes** of an incident without indicting any individual or team for bad behavior. It assumes everyone acted with good intentions on the information they had. The reasoning: if people are punished for mistakes, they hide them, and the organization stops learning. The idea comes from healthcare and aviation safety culture.

Blameless is not **accountability-free**: people still own action items, and patterns of negligence are still a performance matter, handled separately from the postmortem.

## When to write one

Typical triggers (the SRE book lists similar ones): user-visible downtime beyond a threshold, data loss, on-call intervention such as a rollback, resolution time above a threshold, or a monitoring failure (a human, not an alert, discovered it). Near misses are worth writing up too.

## Template

```text
Title, date, authors, status (draft / reviewed), severity
Summary           - 3 sentences: what happened, impact, how it was resolved
Impact            - users affected, duration, revenue/SLO budget consumed
Timeline          - UTC timestamps: trigger, detection, escalation, mitigation, resolution
Contributing factors (not "root cause": usually several)
What went well    - detection, tooling, people
What went poorly
Where we got lucky
Action items      - each: owner, priority, due date, ticket link, type (prevent / detect / mitigate)
```

## Five whys, carefully

"Five whys" is useful for digging below the first answer, but a single chain implies a single root cause. Complex systems usually fail through **several contributing factors** at once (Richard Cook, *How Complex Systems Fail*, 1998). Ask "why" along each branch, and stop at causes you can act on systemically. Never stop at "human error": ask why the system made the error easy and its effect large.

## Action items that work

| Weak | Strong |
|---|---|
| "Be more careful with config changes" | "Validate CDN config schema in CI; block merge on failure" |
| "Improve monitoring" | "Alert when checkout 5xx rate > 2% for 5 minutes, paging checkout on-call" |
| "Add more tests" | "Add trailing-slash and locale permutations to the routing test matrix" |
| "Communicate better" | "Status-page update template and comms role assigned at SEV2+" |

Track action-item completion; an unfinished postmortem backlog is a leading indicator of repeat incidents.

```js run
const WEAK = /\b(be (more )?careful|improve|better|more tests|remember to|try to)\b/i;
function reviewActions(items) {
  return items.map(a => {
    const issues = [];
    if (!a.owner) issues.push("no owner");
    if (!a.due) issues.push("no due date");
    if (WEAK.test(a.text)) issues.push("vague");
    return `${issues.length ? "FIX " : "OK  "} ${a.text}${issues.length ? ` (${issues.join(", ")})` : ""}`;
  });
}
console.log(reviewActions([
  { text: "Be more careful with config changes", owner: "team" },
  { text: "Alert when checkout 5xx > 2% for 5 min", owner: "ana", due: "2026-11-10" },
  { text: "Improve monitoring", owner: "raj", due: "2026-12-01" },
]).join("\n"));
```

## Telling the incident story in an interview

Use the postmortem structure, compressed: **impact → detection → your actions (as IC or responder) → mitigation → contributing factors → systemic fixes → what changed culturally.** The strongest incident stories show you improved the *system* (detection, rollback speed, canaries), not just that you were heroic at 3 a.m. Heroics without fixes is a red flag: it suggests you will have the same incident again.

## Exercise: time to detect and mitigate

Given a timeline of `{ t: "HH:MM", event }` in UTC on one day, where events include `trigger`, `detected` and `mitigated`, write `metrics(timeline)` returning `{ timeToDetectMin, timeToMitigateMin, impactMin }`: detect = detected - trigger, mitigate = mitigated - detected, impact = mitigated - trigger.

```js exercise id=pm-timeline
function metrics(timeline) {
  // TODO
  return {};
}
console.log(metrics([
  { t: "13:58", event: "deploy" },
  { t: "14:02", event: "trigger" },
  { t: "14:19", event: "detected" },
  { t: "14:25", event: "rollback started" },
  { t: "14:31", event: "mitigated" },
  { t: "15:10", event: "resolved" },
]));
```

```text expect id=pm-timeline
{
  "timeToDetectMin": 17,
  "timeToMitigateMin": 12,
  "impactMin": 29
}
```

```js solution id=pm-timeline
function metrics(timeline) {
  const min = s => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  const at = e => min(timeline.find(x => x.event === e).t);
  return {
    timeToDetectMin: at("detected") - at("trigger"),
    timeToMitigateMin: at("mitigated") - at("detected"),
    impactMin: at("mitigated") - at("trigger"),
  };
}
console.log(metrics([
  { t: "13:58", event: "deploy" },
  { t: "14:02", event: "trigger" },
  { t: "14:19", event: "detected" },
  { t: "14:25", event: "rollback started" },
  { t: "14:31", event: "mitigated" },
  { t: "15:10", event: "resolved" },
]));
```

Seventeen of 29 minutes of impact were before anyone noticed. The highest-value action item here is detection, not prevention.

## Interview check

**Q: What does blameless mean?**
> The postmortem focuses on contributing causes in systems and processes, assuming people acted reasonably with the information they had, without indicting individuals. It exists so people report and explain mistakes openly.

**Q: Isn't blameless just avoiding accountability?**
> No. People own action items and outcomes; persistent negligence is handled as a separate performance matter. Blamelessness is about learning, not about absence of responsibility.

**Q: What's wrong with "root cause: human error"?**
> It stops the analysis where it should start. Ask why the system allowed the error, why it was not caught, and why its impact was so large; fix those.

**Q: What makes a good postmortem action item?**
> Specific, owned, dated, tracked, and preferably a mechanism (automated check, alert, guardrail) rather than an intention like "be careful".

**Q: Tell me about an incident you owned. What do interviewers listen for?**
> Calm coordination, mitigation before root cause, clear communication, honest ownership of your part, systemic fixes that improved detection or prevention, and follow-through on action items.
