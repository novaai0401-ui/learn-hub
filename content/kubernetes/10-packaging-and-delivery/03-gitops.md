---
title: GitOps with Argo CD and Flux
description: GitOps principles, Argo CD Applications and sync policies, Flux's Kustomization and HelmRelease, drift detection, sync waves, environment promotion and where CI (Tekton/Harness) stops.
minutes: 14
objectives:
  - State the four GitOps principles
  - Configure an Argo CD Application with automated sync, prune and self-heal
  - Compare Argo CD and Flux
  - Design a promotion flow from CI to staging to prod
---

## Explain it like I'm 10

GitOps means Git holds the desired state of your cluster, and an agent in the cluster keeps pulling from Git and correcting anything that does not match. Argo CD and Flux are the main tools.

Think of a garden plan pinned to the shed and a gardener who checks the garden against it every few minutes. If a plant is missing, the gardener plants it; if a weed appears, it is removed. To change the garden, you change the plan.

Tiny example: CI (Tekton or Harness) builds image 1.9 and opens a PR changing the tag in the config repo. After merge, Argo CD sees Git says 1.9 while the cluster runs 1.8 and syncs. Someone edits replicas by hand to 10; Argo CD detects drift and, with self-heal on, sets it back to Git's value. Promotion to prod is another PR to the prod folder.

Words to know:
- **GitOps**: Git as source of truth, reconciled automatically.
- **OpenGitOps principles**: declarative, versioned, pulled, continuously reconciled.
- **Argo CD Application**: links a repo path to a cluster destination.
- **Sync policy / self-heal**: automatic syncing / reverting manual changes.
- **Flux Kustomization / HelmRelease**: Flux objects for Kustomize and Helm.
- **Drift**: cluster state differing from Git.
- **Sync wave**: ordering resources during a sync.

## Principles (OpenGitOps)

1. **Declarative:** the desired state is described declaratively.
2. **Versioned and immutable:** stored in Git, with history.
3. **Pulled automatically:** agents in the cluster pull the desired state. CI does not push with cluster credentials.
4. **Continuously reconciled:** agents detect and correct drift.

That is the Kubernetes reconcile loop applied one level up: **Git is the spec, the cluster is the status**.

