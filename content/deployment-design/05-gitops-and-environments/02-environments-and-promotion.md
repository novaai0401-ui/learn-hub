---
title: Environments and promotion
description: How many environments you need, parity, ephemeral previews, and gated promotion.
minutes: 12
objectives:
  - Justify an environment set
  - Implement promotion gates
  - Discuss testing in production honestly
---

## Explain it like I'm 10

An environment is a separate place where your app runs, such as development, staging and production. Promotion is moving a tested version from one environment to the next, usually with checks or approvals in between.

Think of a school play. First you rehearse in a classroom (dev), then a dress rehearsal on the real stage (staging), then the actual show with parents (production). The closer the dress rehearsal is to the real show, the fewer surprises.

Tiny example: every pull request gets its own short-lived preview environment that is deleted when the PR merges. After merging, version 1.8 deploys to staging, automated tests pass, a lead clicks approve, and the same 1.8 goes to production.

Words to know:
- **Environment**: an isolated copy of the system, like staging or production.
- **Parity**: how similar environments are to each other.
- **Ephemeral preview**: a temporary environment for one change.
- **Promotion**: moving the same version to the next environment.
- **Gate**: a check or approval required before promotion.
- **Staging**: the final pre-production environment.

Each environment costs money and needs upkeep. It should exist only to produce evidence that another cannot. A common set is **preview per pull request**, **staging**, **production**. Long-lived `dev`, `qa`, `uat` chains produce queues, not safety, and they drift apart.

**Parity** (twelve-factor) means same backing services, same deploy path, same artifact, and a small time gap. Scale can differ; architecture should not. Since staging never fully matches production traffic and data, production progressive delivery is your final test.

**Ephemeral environments** spin up per PR and tear down on merge. They eliminate contention, at the cost of seed data and dependencies.

**Promotion** moves a digest forward only with evidence. Common layout: Kustomize overlays per environment, with a PR changing the digest in `overlays/prod` (Kubernetes track, `10-packaging-and-delivery/02-kustomize`). Approvals are for risk, not ceremony; automated gates give better evidence.

Test data: never copy raw production PII to lower environments. Mask or synthesise.

```js run
const envs = ["preview", "staging", "prod"];
envs.forEach((e, i) => console.log(`${i}: ${e}${i ? " <- promoted from " + envs[i - 1] : ""}`));
```

## Exercise: promotion gate

```js exercise id=promote
// Return "promote" or "blocked: a,b" with failing gate names in the order listed.
// Gates: tests (r.tests), scan (r.criticalCves === 0),
// soak (r.soakMin >= minSoak), approval (only if target is "prod": r.approved).
function gate(r, target, minSoak) {
  return ""; // TODO
}
const r = { tests: true, criticalCves: 0, soakMin: 60, approved: true };
console.log(gate(r, "prod", 30));
console.log(gate({ ...r, criticalCves: 2, approved: false }, "prod", 30));
console.log(gate({ ...r, approved: false }, "staging", 30));
console.log(gate({ ...r, soakMin: 5 }, "staging", 30));
```

```text expect id=promote
promote
blocked: scan,approval
promote
blocked: soak
```

```js solution id=promote
function gate(r, target, minSoak) {
  const fail = [];
  if (!r.tests) fail.push("tests");
  if (r.criticalCves !== 0) fail.push("scan");
  if (r.soakMin < minSoak) fail.push("soak");
  if (target === "prod" && !r.approved) fail.push("approval");
  return fail.length ? `blocked: ${fail.join(",")}` : "promote";
}
const r = { tests: true, criticalCves: 0, soakMin: 60, approved: true };
console.log(gate(r, "prod", 30));
console.log(gate({ ...r, criticalCves: 2, approved: false }, "prod", 30));
console.log(gate({ ...r, approved: false }, "staging", 30));
console.log(gate({ ...r, soakMin: 5 }, "staging", 30));
```

## Interview check

**Q: How many environments do you need?**
> As few as produce distinct evidence: usually previews, staging and production. Justify each extra one.

**Q: Why does staging pass but production fail?**
> Data volume and shape, traffic patterns, config, and dependencies differ. That is why you use progressive delivery in production.

**Q: One Git branch per environment?**
> Avoid it: branches drift and merges conflict. Use one branch with per-environment directories.

**Q: What is a soak?**
> Time at a stage under real traffic to expose slow failures such as leaks.

**Q: Can you test with production data?**
> Only masked or synthetic in lower environments, because PII laws and least privilege apply.
