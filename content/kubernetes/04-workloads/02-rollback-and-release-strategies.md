---
title: Rollout history, rollback and release strategies
description: kubectl rollout commands, how undo really works (it re-applies an old template), change-cause, and blue/green and canary with plain Deployments vs Argo Rollouts.
minutes: 12
objectives:
  - Drive rollouts with kubectl rollout status/history/undo/pause/resume/restart
  - Explain that rollback creates a new revision from an old ReplicaSet's template
  - Compare rolling, blue/green and canary and how to implement each
  - Simulate revision history and undo
---

## Explain it like I'm 10

This lesson covers the commands for watching and undoing rollouts, how "undo" really works, and how to do blue-green and canary releases, either with plain Deployments or with a tool called Argo Rollouts.

Think of a recipe book where every version of the recipe is kept. "Undo" does not erase today's recipe; it copies an older recipe onto a new page and uses that. So your history grows by one page.

Tiny example: revision 3 of shop is broken. "kubectl rollout undo deployment/shop" re-applies revision 2's Pod template, which becomes revision 4. A canary with plain Deployments: run 9 Pods of v1 and 1 of v2 behind one Service, giving about 10 percent traffic to v2. Argo Rollouts can split exact percentages and run automatic analysis.

Words to know:
- **rollout status / history / undo / pause / resume**: commands to watch and control rollouts.
- **Revision**: a numbered version of a Deployment's Pod template.
- **change-cause**: an annotation recording why a revision was made.
- **Blue-green**: two full versions, switch traffic at once.
- **Canary**: a small share of traffic to the new version first.
- **Argo Rollouts**: a controller providing advanced rollout strategies.

## The commands

```bash
kubectl set image deploy/web web=registry.example.com/web:1.4.3   # (in GitOps you change Git instead)
kubectl rollout status deploy/web --timeout=5m    # exit non-zero on failure: use this in CI
kubectl rollout history deploy/web
kubectl rollout history deploy/web --revision=3
kubectl rollout undo deploy/web                   # back to the previous revision
kubectl rollout undo deploy/web --to-revision=2
kubectl rollout pause deploy/web                  # batch several template edits into one rollout
kubectl rollout resume deploy/web
kubectl rollout restart deploy/web                # sets a restartedAt annotation on the template -> new RS
```

Sample output:

```text
$ kubectl rollout history deploy/web
deployment.apps/web
REVISION  CHANGE-CAUSE
2         image 1.4.1
3         image 1.4.2
4         image 1.4.3
```

`CHANGE-CAUSE` comes from the `kubernetes.io/change-cause` annotation (the old `--record` flag is deprecated). Set it
in your pipeline.

## How undo works

Revisions are stored as the **old ReplicaSets** (scaled to 0), kept up to `revisionHistoryLimit`. `undo` copies the
chosen ReplicaSet's template back into the Deployment. That template already has a ReplicaSet, so it is scaled up
again and **gets a new, higher revision number**. The old number disappears from history.

**GitOps caveat:** with Argo CD or Flux, a `kubectl rollout undo` is drift. The controller reverts it on the next sync.
Roll back by reverting the Git commit.

```js run
function makeHistory() {
  const rs = []; let rev = 0;
  return {
    apply(image) {
      const existing = rs.find(r => r.image === image);
      if (existing) existing.rev = ++rev; else rs.push({ image, rev: ++rev });
    },
    undo(toRev) {
      const sorted = [...rs].sort((a, b) => b.rev - a.rev);
      const target = toRev ? rs.find(r => r.rev === toRev) : sorted[1];
      this.apply(target.image);
    },
    show() { return [...rs].sort((a, b) => a.rev - b.rev).map(r => `${r.rev}:${r.image}`).join(" "); },
  };
}
const h = makeHistory();
["1.4.1", "1.4.2", "1.4.3"].forEach(i => h.apply(i));
console.log(h.show());
h.undo();
console.log("after undo:", h.show());
```

## Release strategies