## Argo CD

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata: { name: shop-web-prod, namespace: argocd }
spec:
  project: shop
  source:
    repoURL: https://git.example.com/platform/shop-deploy.git
    targetRevision: main
    path: web/overlays/prod          # Kustomize, Helm chart, or plain YAML
  destination: { server: https://kubernetes.default.svc, namespace: shop-prod }
  syncPolicy:
    automated: { prune: true, selfHeal: true }
    syncOptions: [CreateNamespace=true, ServerSideApply=true]
  ignoreDifferences:
    - group: apps
      kind: Deployment
      jsonPointers: [/spec/replicas]   # HPA owns replicas
```

* **Sync status** (Synced or OutOfSync) and **health** (Healthy, Progressing, Degraded) are separate.
* `prune` deletes resources removed from Git. `selfHeal` reverts manual changes.
* **Sync waves and hooks:** `argocd.argoproj.io/sync-wave: "-1"` orders resources, and `PreSync` hook Jobs run
  migrations.
* **ApplicationSet** generates Applications per cluster, environment or directory.
* **AppProject** restricts which repos, clusters, namespaces and kinds a team may deploy: multi-tenancy.

## Flux

Flux v2 is a set of controllers: `GitRepository`/`OCIRepository` (source), `Kustomization` (apply a path),
`HelmRelease` (Helm through helm-controller), and image automation controllers that commit tag bumps.
**Argo CD** has a strong UI, the Application abstraction and ApplicationSets. **Flux** is CLI and CRD-first, composes
natively with Kustomize and Helm, and has no central UI (UIs are add-ons). Both are CNCF graduated.

## CI vs CD with GitOps

```text
 Tekton / Harness CI: test -> build image -> scan -> sign -> push registry/web@sha256:...
                      -> commit "web: 1.4.3" to deploy repo (staging overlay)   <- CI's last step
 Argo CD (staging):   detects commit -> sync -> health checks
 promotion:           PR bumping prod overlay (human approval, or automated after checks)
 Argo CD (prod):      sync; rollback = git revert
```

Harness also has a native GitOps module built on Argo CD. OpenShift ships Argo CD as **OpenShift GitOps** and Tekton as
**OpenShift Pipelines**, both covered in the [OpenShift track](/learn/openshift/07-pipelines-and-gitops/03-triggers-and-gitops).

## Simulation: drift detection

**Simplification:** compares flat field maps only. Argo diffs normalised live vs desired manifests, respecting
`ignoreDifferences` and managed fields.

```js run
function diff(desired, live, ignore = []) {
  const out = [];
  for (const k of new Set([...Object.keys(desired), ...Object.keys(live)])) {
    if (ignore.includes(k)) continue;
    if (JSON.stringify(desired[k]) !== JSON.stringify(live[k])) out.push(`${k}: git=${JSON.stringify(desired[k])} live=${JSON.stringify(live[k])}`);
  }
  return out;
}
const git = { image: "web:1.4.3", replicas: 3, "env.LOG_LEVEL": "info" };
const live = { image: "web:1.4.3", replicas: 7, "env.LOG_LEVEL": "debug" };   // HPA scaled, someone kubectl-edited
const d = diff(git, live, ["replicas"]);
console.log(d.length ? "OutOfSync" : "Synced", d);
console.log(d.length ? "selfHeal: re-apply git state" : "nothing to do");
```

## Exercise: sync order

Argo CD applies resources by **sync wave** (lower first; default 0), and within a wave by kind order (Namespace,
then CRDs, ServiceAccounts, ConfigMaps/Secrets, Services, Deployments...), then by name. `PreSync` hooks run before
everything. Sort the resources and print them.

```js exercise id=sync-waves
const kindOrder = ["Namespace", "CustomResourceDefinition", "ServiceAccount", "Secret", "ConfigMap", "Service", "Deployment", "HTTPRoute"];
const resources = [
  { kind: "Deployment", name: "web", wave: 0 },
  { kind: "Job", name: "db-migrate", hook: "PreSync" },
  { kind: "ConfigMap", name: "web-config", wave: 0 },
  { kind: "HTTPRoute", name: "web", wave: 1 },
  { kind: "Namespace", name: "shop-prod", wave: -1 },
  { kind: "Service", name: "web", wave: 0 },
  { kind: "Secret", name: "db-creds", wave: 0 },
];
function syncOrder(rs) {
  // TODO
  return rs;
}
syncOrder(resources).forEach(r => console.log(`${r.hook ?? "wave " + r.wave}  ${r.kind}/${r.name}`));
```

```text expect id=sync-waves
PreSync  Job/db-migrate
wave -1  Namespace/shop-prod
wave 0  Secret/db-creds
wave 0  ConfigMap/web-config
wave 0  Service/web
wave 0  Deployment/web
wave 1  HTTPRoute/web
```

```js solution id=sync-waves
const kindOrder = ["Namespace", "CustomResourceDefinition", "ServiceAccount", "Secret", "ConfigMap", "Service", "Deployment", "HTTPRoute"];
const resources = [
  { kind: "Deployment", name: "web", wave: 0 },
  { kind: "Job", name: "db-migrate", hook: "PreSync" },
  { kind: "ConfigMap", name: "web-config", wave: 0 },
  { kind: "HTTPRoute", name: "web", wave: 1 },
  { kind: "Namespace", name: "shop-prod", wave: -1 },
  { kind: "Service", name: "web", wave: 0 },
  { kind: "Secret", name: "db-creds", wave: 0 },
];
function syncOrder(rs) {
  const phase = r => (r.hook === "PreSync" ? 0 : 1);
  const kind = r => { const i = kindOrder.indexOf(r.kind); return i === -1 ? kindOrder.length : i; };
  return [...rs].sort((a, b) => phase(a) - phase(b) || (a.wave ?? 0) - (b.wave ?? 0) || kind(a) - kind(b) || a.name.localeCompare(b.name));
}
syncOrder(resources).forEach(r => console.log(`${r.hook ?? "wave " + r.wave}  ${r.kind}/${r.name}`));
```

## Interview check

**Q: What is GitOps, in one sentence?**
> Desired state declared in Git, pulled and continuously reconciled by an agent in the cluster, so Git history is your deploy history and rollback is `git revert`.

**Q: Why pull instead of having CI run `kubectl apply`?**
> CI no longer holds cluster-admin credentials. Drift is detected and corrected continuously. Deploys are auditable through Git and PR approvals. The same mechanism also works for clusters CI cannot reach.

**Q: Argo CD shows OutOfSync on `replicas` all the time. Fix?**
> The HPA owns replicas. Remove `replicas` from the manifests, or add `ignoreDifferences` on `/spec/replicas`, and preferably use server-side apply so field ownership is respected.

**Q: How do you run DB migrations in a GitOps flow?**
> As a `PreSync` hook Job (Argo CD) or a Helm pre-upgrade hook, idempotent and backward compatible, or ordered with sync waves before the Deployment.

**Q: How do you promote from staging to prod?**
> Separate overlays or values per environment, in one repo or several. CI commits the new digest to staging. After checks, a PR, automated or approved, bumps prod. Never rebuild for prod: promote the same digest.
