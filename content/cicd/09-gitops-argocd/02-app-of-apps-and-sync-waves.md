---
title: App of apps, ApplicationSets, sync waves and hooks
description: Bootstrapping clusters with an app of apps, generating Applications with ApplicationSets, and ordering a sync with phases, waves and resource hooks.
minutes: 16
objectives:
  - Structure a cluster bootstrap with the app-of-apps pattern or ApplicationSets
  - Order resources during sync with phases, waves and hooks
  - Implement Argo CD's sync ordering
---

## Explain it like I'm 10

With many apps and clusters, you need ways to manage Argo CD itself. An "app of apps" is one Application that creates other Applications. ApplicationSets generate Applications from a template. Sync waves control the order resources are applied.

Think of a school opening day. One master checklist says "set up each classroom" (app of apps). A template "classroom checklist" is copied for each room on a list (ApplicationSet). And order matters: unlock the building first, then turn on the lights, then let children in (waves).

Tiny example: a root Application points to a folder holding 12 Application files, so a new cluster is bootstrapped with one apply. An ApplicationSet with a list of clusters [eu, us] creates "shop-eu" and "shop-us". The database migration Job has wave -1, the app has wave 0, so the migration finishes first. A PreSync hook runs before everything.

Words to know:
- **App of apps**: an Application that manages other Applications.
- **ApplicationSet**: generates Applications from generators like lists or Git folders.
- **Generator**: the source of parameters for an ApplicationSet.
- **Sync phase**: PreSync, Sync and PostSync.
- **Sync wave**: a number ordering resources within a phase; lower first.
- **Resource hook**: a Job run at a phase, such as a migration.

## App of apps

One root Application points at a folder that contains **Application manifests**. Syncing the root creates the child Applications, which then sync their own workloads. Bootstrapping a cluster becomes "apply one Application".

```text
root-app  (path: bootstrap/apps)
  +-- platform-ingress   (wave -2)
  +-- cert-manager       (wave -2)
  +-- external-secrets   (wave -1)
  +-- shop-web-prod      (wave 0)
  +-- cart-api-prod      (wave 0)
```

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: external-secrets
  namespace: argocd
  annotations:
    argocd.argoproj.io/sync-wave: "-1"
