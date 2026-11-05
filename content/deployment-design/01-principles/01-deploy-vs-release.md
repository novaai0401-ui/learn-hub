---
title: Deploy is not release
description: What deployment design is, the difference between deploying code and releasing behaviour, and why blast radius is the central quantity.
minutes: 12
objectives:
  - Define deployment, release and rollout precisely
  - Compute blast radius from deployed and released fractions
  - Explain what this track adds to the CI/CD, Kubernetes and Docker tracks
---

## Explain it like I'm 10

Deployment design is planning how new versions of software get from a developer's laptop to real users safely. A key idea: deploying (putting new code on the servers) is not the same as releasing (letting users actually see the new behaviour).

Think of a school play. Setting up new scenery backstage is deploying: it is in the building, but the audience cannot see it. Opening the curtain is releasing. You can set up early, check everything, and open the curtain only when ready, or close it again quickly.

Tiny example: on Monday you deploy version 2 to all servers with the new checkout button switched off. On Wednesday you switch it on for 5 percent of users. If something breaks, only those 5 percent are affected: that is a small blast radius.

Words to know:
- **Deploy**: put a new version of code onto servers.
- **Release**: make new behaviour visible to users.
- **Rollout**: the process of moving traffic or users to the new version.
- **Blast radius**: how many users or systems a bad change can hurt.
- **Feature flag**: a switch in code that turns behaviour on or off without redeploying.

## Start from zero

A running service is a **version of code** plus **configuration** plus **data**, on some **infrastructure**, receiving **traffic**. Every change to production changes at least one of those five. Deployment design is the discipline of changing them while users keep working, and of being able to undo the change when you are wrong.

You will be wrong. So the design question is never "how do we avoid every failure?" but three smaller ones:

1. How **many** users can one bad change hurt? (blast radius)
2. How **fast** do we notice? (detection time)
3. How **fast** can we undo it? (recovery time)

Impact is roughly `users exposed x error severity x time until undone`. Every technique in this track shrinks one of those terms.

## Three words people blur

| Word | Meaning | Who controls it |
|---|---|---|
| **Deploy** | Put a new version on infrastructure. It may take no traffic at all | Engineering, via the pipeline |
| **Release** | Expose new behaviour to users | Product or engineering, via a flag or traffic rule |
| **Rollout** | The gradual progression of either one | Automation with gates |

Decoupling them is the most valuable idea here. If deploying merely places dormant code, you can deploy at 11:00 on a Tuesday with nobody noticing and release on the marketing date with a flag flip. A deploy becomes a non-event, and a release becomes reversible in seconds.

```js run
// Exposure is the product of two independent dials
const exposed = (users, deployed, released) => users * deployed * released;
console.log(exposed(100000, 1.0, 0));    // deployed everywhere, dark
console.log(exposed(100000, 1.0, 0.01)); // 1% release
console.log(exposed(100000, 0.05, 1));   // 5% canary without a flag
```

## How this track relates to the others

The **CI/CD** track teaches pipelines, Harness, Tekton and Argo CD. The **Kubernetes** track teaches the objects and how they behave. The **Docker** track teaches images. This track sits above them: *why* to choose one design over another, what to say when an interviewer attacks it, and the areas they do not cover (Terraform, multi-region, DR, SRE practice, compliance, cost). Where a mechanism is already taught there, this track names the lesson rather than repeating it.

## Exercise: blast radius

```js exercise id=blast
// Return how many users see the change (a whole number).
// deployedPct and releasedPct are percentages, 0 to 100.
function blastRadius(users, deployedPct, releasedPct) {
  return 0; // TODO
}
console.log(blastRadius(1000, 100, 5));
console.log(blastRadius(1000, 50, 10));
console.log(blastRadius(1000, 100, 0));
```

```text expect id=blast
50
50
0
```

```js solution id=blast
function blastRadius(users, deployedPct, releasedPct) {
  return Math.round(users * deployedPct / 100 * releasedPct / 100);
}
console.log(blastRadius(1000, 100, 5));
console.log(blastRadius(1000, 50, 10));
console.log(blastRadius(1000, 100, 0));
```

## Interview check

**Q: What is the difference between deploy and release?**
> Deploy installs a version on infrastructure; release exposes behaviour to users. Flags and traffic rules separate them, so deploys are routine and releases are business decisions that can be reversed quickly.

**Q: Why decouple them, if a flag adds complexity?**
> It shrinks the risky moment. The code path can be tested in production dark, exposed to 1%, and turned off without a redeploy. The cost is flag debt, which you pay down by removing flags after rollout.

**Q: What are the terms of deployment risk?**
> Users exposed, severity, and time to undo. Canaries reduce exposure, tests reduce likely severity, and observability plus fast rollback reduce time.

**Q: Can a deployment change nothing for users and still cause an outage?**
> Yes. New pods can exhaust a connection pool, a startup migration can lock a table, or a config change can break a dependency. Dark code still consumes resources and runs on startup.

**Q: What does a change to production include besides code?**
> Configuration, data and schema, infrastructure and traffic rules. Many large outages come from config, not code, so config needs the same progressive rollout.
