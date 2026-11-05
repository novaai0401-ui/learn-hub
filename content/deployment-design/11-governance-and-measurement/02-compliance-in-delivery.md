---
title: Compliance in the deployment path
description: SOC 2, PCI DSS, ISO 27001, HIPAA, GDPR and DPDP as pipeline controls, separation of duties, and evidence.
minutes: 11
objectives:
  - Map controls to pipeline features
  - Implement a separation-of-duties check
  - Explain policy as code
---

## Explain it like I'm 10

Compliance means following laws and industry rules, like those about protecting card payments or personal data. In delivery, many of these rules become checks built into the pipeline, which also produce records proving you followed them.

Think of a school trip. Rules say a parent must sign a permission slip and two adults must check the bus. Instead of trusting memory, the school uses a checklist that cannot be skipped and files every signed slip, so if an inspector asks, the proof is ready.

Tiny example: separation of duties: the person who writes a change cannot be the one who approves it. The pipeline requires an approval from someone else, records who approved and when, and stores the test results. That record is the audit evidence.

Words to know:
- **Compliance**: meeting legal and industry rules.
- **SOC 2 / ISO 27001**: security control standards for organisations.
- **PCI DSS**: rules for handling card payments.
- **HIPAA**: US rules for health information.
- **GDPR / DPDP**: EU and Indian personal data protection laws.
- **Separation of duties**: different people author and approve changes.
- **Audit evidence**: records proving controls were followed.

Auditors want evidence that change is controlled. They rarely demand a manual board. A pipeline provides stronger evidence than a meeting.

| Framework | Scope | Deployment impact |
|---|---|---|
| SOC 2 | Service organisation controls | Change evidence. Type I tests design at a date; Type II tests operation over a period, so every change must leave evidence |
| ISO 27001 | Security management system | Documented controls |
| PCI DSS (v4.0.1) | Card data | Segmentation, change control, separated pre-production and production roles |
| HIPAA | US health data | Access, audit, encryption |
| GDPR / India DPDP | Personal data | Residency, retention, and breach notification (72 h to the authority under GDPR). DPDP Rules were notified in November 2025 with a phased start, so check current dates |

**Separation of duties**: the author does not approve their own change. Enforce it with branch protection and required review, so no separate release team is needed. Keep immutable logs of who, what, when. **Policy as code** (OPA, Kyverno, Sentinel) makes rules testable. See the CI/CD track (`11-supply-chain-and-metrics/02-scanning-and-policy-as-code`).

Break-glass access: time-boxed, logged and reviewed afterwards.

This lesson is engineering orientation, not legal advice.

```js run
const evidence = ["PR review", "pipeline logs", "signed artifact", "deploy record"];
console.log(evidence.join(" -> "));
```

## Exercise: separation of duties

```js exercise id=sod
// Return ids of changes lacking an approver who is not the author, sorted.
function violations(changes) {
  return []; // TODO
}
console.log(violations([
  { id: "c3", author: "a", approvers: ["a"] },
  { id: "c1", author: "a", approvers: ["b"] },
  { id: "c2", author: "b", approvers: [] },
]).join(","));
```

```text expect id=sod
c2,c3
```

```js solution id=sod
function violations(changes) {
  return changes.filter(c => !c.approvers.some(a => a !== c.author)).map(c => c.id).sort();
}
console.log(violations([
  { id: "c3", author: "a", approvers: ["a"] },
  { id: "c1", author: "a", approvers: ["b"] },
  { id: "c2", author: "b", approvers: [] },
]).join(","));
```

## Exercise: evidence completeness

```js exercise id=evid
// Each deploy needs review, tests, artifactDigest and approver. Return "id:missing,missing" lines
// for incomplete deploys, in the order given; print "complete" if none.
const NEED = ["review", "tests", "artifactDigest", "approver"];
function audit(deploys) {
  return []; // TODO
}
const lines = audit([
  { id: "d1", review: 1, tests: 1, artifactDigest: "x", approver: "b" },
  { id: "d2", review: 1, artifactDigest: "x" },
]);
console.log(lines.join("\n") || "complete");
```

```text expect id=evid
d2:tests,approver
```

```js solution id=evid
const NEED = ["review", "tests", "artifactDigest", "approver"];
function audit(deploys) {
  return deploys.map(d => [d.id, NEED.filter(k => !d[k])]).filter(x => x[1].length).map(([i, m]) => `${i}:${m.join(",")}`);
}
const lines = audit([
  { id: "d1", review: 1, tests: 1, artifactDigest: "x", approver: "b" },
  { id: "d2", review: 1, artifactDigest: "x" },
]);
console.log(lines.join("\n") || "complete");
```

## Interview check

**Q: How do you reconcile continuous deployment with SOC 2?**
> SOC 2 does not prescribe a change board: you define the control and prove it operated. Mandatory peer review, required checks and an immutable log produce evidence for every change, which suits a Type II period well. Agree the wording with auditors first, and cover emergency changes.

**Q: What is separation of duties in a small team?**
> A second person approves in code review; the automation deploys.

**Q: What is break-glass?**
> An emergency access path that is time-limited, audited and reviewed.

**Q: How does data residency affect multi-region?**
> Personal data may need to stay in a jurisdiction, so partition by home region, and check your backups and logs too.

**Q: How do you reduce PCI scope?**
> Isolate card handling in few services, or tokenise via a provider, so most deployments are out of scope.
