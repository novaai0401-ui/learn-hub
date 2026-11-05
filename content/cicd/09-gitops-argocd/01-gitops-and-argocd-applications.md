---
title: GitOps principles and Argo CD Applications
description: The four OpenGitOps principles, pull vs push delivery, Argo CD architecture, the Application resource, repo layouts and how CI hands off to CD.
minutes: 15
objectives:
  - State the OpenGitOps principles and contrast pull-based with push-based delivery
  - Write an Argo CD Application with automated sync options
  - Choose a config repository layout and the CI to GitOps hand-off
---

## Explain it like I'm 10

GitOps means the wanted state of your clusters lives in Git, and a tool inside the cluster keeps pulling from Git and fixing anything that does not match. Argo CD is the most popular such tool. CI builds images; Argo CD deploys them.

Think of a gardener with a garden plan pinned on the shed. Every few minutes the gardener compares the real garden with the plan and plants or removes things to match. To change the garden, you do not dig yourself; you change the plan, and the gardener follows.

Tiny example: an Application says "take folder apps/shop/prod from the config repo and apply it to namespace shop". CI builds image 1.9 and opens a PR changing the tag in that folder. After merge, Argo CD sees Git says 1.9 while the cluster runs 1.8: OutOfSync. It syncs, and the status turns Synced and Healthy.

Words to know:
- **GitOps**: Git as the source of truth, reconciled automatically.
- **Pull vs push delivery**: the cluster fetches changes / a pipeline pushes them in.
- **Argo CD**: a GitOps controller for Kubernetes.
- **Application**: an Argo CD object linking a repo path to a destination.
- **Sync**: making the cluster match Git.
- **OutOfSync / Synced**: differs from Git / matches Git.
- **Config repo**: the Git repo holding deployment manifests.

## Principles

OpenGitOps (CNCF) defines four principles:

1. **Declarative** - the desired state is expressed declaratively.
2. **Versioned and immutable** - stored in a system that keeps full history (Git).
3. **Pulled automatically** - agents pull the desired state from the source.
4. **Continuously reconciled** - agents observe actual state and act to converge it.

| | Push (pipeline runs `kubectl`/`helm`) | Pull (GitOps agent in cluster) |
|---|---|---|
| Cluster credentials | In CI | Stay in the cluster |
| Drift | Undetected until next deploy | Detected continuously, optionally auto-healed |
| Audit | Pipeline logs | Git history |
| Rollback | Re-run old pipeline | `git revert` |
| Progressive delivery | Pipeline steps | Needs Argo Rollouts / Flagger |

## Argo CD architecture

```text
             +------------------- argocd namespace --------------------+
 Git repo -->| repo-server (renders Helm/Kustomize/plain/plugins)        |
             | application-controller (diff + sync, health, reconcile)   |--> target clusters
 UI/CLI   -->| argocd-server (API, UI, SSO via Dex/OIDC, RBAC)           |
             | redis (cache), applicationset-controller, notifications   |
             +-----------------------------------------------------------+
```

Default reconciliation polls Git every 3 minutes (`timeout.reconciliation` 180s); configure webhooks from Git for faster sync. OpenShift GitOps is Red Hat's Argo CD distribution.

## The Application

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: shop-web-prod
  namespace: argocd
  finalizers: [resources-finalizer.argocd.argoproj.io]   # delete app => delete its resources
spec:
  project: shop
  source:
    repoURL: https://github.com/acme/shop-config
    targetRevision: main
    path: apps/shop-web/overlays/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: shop-prod
  syncPolicy:
    automated:
      prune: true        # delete resources removed from Git
      selfHeal: true     # revert manual changes in the cluster
    syncOptions:
      - CreateNamespace=true
      - ServerSideApply=true
    retry:
      limit: 5
      backoff: { duration: 10s, factor: 2, maxDuration: 3m }
```

`AppProject` restricts which repos, destinations and resource kinds an Application may use - the multi-tenancy boundary.

## Repo layout and the hand-off

Keep **application source** and **deployment config** in separate repos (or at least separate paths with separate permissions). CI must not need cluster access; it only changes config.

```text
shop-config/
  apps/shop-web/base/{deployment,service,route}.yaml, kustomization.yaml
  apps/shop-web/overlays/{dev,qa,prod}/kustomization.yaml    # images: newTag / digest, replicas
  apps/cart-api/...
  bootstrap/root-app.yaml                                     # app of apps (next lesson)
