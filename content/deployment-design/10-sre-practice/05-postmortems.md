---
title: Blameless postmortems
description: Learning from incidents, contributing factors, timelines and action items.
minutes: 10
objectives:
  - Write a blameless analysis
  - Extract timeline metrics
  - Create good action items
---

## Explain it like I'm 10

A postmortem is a written review after an incident that explains what happened, why, and what will change so it does not happen again. Good postmortems are blameless: they look at how the system let the mistake happen, not at who to punish.

Think of a football team watching a replay after losing a match. They do not shout at the goalkeeper; they ask why the defence left a gap and how to train differently. Then they write down three things to practise and who will lead each.

Tiny example: timeline: 14:02 deploy, 14:05 alert, 14:11 rollback. Contributing factors: the config change skipped staging, and the canary check did not include checkout errors. Action items: add checkout to canary checks (owner Priya, due in 2 weeks); block config deploys that skip staging.

Words to know:
- **Postmortem**: a written review of an incident.
- **Blameless**: focusing on systems and conditions, not personal fault.
- **Timeline**: what happened, minute by minute.
- **Contributing factors**: the several conditions that combined to cause the incident.
- **Root cause**: an older term, now often avoided because there is rarely just one.
- **Action item**: a concrete, owned, dated follow-up.

A **blameless** postmortem assumes people acted reasonably given what they knew. Blame hides information; if the operator typed the wrong command, ask why the system let one command do that. Blameless does not mean no accountability: owners fix systems.

Structure: summary, impact (users, duration, budget used), timeline, contributing factors, what went well, where we got lucky, action items with owners and dates, then share it widely.

"Root cause" is often a simplification. Complex failures have several **contributing factors**; five-whys can walk one line only.

Beware aggregate MTTR: incident durations are heavy-tailed and sample sizes are small, so a month's mean moves on noise. Google's report *Incident Metrics in SRE* shows this. Prefer distributions and per-incident learning.

Good actions are specific and preventive: "Add a max-delete guard to tool X by 15 Nov", not "Be more careful". Prefer automation and guardrails to training and process. Track them to closure.

```js run
const bad = ["be more careful", "improve monitoring"];
const good = ["page on checkout burn rate 14.4", "reject config with empty allowlist in CI"];
console.log({ bad, good });
```

## Exercise: timeline metrics

```js exercise id=time
// events: [minute, type]. types: start, detected, mitigated, resolved.
// Return "ttd=X ttm=Y ttr=Z" all measured from start.
function metrics(events) {
  return ""; // TODO
}
console.log(metrics([[5, "start"], [12, "detected"], [40, "mitigated"], [95, "resolved"]]));
```

```text expect id=time
ttd=7 ttm=35 ttr=90
```

```js solution id=time
function metrics(events) {
  const m = Object.fromEntries(events.map(([t, k]) => [k, t]));
  return `ttd=${m.detected - m.start} ttm=${m.mitigated - m.start} ttr=${m.resolved - m.start}`;
}
console.log(metrics([[5, "start"], [12, "detected"], [40, "mitigated"], [95, "resolved"]]));
```

## Exercise: grade an action item

```js exercise id=item
// Return "weak:<reason>" for the first failure, in order: owner missing -> "owner",
// due missing -> "due", text contains "careful" or "improve" -> "vague". Else "good".
function grade(i) {
  return ""; // TODO
}
console.log(grade({ text: "add guard", due: "11-15" }));
console.log(grade({ text: "add guard", owner: "a" }));
console.log(grade({ text: "improve monitoring", owner: "a", due: "11-15" }));
console.log(grade({ text: "add max-delete guard", owner: "a", due: "11-15" }));
```

```text expect id=item
weak:owner
weak:due
weak:vague
good
```

```js solution id=item
function grade(i) {
  if (!i.owner) return "weak:owner";
  if (!i.due) return "weak:due";
  if (/careful|improve/.test(i.text)) return "weak:vague";
  return "good";
}
console.log(grade({ text: "add guard", due: "11-15" }));
console.log(grade({ text: "add guard", owner: "a" }));
console.log(grade({ text: "improve monitoring", owner: "a", due: "11-15" }));
console.log(grade({ text: "add max-delete guard", owner: "a", due: "11-15" }));
```

## Interview check

**Q: What does blameless mean?**
> The analysis targets system conditions rather than individuals, so people report honestly.

**Q: An engineer deleted production data. What's the postmortem focus?**
> Why was it possible: permissions, guardrails, backups, confirmation, and how recovery went.

**Q: What makes a poor action item?**
> Vague, unowned, undated, or relying on human vigilance.

**Q: When do you write one?**
> After user impact above a threshold, near-misses worth learning from, or budget burn.

**Q: How do you get value across teams?**
> Publish them, review in a forum, and tag themes to spot systemic issues.