| Strategy | How with plain Kubernetes | Trade-off |
|---|---|---|
| **Rolling** | Deployment default | Two versions serve at once: APIs and schemas must be backward compatible |
| **Recreate** | `strategy: Recreate` | Downtime, never mixed versions |
| **Blue/green** | Two Deployments (`version: blue/green`). Switch the Service selector | Instant switch and rollback, double capacity during the switch |
| **Canary** | Two Deployments behind one Service (traffic split by replica ratio), or weighted routing with Gateway API `HTTPRoute` `backendRefs[].weight` or a mesh | Weight by replica count is coarse. Real canaries need weighted routing and metrics analysis |

**Argo Rollouts** (and Flagger) add a `Rollout` CRD with steps (`setWeight: 10`, `pause`, `analysis` against
Prometheus) and automatic abort. Harness has its own canary and blue/green steps doing the same against plain
Deployments.

## Exercise: undo to a specific revision

Using the same model, apply `2.0.0`, `2.1.0`, `2.2.0`, `2.3.0`, then `undo(2)`, then plain `undo()`. Print the history
after each undo. Implement `undo` and `show` (copy the logic, or improve it).

```js exercise id=rollout-undo
function makeHistory() {
  const rs = []; let rev = 0;
  return {
    apply(image) {
      const existing = rs.find(r => r.image === image);
      if (existing) existing.rev = ++rev; else rs.push({ image, rev: ++rev });
    },
    undo(toRev) { /* TODO */ },
    show() { /* TODO */ return ""; },
  };
}
const h = makeHistory();
["2.0.0", "2.1.0", "2.2.0", "2.3.0"].forEach(i => h.apply(i));
h.undo(2); console.log(h.show());
h.undo();  console.log(h.show());
```

```text expect id=rollout-undo
1:2.0.0 3:2.2.0 4:2.3.0 5:2.1.0
1:2.0.0 3:2.2.0 5:2.1.0 6:2.3.0
```

```js solution id=rollout-undo
function makeHistory() {
  const rs = []; let rev = 0;
  return {
    apply(image) {
      const existing = rs.find(r => r.image === image);
      if (existing) existing.rev = ++rev; else rs.push({ image, rev: ++rev });
    },
    undo(toRev) {
      const sorted = [...rs].sort((a, b) => b.rev - a.rev);
      const target = toRev ? rs.find(r => r.rev === toRev) : sorted[1];
      this.apply(target.image);
    },
    show() { return [...rs].sort((a, b) => a.rev - b.rev).map(r => `${r.rev}:${r.image}`).join(" "); },
  };
}
const h = makeHistory();
["2.0.0", "2.1.0", "2.2.0", "2.3.0"].forEach(i => h.apply(i));
h.undo(2); console.log(h.show());
h.undo();  console.log(h.show());
```

Notice the second `undo()` goes back to `2.3.0`. "Previous" means the previous **revision**, not the previous image
in your head. Interviewers like this trap.

## Interview check

**Q: What does `kubectl rollout undo` actually do?**
> It copies an older ReplicaSet's Pod template into the Deployment. That ReplicaSet is scaled up again and gets a new revision number. It is a forward rollout to old content.

**Q: You use Argo CD and someone runs `rollout undo` during an incident. What happens?**
> Argo CD detects drift and, with self-heal on, re-syncs to Git, re-deploying the bad version. The rollback must be a Git revert. Alternatively, pause sync for the app explicitly and document it.

**Q: How do you do blue/green without extra tooling?**
> Run two Deployments with different `version` labels and point the Service selector at one of them. Switch by patching the selector, and roll back by switching it back. You need capacity for both during the cut-over.

**Q: Why can a canary based on replica ratio be misleading?**
> Traffic share equals the Pod ratio only roughly. With 1 canary in 10 Pods you get about 10%, and you cannot do 1%. Sticky connections such as HTTP/2 and keep-alive skew it further. Weighted routing through Gateway API or a mesh, plus automated metric analysis, is the real thing.

**Q: How do you make every rollout traceable?**
> Set `kubernetes.io/change-cause`, or better, annotations with the git SHA and pipeline run. Use immutable image tags or digests. Gate the pipeline on `kubectl rollout status`.