```

```bash
# CI (or Harness GitOps step / Argo CD Image Updater) after building the image
cd shop-config/apps/shop-web/overlays/dev
kustomize edit set image shop-web=quay.io/acme/shop-web@sha256:9f2c...
git commit -am "shop-web dev -> sha256:9f2c" && git push
```

Promotion to prod is a PR that changes the prod overlay, reviewed by the owning team. Avoid branch-per-environment: merges between environment branches drift and conflict; folder-per-environment on one branch is the common recommendation.

## Simulation: reconcile loop

```js run
function reconcile(desired, live, { prune, selfHeal }) {
  const actions = [];
  for (const [name, spec] of Object.entries(desired)) {
    if (!(name in live)) actions.push(`create ${name}`);
    else if (JSON.stringify(live[name]) !== JSON.stringify(spec)) actions.push(selfHeal ? `update ${name}` : `OutOfSync ${name} (manual sync needed)`);
  }
  for (const name of Object.keys(live)) if (!(name in desired)) actions.push(prune ? `delete ${name}` : `OutOfSync ${name} (would prune)`);
  return actions.length ? actions : ["Synced"];
}
const desired = { "Deployment/shop-web": { image: "web@sha256:9f2c", replicas: 6 }, "Service/shop-web": { port: 80 } };
const live = { "Deployment/shop-web": { image: "web@sha256:9f2c", replicas: 2 }, "ConfigMap/old-flags": { a: 1 } };
console.log(reconcile(desired, live, { prune: false, selfHeal: false }));
console.log(reconcile(desired, live, { prune: true, selfHeal: true }));
```

## Exercise: promote via kustomization edit

`setImage(kustomization, name, digest)` returns a new kustomization object whose `images` entry for `name` has `digest` set and any `newTag` removed (add the entry `{ name, digest }` if missing). Do not mutate the input.

```js exercise id=kustomize-set-image
function setImage(k, name, digest) {
  // TODO
  return k;
}
const k = { resources: ["../../base"], images: [{ name: "shop-web", newName: "quay.io/acme/shop-web", newTag: "1.7.0" }] };
console.log(setImage(k, "shop-web", "sha256:9f2c"));
console.log(setImage(k, "cart-api", "sha256:11aa").images.length);
console.log(k.images[0].newTag);
```

```text expect id=kustomize-set-image
{
  "resources": [
    "../../base"
  ],
  "images": [
    {
      "name": "shop-web",
      "newName": "quay.io/acme/shop-web",
      "digest": "sha256:9f2c"
    }
  ]
}
2
1.7.0
```

```js solution id=kustomize-set-image
function setImage(k, name, digest) {
  const images = (k.images || []).map(i => ({ ...i }));
  const i = images.find(x => x.name === name);
  if (i) { delete i.newTag; i.digest = digest; } else images.push({ name, digest });
  return { ...k, images };
}
const k = { resources: ["../../base"], images: [{ name: "shop-web", newName: "quay.io/acme/shop-web", newTag: "1.7.0" }] };
console.log(setImage(k, "shop-web", "sha256:9f2c"));
console.log(setImage(k, "cart-api", "sha256:11aa").images.length);
console.log(k.images[0].newTag);
```

## Interview check

**Q: What is GitOps, precisely?**
> Desired state declared in Git, versioned and immutable, pulled automatically by an in-cluster agent that continuously reconciles actual state to it (the four OpenGitOps principles).

**Q: Push vs pull deployments: security difference?**
> Push needs cluster-admin-ish credentials in CI, a high-value target. Pull keeps credentials in the cluster; CI only needs write access to a config repo.

**Q: What do `prune` and `selfHeal` do?**
> Prune deletes live resources no longer in Git. Self-heal re-syncs when the live state drifts from Git, for example after a manual `kubectl edit`.

**Q: Branch per environment or folder per environment?**
> Folder per environment (Kustomize overlays or Helm values per env) on one branch. Environment branches drift and need merges that are easy to get wrong.

**Q: How does a new image get to the cluster in GitOps?**
> CI builds and pushes, then commits the new digest to the environment's config (directly for dev, via PR for prod) or Argo CD Image Updater does it; Argo CD detects the commit and syncs.
