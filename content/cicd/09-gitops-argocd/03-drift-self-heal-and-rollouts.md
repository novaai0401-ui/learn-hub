---
title: Drift, self-heal, ignoreDifferences and progressive delivery
description: How Argo CD detects drift, normalisation and ignoreDifferences for fields owned by controllers like the HPA, rollback with Git, and Argo Rollouts for canaries.
minutes: 15
objectives:
  - Explain sync status vs health status and what counts as drift
  - Use ignoreDifferences correctly for controller-managed fields
  - Describe GitOps rollback and progressive delivery with Argo Rollouts
---

## Explain it like I'm 10

Drift is when the cluster stops matching Git, often because someone changed it by hand. Argo CD can detect drift and automatically put things back (self-heal). This lesson also covers fields other controllers legitimately change, rolling back with Git, and doing canaries under GitOps with Argo Rollouts.

Think of a tidy bedroom and a parent who checks it against a photo. If a toy is moved, the parent puts it back. But some things are supposed to change, like the plant growing taller; the parent should ignore those, or they would cut the plant every day.

Tiny example: Git says replicas 3, but the HPA scaled to 7. Without care, Argo CD fights the autoscaler, resetting to 3. Adding ignoreDifferences for /spec/replicas stops the fight. To roll back, revert the commit in Git, and Argo CD syncs back. Argo Rollouts replaces the Deployment with a Rollout that does 10, 50, 100 percent steps with analysis.

Words to know:
- **Drift**: actual state differing from Git.
- **Sync status / health status**: matches Git or not / app working or not.
- **Self-heal**: automatically reverting manual changes.
- **Normalisation / ignoreDifferences**: ignoring fields owned by other controllers.
- **HPA**: the autoscaler that changes replica counts.
- **Argo Rollouts**: a controller for canary and blue-green under GitOps.

## Two statuses

| Status | Values | Meaning |
|---|---|---|
| Sync status | `Synced`, `OutOfSync`, `Unknown` | Does live state match Git (after rendering and normalisation)? |
| Health status | `Healthy`, `Progressing`, `Degraded`, `Suspended`, `Missing`, `Unknown` | Is the live resource working (e.g. Deployment rolled out, pods ready)? |

**Drift** = OutOfSync caused by changes in the cluster, not in Git: someone ran `kubectl scale`, a mutating webhook injected a sidecar, an operator wrote defaults. With `selfHeal: true` Argo CD reverts drift (after a short self-heal timeout, 5 s by default); without it you get an OutOfSync alert.

## Fields you must not fight

Some fields are legitimately managed by another controller. The classic one: an **HPA** changes `spec.replicas` on the Deployment. If Git also sets `replicas`, Argo CD and the HPA fight forever. Fixes:

1. Remove `replicas` from the manifest in Git (best), or
2. Ignore it:

```yaml
spec:
  ignoreDifferences:
    - group: apps
      kind: Deployment
      jsonPointers: [/spec/replicas]
    - group: admissionregistration.k8s.io
      kind: MutatingWebhookConfiguration
      jqPathExpressions: ['.webhooks[]?.clientConfig.caBundle']
  syncPolicy:
    syncOptions: [RespectIgnoreDifferences=true]   # also do not overwrite these fields during sync
```

Server-side diff (`ServerSideDiff=true`, available since Argo CD 2.10) reduces false drift by letting the API server apply defaults before comparing.

## Rollback

- GitOps rollback = **`git revert`** of the promotion commit; Argo CD syncs the previous state. Auditable and repeatable.
- `argocd app rollback` deploys a previous synced revision from history, but with auto-sync enabled Argo CD will immediately re-sync to Git HEAD; you must disable auto-sync first. Prefer revert.

```bash
argocd app history shop-web-prod
argocd app diff shop-web-prod
```

```text
Sample output
ID  DATE                           REVISION
11  2026-10-20 09:12:44 +0000 UTC  main (4e1a9c2)
12  2026-10-21 14:03:10 +0000 UTC  main (7b3d001)

===== apps/Deployment shop-prod/shop-web ======
33c33
<         image: quay.io/acme/shop-web@sha256:11aa...
---
>         image: quay.io/acme/shop-web@sha256:9f2c...
```

## Progressive delivery under GitOps

Argo CD applies manifests; it does not run canaries. **Argo Rollouts** replaces the Deployment with a `Rollout` CRD (canary steps, blue/green, AnalysisTemplates against Prometheus/Datadog, traffic routing via Istio, NGINX, Gateway API, OpenShift Routes through a plugin). Argo CD shows a Rollout's health as `Suspended` during pauses. Flagger is the alternative from the Flux ecosystem.

