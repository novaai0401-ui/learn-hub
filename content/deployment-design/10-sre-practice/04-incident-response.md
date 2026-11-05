---
title: Incident response
description: Severity, roles, the mitigation loop and communications.
minutes: 12
objectives:
  - Classify severity
  - Name incident roles
  - Measure detection and mitigation time
---

## Explain it like I'm 10

Incident response is how a team handles a live outage: how serious it is, who does which job, how to stop the harm fast, and how to keep everyone informed.

Think of a fire drill. Someone is in charge and gives directions, someone handles the phone to parents, someone checks the rooms. Nobody tries to find out why the fire started until everyone is safe. First put the fire out, then investigate.

Tiny example: checkout errors jump to 20 percent after a deploy at 14:02. It is declared severity 1. The incident commander assigns one person to investigate and one to post updates every 15 minutes. The fastest mitigation is rolling back the deploy; errors drop at 14:11. Root cause analysis happens later.

Words to know:
- **Incident**: an unplanned problem affecting users.
- **Severity (SEV)**: a level saying how bad an incident is.
- **Incident commander**: the person coordinating the response.
- **Mitigation**: an action that reduces user harm, even before the cause is known.
- **Communications lead**: the person updating stakeholders.
- **Status page**: a public page showing service health.

An incident needs **structure**, because stress makes smart people chaotic. The Incident Command System, as adopted by Google, separates:

- **Incident Commander**: coordinates and decides; does not debug.
- **Ops lead**: makes changes.
- **Comms lead**: updates stakeholders and status pages.
- **Scribe**: keeps the timeline.

The loop: detect, declare, triage, **mitigate**, verify, resolve, learn. First ask, "What changed?" Correlate with deploy markers on dashboards, and freeze other deploys so changes do not confuse the picture. Declare early; downgrading is cheap.

Severity example: SEV1 major user-facing outage or data loss; SEV2 significant degradation; SEV3 minor, limited impact. Organisations define their own.

Good mitigations are general and ready before you know the cause: roll back, drain a region, add capacity, disable a feature, shed load. The Google shorthand for the structure is the three Cs: **coordinate, communicate, control**. For long incidents, hand over the IC role explicitly, with a stated summary and a confirmation, and rotate people before they tire.

Updates should be regular and honest: what is known, impact, next update time. Avoid guessing at causes.

```js run
const t = { start: 0, detected: 7, mitigated: 31 };
console.log("detect", t.detected - t.start, "mitigate after detect", t.mitigated - t.detected, "TTM from start", t.mitigated - t.start);
```

## Exercise: severity

```js exercise id=sev
// dataLoss or percent >= 50 -> "SEV1"; percent >= 10 -> "SEV2"; else "SEV3".
function sev(percent, dataLoss) {
  return ""; // TODO
}
console.log(sev(60, false), sev(1, true), sev(10, false), sev(2, false));
```

```text expect id=sev
SEV1 SEV1 SEV2 SEV3
```

```js solution id=sev
function sev(percent, dataLoss) {
  if (dataLoss || percent >= 50) return "SEV1";
  return percent >= 10 ? "SEV2" : "SEV3";
}
console.log(sev(60, false), sev(1, true), sev(10, false), sev(2, false));
```

## Exercise: role check

```js exercise id=roles
// roles: { ic, ops, comms }. Return "missing:<role>" for the first absent of ic, ops, comms;
// "conflict:<person>" if the IC is also ops; else "ok".
function check(roles) {
  return ""; // TODO
}
console.log(check({ ic: "a", ops: "b" }));
console.log(check({ ic: "a", ops: "a", comms: "b" }));
console.log(check({ ic: "a", ops: "b", comms: "a" }));
```

```text expect id=roles
missing:comms
conflict:a
ok
```

```js solution id=roles
function check(roles) {
  for (const r of ["ic", "ops", "comms"]) if (!roles[r]) return `missing:${r}`;
  return roles.ic === roles.ops ? `conflict:${roles.ic}` : "ok";
}
console.log(check({ ic: "a", ops: "b" }));
console.log(check({ ic: "a", ops: "a", comms: "b" }));
console.log(check({ ic: "a", ops: "b", comms: "a" }));
```

## Interview check

**Q: First five minutes of a production incident?**
> Confirm impact, declare and assign an IC, check recent changes, mitigate the most likely cause, and start communications.

**Q: Why must the IC not debug?**
> Coordination needs a wide view, and hands-on work narrows it. An IC in a debugger stops noticing that comms is silent or two people are changing the same system. In a small incident one person may hold the role until a second arrives, and the first thing they then do is hand over one hat.

**Q: Mitigate or find the root cause first?**
> Mitigate. Keep evidence, but user pain comes first.

**Q: How do you handle a large incident with many responders?**
> Delegate workstreams with leads, one command channel, and scheduled check-ins.

**Q: What should deployment systems do during incidents?**
> Freeze unrelated rollouts, expose what changed when, and offer one-click rollback.
