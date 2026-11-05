---
title: What CI/CD is and why it exists
description: Continuous integration, continuous delivery and continuous deployment, the problems they solve, prerequisites and how this track is organised.
minutes: 12
objectives:
  - Distinguish continuous integration, continuous delivery and continuous deployment
  - Explain the feedback-loop and batch-size arguments for CI/CD
  - Know the prerequisites and the layout of this track
---

## Explain it like I'm 10

CI/CD is a set of habits and robot helpers that take code from a developer to users quickly and safely. Continuous integration means everyone merges small changes often and a machine tests each one. Continuous delivery means every passing change is ready to release at the push of a button. Continuous deployment means it goes out automatically, with no button.

Think of a bakery. Integration is every baker adding their ingredient to the shared dough many times a day, with a taster checking each time. Delivery is having loaves boxed and ready by the door. Deployment is a conveyor belt that carries each good loaf straight onto the shop shelf.

Tiny example: Lena pushes a 20-line change at 10:00. By 10:08 tests have passed and the build is stored. With delivery, a lead clicks "release" at 11:00. With deployment, it is live at 10:15 without anyone clicking.

Words to know:
- **Continuous integration (CI)**: merging and testing small changes frequently.
- **Continuous delivery**: always keeping a releasable build, released by a human decision.
- **Continuous deployment**: releasing every passing change automatically.
- **Pipeline**: the automated series of steps from commit to production.
- **Batch size**: how much change goes out at once.
- **Feedback loop**: how quickly you learn whether a change works.

## The three terms interviewers deliberately mix up

| Term | What is automated | Who decides to release |
|---|---|---|
| **Continuous integration (CI)** | Every change is merged to a shared mainline at least daily, then built and tested automatically | Nobody releases; CI is about integration |
| **Continuous delivery** | Every change that passes the pipeline produces a **releasable** artifact deployed to a production-like environment | A human (or a business rule) presses the button for production |
| **Continuous deployment** | Every change that passes the pipeline goes to production with no manual gate | The pipeline |

The common wrong answer is "CI is building, CD is deploying". CI is a **practice** (integrate often, keep mainline green); running a build server on a long-lived feature branch is not CI.

## Why it exists: batch size and feedback

Integration pain grows faster than linearly with the size of the batch: two branches diverging for a month conflict in many more places than thirty one-day branches. Small batches also make failures cheap to diagnose: if a deploy contains one change and the error rate rises, you know which change.

```text
 commit -> build -> unit tests -> package -> integration -> deploy dev -> e2e -> deploy prod
   |<-------- CI: minutes, every commit -------->|<---- CD: promote the same artifact ---->|
```

The rule of thumb used in the DORA research: elite teams deploy on demand (many times a day) **and** have low change failure rates. Speed and stability are not a trade-off when batches are small.

## Simulation: why batch size matters

A crude model: each change has an independent 5% chance of introducing a defect. A release fails if any of its changes is defective, and diagnosing a failed release costs time proportional to the number of changes in it.

```js run
const p = 0.05; // chance one change is defective (simplification: independent)
for (const batch of [1, 5, 20, 50]) {
  const failProb = 1 - Math.pow(1 - p, batch);
  const suspects = batch; // changes you must bisect when it fails
  console.log(`batch=${String(batch).padStart(2)} releaseFails=${(failProb * 100).toFixed(1)}% suspectsPerFailure=${suspects}`);
}
```

The model ignores interaction bugs (which make big batches even worse), but it shows the shape: a 50-change release fails more often than not, and each failure has 50 suspects.

## Prerequisites

- Git (branches, merges, rebase), basic shell.
- Containers and Kubernetes objects (Deployment, Service, Ingress/Route). The Kubernetes and OpenShift tracks cover these.
- One application stack: this track uses a **Next.js** front end and a **Spring Boot** service as running examples.

## How this track is organised

| Modules | Theme |
|---|---|
| 01-04 | Tool-neutral principles: pipelines, branching, versioning, artifacts, testing, deployment strategies |
| 05-07 | Harness in depth, ending with complete pipeline YAML |
| 08-09 | Tekton and GitOps with Argo CD |
| 10-11 | Monorepos, micro-frontends, supply chain security, DORA |
| 12 | Interview prep |

Real tools cannot run in your browser, so YAML and CLI output appear in static blocks and every runnable cell is a **JavaScript simulation of the mechanism**, with its simplifications stated.

## Exercise: classify the process

Write `classify(p)` returning `"continuous deployment"`, `"continuous delivery"`, `"continuous integration"` or `"none"`. Rules: CI requires `mergesToMainPerDay >= 1` and `autoTests`. Delivery additionally requires `releasableArtifactEveryCommit`. Deployment additionally requires `manualProdGate === false`.

```js exercise id=classify-cd
function classify(p) {
  // TODO
  return "none";
}
const cases = [
  { mergesToMainPerDay: 0.2, autoTests: true, releasableArtifactEveryCommit: true, manualProdGate: false },
  { mergesToMainPerDay: 3, autoTests: true, releasableArtifactEveryCommit: false, manualProdGate: true },
  { mergesToMainPerDay: 3, autoTests: true, releasableArtifactEveryCommit: true, manualProdGate: true },
  { mergesToMainPerDay: 3, autoTests: true, releasableArtifactEveryCommit: true, manualProdGate: false },
];
cases.forEach(c => console.log(classify(c)));
```

```text expect id=classify-cd
none
continuous integration
continuous delivery
continuous deployment
```

```js solution id=classify-cd
function classify(p) {
  if (!(p.mergesToMainPerDay >= 1 && p.autoTests)) return "none";
  if (!p.releasableArtifactEveryCommit) return "continuous integration";
  return p.manualProdGate === false ? "continuous deployment" : "continuous delivery";
}
const cases = [
  { mergesToMainPerDay: 0.2, autoTests: true, releasableArtifactEveryCommit: true, manualProdGate: false },
  { mergesToMainPerDay: 3, autoTests: true, releasableArtifactEveryCommit: false, manualProdGate: true },
  { mergesToMainPerDay: 3, autoTests: true, releasableArtifactEveryCommit: true, manualProdGate: true },
  { mergesToMainPerDay: 3, autoTests: true, releasableArtifactEveryCommit: true, manualProdGate: false },
];
cases.forEach(c => console.log(classify(c)));
```

## Interview check

**Q: Continuous delivery vs continuous deployment?**
> Both keep every passing commit releasable. Delivery keeps a decision (manual approval or business schedule) before production; deployment removes it so every green commit ships automatically.

**Q: Your team runs Jenkins builds on month-long feature branches. Is that CI?**
> No. CI means integrating into mainline frequently. A build server on isolated branches only tells you the branch compiles alone; integration risk accumulates until merge day.

**Q: Why do small batches improve stability, not just speed?**
> Fewer changes per release means a lower chance any release contains a defect, a smaller set of suspects when it fails, and faster rollback or fix-forward. DORA data shows top performers are better on both throughput and stability.

**Q: What is the minimum you need before continuous deployment is safe?**
> Trustworthy automated tests, observability with alerting on the deploy, automated rollback or fast fix-forward, progressive delivery (canary or flags) and a culture where a red mainline is fixed immediately.

**Q: Does CI/CD require microservices or Kubernetes?**
> No. It is a practice; a monolith on VMs can be continuously delivered. Containers and Kubernetes just make immutable artifacts and progressive rollouts easier.
