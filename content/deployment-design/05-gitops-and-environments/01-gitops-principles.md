---
title: GitOps as a design choice
description: The four OpenGitOps principles, push vs pull, and a reconcile loop you can run, with where GitOps hurts.
minutes: 12
objectives:
  - State the four principles
  - Compare push and pull deployment on security and drift
  - Implement a reconcile plan
---

## Explain it like I'm 10

GitOps means the desired state of your systems is written down in a Git repository, and a program keeps checking the real systems and fixing them to match. To change production, you change Git.

Think of a recipe card stuck on the fridge and a helper who checks the kitchen every few minutes. If the card says "3 apples in the bowl" and the helper sees 2, they add one. If someone sneaks one out, the helper puts it back. To change the bowl, you change the card, and everyone can see who changed it and when.

Tiny example: Git says "shop: 4 copies, version 1.3". The cluster runs 3 copies of 1.2. The reconcile loop notices the difference and updates the cluster to 4 copies of 1.3.

Where the picture stops working: secrets and urgent manual fixes do not fit neatly in Git, and a slow loop can delay emergency changes.

Words to know:
- **Desired state**: how things should be, as declared in Git.
- **Actual state**: how things really are right now.
- **Reconcile loop**: compare desired and actual, then fix the difference.
- **Push model**: a pipeline pushes changes into the cluster.
- **Pull model**: an agent inside the cluster pulls from Git.
- **OpenGitOps principles**: declarative, versioned, pulled automatically, continuously reconciled.
- **Drift**: actual state wandering away from desired state.

**OpenGitOps** defines four principles: desired state is **declarative**, **versioned and immutable**, **pulled automatically**, and **continuously reconciled**. The principles say "source", not Git: an OCI registry can hold the desired state too. Argo CD and Flux are the common agents. The practical detail is in the CI/CD track (module 9) and the Kubernetes track (`10-packaging-and-delivery/03-gitops`).

| | Push (pipeline runs `kubectl`) | Pull (agent in cluster) |
|---|---|---|
| Credentials | CI holds cluster keys | Cluster holds read access to Git |
| Drift | Unnoticed | Detected, optionally corrected |
| Audit | Pipeline logs | Git history |
| Disaster recovery | Re-run pipelines | Point agent at the repo |
| Weakness | Many secrets in CI | Secrets need extra tooling; ordering is awkward |

GitOps does not solve: secrets in Git (use references), imperative steps like migrations (sync hooks or waves), and repository sprawl. A rule: keep app source and environment config in separate repos or paths, so a config commit does not re-trigger CI.

```js run
const desired = { web: "v2" }, live = { web: "v1" };
for (const k in desired) if (live[k] !== desired[k]) console.log(`sync ${k}: ${live[k]} -> ${desired[k]}`);
```

## Exercise: reconcile plan

```js exercise id=rec
// Return sorted strings: "create a", "update b", "delete c".
// prune=false keeps extra live objects (no delete).
function plan(desired, live, prune) {
  return []; // TODO
}
console.log(plan({ a: 1, b: 2 }, { b: 1, c: 1 }, true).join("; "));
console.log(plan({ a: 1, b: 2 }, { b: 1, c: 1 }, false).join("; "));
```

```text expect id=rec
create a; delete c; update b
create a; update b
```

```js solution id=rec
function plan(desired, live, prune) {
  const out = [];
  for (const k in desired) {
    if (!(k in live)) out.push(`create ${k}`);
    else if (live[k] !== desired[k]) out.push(`update ${k}`);
  }
  if (prune) for (const k in live) if (!(k in desired)) out.push(`delete ${k}`);
  return out.sort();
}
console.log(plan({ a: 1, b: 2 }, { b: 1, c: 1 }, true).join("; "));
console.log(plan({ a: 1, b: 2 }, { b: 1, c: 1 }, false).join("; "));
```

## Interview check

**Q: Why is pull more secure than push?**
> The cluster reaches out, so no external system holds admin credentials to all clusters. A compromised CI cannot directly change production, although anyone with write access to the config repo still can, so branch protection on that repo is part of the security model.

**Q: Someone ran `kubectl edit`. What happens?**
> With self-heal, it reverts; without it, the app shows OutOfSync. Either way the change belongs in Git.

**Q: How do you do emergencies with GitOps?**
> A fast `git revert` with a pre-approved path. If you must disable auto-sync for a manual fix, record it and restore after.

**Q: What are GitOps's limits?**
> Ordering across systems, non-Kubernetes resources, secret handling, and large-scale repo structure.

**Q: How does GitOps relate to progressive delivery?**
> Git declares the target and Argo Rollouts or Flagger performs the gradual change. Git is not updated for every traffic step.
