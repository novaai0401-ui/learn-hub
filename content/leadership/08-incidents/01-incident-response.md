---
title: Incident response and severity
description: Severity levels, the incident commander model, the first 15 minutes of an incident, and communicating while the fire is still burning.
minutes: 15
objectives:
  - Classify incidents into severity levels from user impact
  - Describe incident roles (commander, operations, communications, scribe)
  - Prioritise mitigation over root cause during an incident
---

## Explain it like I'm 10

An incident is when something is broken for users and needs fixing urgently. Good teams rank how serious it is, give people clear jobs, and keep everyone updated while they fix it.

**Picture it:** a kitchen fire drill. One person is in charge and tells others what to do, but does not fight the fire themselves. One person tackles the fire. One person tells the school what is happening every few minutes. Everyone knows their role before the alarm.

**Tiny example:** Sev 1: checkout is down for everyone. In the first 15 minutes you name an incident commander, open a channel, post the first update, and look for a quick fix such as rolling back. Updates go out every 30 minutes until it is fixed.

**Words to know:**
- **Incident**: an unplanned problem affecting users or the business.
- **Severity (Sev)**: how bad it is, often Sev 1 most serious.
- **Incident commander**: the person who coordinates, not the one debugging.
- **Communications lead**: the person who sends updates.
- **Mitigation**: a quick action to stop the harm, such as a rollback.
- **Cadence**: how often updates are sent.

## Severity levels

Every company defines its own, but most look like this:

| Sev | Typical definition | Response |
|---|---|---|
| SEV1 | critical: core flow down for many users, data loss, security breach | page immediately, incident commander, exec comms, status page |
| SEV2 | major: core flow degraded or a significant segment fully broken | page on-call, incident channel, regular updates |
| SEV3 | minor: non-core feature broken, workaround exists | ticket, fix in business hours |
| SEV4 | cosmetic / internal | backlog |

Severity is about **user and business impact**, not about how interesting the bug is. When in doubt, **declare higher** and downgrade later; under-declaring delays help.

```js run
function severity(i) {
  if (i.dataLoss || i.security) return "SEV1";
  const core = ["checkout", "login", "payments"].includes(i.flow);
  if (core && i.usersAffectedPct >= 25 && !i.workaround) return "SEV1";
  if ((core && i.usersAffectedPct >= 5) || (i.usersAffectedPct >= 50 && !i.workaround)) return "SEV2";
  if (i.usersAffectedPct > 0) return "SEV3";
  return "SEV4";
}
const incidents = [
  { name: "checkout 500s", flow: "checkout", usersAffectedPct: 40, workaround: false },
  { name: "EU login slow", flow: "login", usersAffectedPct: 8, workaround: true },
  { name: "wishlist icon missing", flow: "wishlist", usersAffectedPct: 100, workaround: true },
  { name: "PII in logs", flow: "account", usersAffectedPct: 0, security: true },
  { name: "admin typo", flow: "admin", usersAffectedPct: 0 },
];
for (const i of incidents) console.log(`${severity(i)}  ${i.name}`);
```

## Roles (Incident Command System)

Adapted from emergency services' Incident Command System and popularised in tech by Google SRE and PagerDuty's public incident response docs:

| Role | Does | Does not |
|---|---|---|
| **Incident Commander (IC)** | coordinates, decides, assigns, keeps the big picture | debug hands-on |
| **Operations / tech lead** | investigates and mitigates | talk to executives |
| **Communications** | status page, stakeholder updates on a cadence | debug |
| **Scribe** | timeline of actions and findings | — |

A lead's instinct is to dive into the logs. In a big incident, the more valuable move is often to **be the IC** and let others debug.

## The first 15 minutes

1. **Acknowledge** the page and **declare** the incident with a severity.
2. Open the incident channel/bridge; assign IC, ops, comms.
3. **What changed?** Recent deploys, config changes, feature flags, dependency status pages.
4. **Mitigate first:** roll back, flip the flag off, fail over, scale up, shed load. **Root cause can wait;** users cannot.
5. First external update: what is affected, that you are working on it, next update time.

## Communication cadence

Updates on a **fixed cadence** (for example every 30 minutes for SEV1) even if nothing changed. "No new information, next update at 14:30" is a useful update; silence is not.

## Exercise: update schedule

Write `cadence(sev)` returning update interval minutes: SEV1 → 30, SEV2 → 60, SEV3/SEV4 → `null` (no scheduled updates). Then write `schedule(sev, startMin, endMin)` returning an array of `"T+<m>"` strings for each update time strictly after `startMin` up to and including `endMin`, measured from `startMin` (for SEV3/4 return `[]`).

```js exercise id=update-cadence
function cadence(sev) {
  // TODO
  return null;
}
function schedule(sev, startMin, endMin) {
  // TODO
  return [];
}
console.log(schedule("SEV1", 0, 120).join(" "));
console.log(schedule("SEV2", 10, 200).join(" "));
console.log(schedule("SEV3", 0, 300).length);
```

```text expect id=update-cadence
T+30 T+60 T+90 T+120
T+60 T+120 T+180
0
```

```js solution id=update-cadence
function cadence(sev) {
  return { SEV1: 30, SEV2: 60 }[sev] ?? null;
}
function schedule(sev, startMin, endMin) {
  const c = cadence(sev);
  if (!c) return [];
  const out = [];
  for (let m = c; startMin + m <= endMin; m += c) out.push(`T+${m}`);
  return out;
}
console.log(schedule("SEV1", 0, 120).join(" "));
console.log(schedule("SEV2", 10, 200).join(" "));
console.log(schedule("SEV3", 0, 300).length);
```

## Interview check

**Q: Mitigate or find root cause first?**
> Mitigate first: roll back, disable the flag, fail over. Restore service, then investigate the root cause with the system stable. Root cause analysis during the outage prolongs user impact.

**Q: What does an incident commander do?**
> Coordinates the response: sets severity, assigns roles, decides on mitigations, keeps the timeline and communication cadence, and avoids debugging hands-on so someone holds the big picture.

**Q: How do you decide severity?**
> By user and business impact: how many users, which flows (core vs non-core), whether a workaround exists, data loss or security. Declare higher when uncertain and downgrade later.

**Q: Why update stakeholders when nothing has changed?**
> Predictable updates build trust and stop people interrupting responders to ask. "No change, next update at 14:30" tells them the incident is being handled.

**Q: As a front-end lead, what are common front-end incident causes and fast mitigations?**
> Bad deploys (roll back the static assets/version), feature flags (disable), CDN or cache misconfiguration (purge, revert config), third-party scripts (block via tag manager or CSP), and API contract changes (roll back the API or ship a defensive client). Keep previous builds deployable for instant rollback.