spec:
  project: platform
  source: { repoURL: https://charts.external-secrets.io, chart: external-secrets, targetRevision: 0.10.4 }
  destination: { server: https://kubernetes.default.svc, namespace: external-secrets }
  syncPolicy: { automated: { prune: true, selfHeal: true }, syncOptions: [CreateNamespace=true] }
```

Waves between child Applications only order things if the parent waits for child health. Since Argo CD 1.8 the Application health check was removed by default; to make waves across Applications effective you re-add a health check for `argoproj.io/Application` in `argocd-cm` (`resource.customizations.health.argoproj.io_Application`).

## ApplicationSets

Instead of hand-writing one Application per app/env/cluster, an **ApplicationSet** generates them from generators: `list`, `clusters` (registered clusters by label), `git` (directories or files in a repo), `matrix`, `merge`, `pullRequest` (preview environments per PR), `scmProvider`.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: ApplicationSet
metadata: { name: shop-web, namespace: argocd }
spec:
  goTemplate: true
  generators:
    - matrix:
        generators:
          - git: { repoURL: https://github.com/acme/shop-config, revision: main, directories: [{ path: apps/shop-web/overlays/* }] }
          - clusters: { selector: { matchLabels: { tier: prod } } }
  template:
    metadata: { name: "shop-web-{{.path.basename}}-{{.name}}" }
    spec:
      project: shop
      source: { repoURL: https://github.com/acme/shop-config, targetRevision: main, path: "{{.path.path}}" }
      destination: { server: "{{.server}}", namespace: shop }
```

Note: this matrix produces every overlay on every prod cluster; in practice you would filter (e.g. a `values` label per cluster) - a classic ApplicationSet gotcha. The `pullRequest` generator is a neat way to give each front-end PR a preview environment.

## Sync phases, waves and hooks

A sync runs in **phases**: `PreSync` -> `Sync` -> `PostSync` (and `SyncFail` if it fails). Within each phase, resources apply in **waves** (annotation `argocd.argoproj.io/sync-wave`, default `0`, negative allowed), lowest first. Within a wave, Argo CD orders by **kind** (namespaces, then CRDs and other cluster-wide prerequisites, ConfigMaps/Secrets, then workloads such as Deployments, and so on), then by **name**. Before moving to the next wave Argo CD waits for the previous wave's resources to be **healthy**.

Hooks are resources (usually Jobs) annotated `argocd.argoproj.io/hook: PreSync|Sync|PostSync|SyncFail|Skip`, with `argocd.argoproj.io/hook-delete-policy: HookSucceeded|HookFailed|BeforeHookCreation`.

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: cart-db-migrate
  annotations:
    argocd.argoproj.io/hook: PreSync
    argocd.argoproj.io/hook-delete-policy: BeforeHookCreation
spec:
  template:
    spec:
      restartPolicy: Never
      containers: [{ name: flyway, image: flyway/flyway:10, args: [migrate] }]
---
apiVersion: batch/v1
kind: Job
metadata:
  name: smoke-test
  annotations: { argocd.argoproj.io/hook: PostSync, argocd.argoproj.io/hook-delete-policy: HookSucceeded }
spec:
  template: { spec: { restartPolicy: Never, containers: [{ name: k6, image: grafana/k6, args: [run, /tests/smoke.js] }] } }
```

## Simulation: sync plan

```js run
const PHASES = ["PreSync", "Sync", "PostSync"];
const KIND_ORDER = ["Namespace", "CustomResourceDefinition", "ServiceAccount", "Secret", "ConfigMap", "Service", "Deployment", "Job", "Route"];
function plan(resources) {
  return [...resources]
    .map(r => ({ ...r, phase: r.hook || "Sync", wave: r.wave ?? 0 }))
    .sort((a, b) => PHASES.indexOf(a.phase) - PHASES.indexOf(b.phase) || a.wave - b.wave
      || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.name.localeCompare(b.name))
    .map(r => `${r.phase} wave ${r.wave}: ${r.kind}/${r.name}`);
}
console.log(plan([
  { kind: "Deployment", name: "cart-api" },
  { kind: "Job", name: "db-migrate", hook: "PreSync" },
  { kind: "ConfigMap", name: "cart-config" },
  { kind: "Secret", name: "db-creds", wave: -1 },
  { kind: "Route", name: "cart-api", wave: 1 },
  { kind: "Job", name: "smoke", hook: "PostSync" },
  { kind: "Service", name: "cart-api" },
]));
```

Simplification: Argo CD's real kind order list is longer (it follows Helm's install order), and waves also apply to hooks inside a phase.

## Exercise: group into waves and stop on unhealthy

Write `syncWaves(resources, health)` that groups Sync-phase resources (no hooks here) by wave ascending and prints `wave W: name1, name2` (names sorted). After printing a wave, if any resource in it has `health[name] !== "Healthy"`, print `waiting: <name> is <status>` for the first such name (sorted) and stop.

```js exercise id=sync-waves
function syncWaves(resources, health) {
  // TODO
}
const resources = [
  { name: "namespace", wave: -2 }, { name: "db-secret", wave: -1 }, { name: "cart-api", wave: 0 },
  { name: "cart-config", wave: 0 }, { name: "route", wave: 1 },
];
syncWaves(resources, { namespace: "Healthy", "db-secret": "Healthy", "cart-api": "Healthy", "cart-config": "Healthy", route: "Healthy" });
console.log("--");
syncWaves(resources, { namespace: "Healthy", "db-secret": "Healthy", "cart-api": "Progressing", "cart-config": "Healthy", route: "Healthy" });
```

```text expect id=sync-waves
wave -2: namespace
wave -1: db-secret
wave 0: cart-api, cart-config
wave 1: route
--
wave -2: namespace
wave -1: db-secret
wave 0: cart-api, cart-config
waiting: cart-api is Progressing
```

```js solution id=sync-waves
function syncWaves(resources, health) {
  const waves = {};
  for (const r of resources) (waves[r.wave] ??= []).push(r.name);
  for (const w of Object.keys(waves).map(Number).sort((a, b) => a - b)) {
    const names = waves[w].sort();
    console.log(`wave ${w}: ${names.join(", ")}`);
    const bad = names.find(n => health[n] !== "Healthy");
    if (bad) { console.log(`waiting: ${bad} is ${health[bad]}`); return; }
  }
}
const resources = [
  { name: "namespace", wave: -2 }, { name: "db-secret", wave: -1 }, { name: "cart-api", wave: 0 },
  { name: "cart-config", wave: 0 }, { name: "route", wave: 1 },
];
syncWaves(resources, { namespace: "Healthy", "db-secret": "Healthy", "cart-api": "Healthy", "cart-config": "Healthy", route: "Healthy" });
console.log("--");
syncWaves(resources, { namespace: "Healthy", "db-secret": "Healthy", "cart-api": "Progressing", "cart-config": "Healthy", route: "Healthy" });
```

## Interview check

**Q: What is the app-of-apps pattern?**
> A root Application whose source folder contains Application manifests, so syncing it creates and manages all child Applications; used to bootstrap clusters declaratively.

**Q: App of apps vs ApplicationSet?**
> App of apps is hand-written child manifests, explicit and flexible. ApplicationSets generate Applications from generators (clusters, git directories, PRs, matrices), better for many similar apps or clusters.

**Q: How is sync order determined?**
> Phase (PreSync, Sync, PostSync), then sync wave ascending, then kind order, then name; each wave must be healthy before the next starts.

**Q: How do you run a DB migration before the new app version with Argo CD?**
> A PreSync hook Job (with a hook delete policy), or a negative-wave Job; ensure the migration is backward compatible because old pods keep running until the Deployment rolls.

**Q: Why might sync waves across child Applications not work?**
> Because Argo CD does not assess Application health by default since 1.8, the parent does not wait; add the custom health check for Application resources.