## Simulation: diff with ignore rules

```js run
function get(obj, pointer) { return pointer.split("/").slice(1).reduce((o, k) => o?.[k], obj); }
function diff(desired, live, ignore = [], prefix = "") {
  const out = [];
  const keys = new Set([...Object.keys(desired || {}), ...Object.keys(live || {})]);
  for (const k of keys) {
    const p = `${prefix}/${k}`;
    if (ignore.includes(p)) continue;
    const d = desired?.[k], l = live?.[k];
    if (d && typeof d === "object" && l && typeof l === "object") out.push(...diff(d, l, ignore, p));
    else if (d === undefined) continue; // fields only in live are defaults/managed by others (simplified normalisation)
    else if (JSON.stringify(d) !== JSON.stringify(l)) out.push(`${p}: git=${JSON.stringify(d)} live=${JSON.stringify(l)}`);
  }
  return out;
}
const desired = { spec: { replicas: 3, template: { image: "web@sha256:9f2c" } } };
const live = { spec: { replicas: 7, template: { image: "web@sha256:9f2c" }, progressDeadlineSeconds: 600 } };
console.log(diff(desired, live));
console.log(diff(desired, live, ["/spec/replicas"]));
```

## Exercise: classify application state

Implement `classify(app)` returning one of: `"healthy and synced"`, `"drift: self-healing"` (OutOfSync, live changed, selfHeal on), `"drift: alert"` (OutOfSync, live changed, selfHeal off), `"new commit: syncing"` (OutOfSync because Git changed, automated on), `"new commit: manual sync required"` (Git changed, automated off), `"synced but <health>"` (Synced but health not Healthy).

```js exercise id=argo-classify
function classify(app) {
  // TODO
  return "";
}
const apps = [
  { sync: "Synced", health: "Healthy", cause: null, automated: true, selfHeal: true },
  { sync: "OutOfSync", health: "Healthy", cause: "live", automated: true, selfHeal: true },
  { sync: "OutOfSync", health: "Healthy", cause: "live", automated: true, selfHeal: false },
  { sync: "OutOfSync", health: "Healthy", cause: "git", automated: true, selfHeal: false },
  { sync: "OutOfSync", health: "Healthy", cause: "git", automated: false, selfHeal: false },
  { sync: "Synced", health: "Degraded", cause: null, automated: true, selfHeal: true },
];
apps.forEach(a => console.log(classify(a)));
```

```text expect id=argo-classify
healthy and synced
drift: self-healing
drift: alert
new commit: syncing
new commit: manual sync required
synced but Degraded
```

```js solution id=argo-classify
function classify(app) {
  if (app.sync === "Synced") return app.health === "Healthy" ? "healthy and synced" : `synced but ${app.health}`;
  if (app.cause === "live") return app.automated && app.selfHeal ? "drift: self-healing" : "drift: alert";
  return app.automated ? "new commit: syncing" : "new commit: manual sync required";
}
const apps = [
  { sync: "Synced", health: "Healthy", cause: null, automated: true, selfHeal: true },
  { sync: "OutOfSync", health: "Healthy", cause: "live", automated: true, selfHeal: true },
  { sync: "OutOfSync", health: "Healthy", cause: "live", automated: true, selfHeal: false },
  { sync: "OutOfSync", health: "Healthy", cause: "git", automated: true, selfHeal: false },
  { sync: "OutOfSync", health: "Healthy", cause: "git", automated: false, selfHeal: false },
  { sync: "Synced", health: "Degraded", cause: null, automated: true, selfHeal: true },
];
apps.forEach(a => console.log(classify(a)));
```

## Interview check

**Q: Sync status vs health status?**
> Sync compares live state with Git; health says whether the resources work. An app can be Synced but Degraded (bad version deployed exactly as declared) or OutOfSync but Healthy (manual change that works).

**Q: Argo CD and the HPA keep fighting over replicas. Fix?**
> Remove replicas from Git so the HPA owns it, or add an `ignoreDifferences` entry for `/spec/replicas` with `RespectIgnoreDifferences=true`.

**Q: How do you roll back with GitOps?**
> Revert the commit that promoted the bad version; Argo CD syncs the reverted state. `argocd app rollback` works only with auto-sync disabled and leaves Git out of step.

**Q: Someone hot-fixed production with `kubectl edit`. What happens?**
> With selfHeal it is reverted within seconds; without it the app shows OutOfSync and alerts. The fix must go through Git.

**Q: How do you do canaries with Argo CD?**
> Argo Rollouts (Rollout CRD with canary/blue-green steps and analysis) or Flagger; Argo CD syncs the Rollout spec and the controller performs the progressive rollout.
