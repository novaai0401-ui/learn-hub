---
title: GitOps as a design choice
description: The four OpenGitOps principles, push vs pull, and a reconcile loop you can run, with where GitOps hurts.
minutes: 12
objectives:
  - State the four principles
  - Compare push and pull deployment on security and drift
  - Implement a reconcile plan
---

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
