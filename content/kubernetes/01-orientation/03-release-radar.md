---
title: Release radar, 1.33 to 1.37
description: What changed in recent Kubernetes releases and the surrounding ecosystem that interviewers ask about in late 2026, how feature stages work, and a feature-stage checker.
minutes: 14
objectives:
  - Explain alpha, beta and GA and what "on by default" means for a feature gate
  - Name the headline changes of 1.33 to 1.37 and which ones matter for app teams
  - Know the ecosystem shifts (Gateway API, ingress-nginx, Helm 4, DRA)
  - Decide whether a feature is usable on a given cluster version
---

## Explain it like I'm 10

Kubernetes releases a new version roughly three times a year. Features move through stages from experimental to stable. This lesson lists recent changes interviewers ask about and how to tell whether a feature is usable on your cluster.

Think of a new playground ride. First it is a prototype only staff may try, switched off by default (alpha). Then it is open for testing with careful supervision (beta). Finally it is a permanent ride everyone can use (stable, also called GA).

Tiny example: native sidecar containers were alpha in 1.28, beta and on by default in 1.29, and GA in 1.33. If your cluster runs 1.30, the feature is beta and on, so you can use it, but its details could still change.

Words to know:
- **Release**: a new minor version, such as 1.33.
- **Alpha**: experimental, off by default, may be removed.
- **Beta**: well tested, may be on by default, can still change.
- **GA (stable)**: permanent and supported.
- **Feature gate**: a switch that turns a feature on or off.
- **Deprecation / removal**: warned as going away / actually gone.
- **KEP**: Kubernetes Enhancement Proposal, the design document for a feature.

## Feature stages in one table

| Stage | Gate default | API | What you can rely on |
|---|---|---|---|
| **Alpha** | Off | May change or vanish | Nothing. Do not use in production. Managed clusters usually do not let you turn it on |
| **Beta** | Usually **on** for new betas since 1.24 (beta *APIs* are off by default) | Changes are migrated | Fine for most production use, but read the release notes on each upgrade |
| **GA / Stable** | Locked on, gate removed later | Stable `v1` | Will not break |

So "beta in 1.33" and "usable on my cluster" are different questions: you also need the **cluster minor version**, any
**managed-provider restrictions** and, for out-of-tree features, the **add-on version** (VPA, CSI driver, Gateway
implementation).

## What changed, release by release

| Release | Headline items |
|---|---|
| **1.33** (Apr 2025) | Native sidecars **GA**. nftables kube-proxy mode **GA** (iptables stays the default). Endpoints API **deprecated** in favour of EndpointSlices. In-place Pod resize **beta, on by default**. `trafficDistribution: PreferClose` on Services GA. `backoffLimitPerIndex` for Jobs GA |
| **1.34** (Aug 2025) | **Dynamic Resource Allocation core GA** (`resource.k8s.io/v1`, on by default). `preStop` **sleep** action **GA**. VolumeAttributesClass GA (change disk performance without a new PVC) |
| **1.35** (Dec 2025) | In-place Pod resize **GA** (memory-limit decreases allowed). StatefulSet `maxUnavailable` **beta, on by default**. HPA configurable tolerance beta. Tunable crash-loop back-off cap beta |
| **1.36** (Apr 2026) | User namespaces GA (`hostUsers: false`). MutatingAdmissionPolicy GA (CEL mutations without a webhook). Volume group snapshots GA. Fine-grained kubelet API authorization GA |
| **1.37** (Aug 2026) | HPA scale to zero **beta, on by default**. HPA configurable tolerance GA. Resilient watch-cache initialisation stable |

Ecosystem, outside the Kubernetes release:

* **Gateway API** v1.4 (Oct 2025) and v1.5 (Feb 2026) moved BackendTLSPolicy, ListenerSet, TLSRoute and ReferenceGrant
  into the Standard channel. See [Ingress vs Gateway API](/learn/kubernetes/05-networking/03-ingress-and-gateway-api).
* **ingress-nginx** (the community controller) had best-effort maintenance until **March 2026** and now gets no
  releases or security fixes. The Ingress API itself is not deprecated.
* **Helm 4.0.0** shipped on 12 November 2025 at KubeCon NA (server-side apply, WASM plugins). Charts with
  `apiVersion: v2` keep working.
* **ClusterNetworkPolicy** (v1alpha2, Oct 2025) replaced the AdminNetworkPolicy and BaselineAdminNetworkPolicy pair.
* **OpenShift** follows Kubernetes a release or two behind. Its own upgrade channels and version mapping are taught in
  the [OpenShift upgrades lesson](/learn/openshift/06-operators-and-upgrades/03-upgrades-and-channels).

What an interviewer usually wants from this list is not dates but consequences: "we can drop the sidecar hacks",
"VPA can now resize without restarts", "GPU requests stop being an opaque integer", "we must leave ingress-nginx".

## Simulation: what is usable on my cluster?

**Simplifications:** a hand-maintained table of milestones. In real life you read the feature-gate reference for your
exact version and your provider's docs.

```js run
const features = {
  "native sidecars":      { alpha: 28, beta: 29, ga: 33 },
  "in-place pod resize":  { alpha: 27, beta: 33, ga: 35 },
  "DRA (structured)":     { alpha: 30, beta: 32, ga: 34 },
  "preStop sleep":        { alpha: 29, beta: 30, ga: 34 },
  "HPA scale to zero":    { alpha: 16, beta: 37 },
};
function stage(f, minor) {
  const m = features[f];
  if (m.ga !== undefined && minor >= m.ga) return "GA";
  if (m.beta !== undefined && minor >= m.beta) return "beta";
  if (minor >= m.alpha) return "alpha";
  return "absent";
}
for (const minor of [30, 33, 35, 37])
  console.log(`1.${minor}: ` + Object.keys(features).map(f => `${f}=${stage(f, minor)}`).join(", "));
```

## Exercise: upgrade gate

A team wants to use some features in production. A feature is **usable** when it is GA, or beta with its gate on by
default (`betaDefaultOn: true`). Given the cluster minor, return each feature that is **not** usable and the first minor
version where it would be. Print `ready` if nothing is missing.

```js exercise id=release-gate
const catalog = {
  "in-place pod resize": { beta: 33, ga: 35, betaDefaultOn: true },
  "user namespaces":     { beta: 30, ga: 36, betaDefaultOn: false },
  "HPA scale to zero":   { beta: 37, betaDefaultOn: true },
  "native sidecars":     { beta: 29, ga: 33, betaDefaultOn: true },
};
function blockers(minor, wanted) {
  // TODO: return ["<feature>: needs 1.<n>", ...] or ["ready"]
  return ["ready"];
}
console.log(blockers(34, ["in-place pod resize", "native sidecars"]).join("; "));
console.log(blockers(35, ["user namespaces", "HPA scale to zero", "in-place pod resize"]).join("; "));
console.log(blockers(37, ["user namespaces", "HPA scale to zero"]).join("; "));
```

```text expect id=release-gate
ready
user namespaces: needs 1.36; HPA scale to zero: needs 1.37
ready
```

```js solution id=release-gate
const catalog = {
  "in-place pod resize": { beta: 33, ga: 35, betaDefaultOn: true },
  "user namespaces":     { beta: 30, ga: 36, betaDefaultOn: false },
  "HPA scale to zero":   { beta: 37, betaDefaultOn: true },
  "native sidecars":     { beta: 29, ga: 33, betaDefaultOn: true },
};
function usableFrom(f) {
  const c = catalog[f];
  const fromBeta = c.betaDefaultOn ? c.beta : Infinity;
  return Math.min(fromBeta, c.ga ?? Infinity);
}
function blockers(minor, wanted) {
  const out = wanted.filter(f => minor < usableFrom(f)).map(f => `${f}: needs 1.${usableFrom(f)}`);
  return out.length ? out : ["ready"];
}
console.log(blockers(34, ["in-place pod resize", "native sidecars"]).join("; "));
console.log(blockers(35, ["user namespaces", "HPA scale to zero", "in-place pod resize"]).join("; "));
console.log(blockers(37, ["user namespaces", "HPA scale to zero"]).join("; "));
```

Note the first case: in-place resize was only beta in 1.34, but its gate was on by default, so it counts as usable.

## Interview check

**Q: What is the difference between a beta feature and a beta API?**
> A beta feature gate has been on by default since the 1.24 policy change for new betas, so the behaviour is active. A beta API version (for example `something/v1beta1`) is not served by default for new APIs, so you must enable it on the API server. Managed providers may also restrict which gates you can touch.

**Q: Name three changes from 1.33 to 1.37 that matter to an application team.**
> In-place Pod resize going GA in 1.35, so VPA can right-size without restarts. Native sidecars GA in 1.33, which fixes Job completion and proxy ordering. The `preStop` sleep action GA in 1.34, so you no longer need a `sleep` binary in distroless images. HPA scale to zero, beta in 1.37, is a fourth.

**Q: What is DRA and why did it matter in 1.34?**
> Dynamic Resource Allocation lets drivers publish devices with attributes (ResourceSlices) and lets Pods ask for them with ResourceClaims and CEL selectors, which the scheduler allocates. Its core went GA in 1.34, replacing the "count of opaque integer resources" model of device plugins for GPUs and other accelerators.

**Q: What happened to ingress-nginx, and does it affect the Ingress API?**
> The community controller had best-effort maintenance until March 2026 and now gets no fixes. Existing installs keep running but are unpatched. The Ingress API is not deprecated, so you can move to another Ingress controller or, preferably, to Gateway API.

**Q: How do you keep up with releases on a real platform?**
> Read the release notes and the "deprecated API migration guide" for every minor version, run a deprecated-API scan against manifests and the `apiserver_requested_deprecated_apis` metric, track add-on compatibility matrices, and upgrade at least two or three times a year so you never fall out of the 14-month support window.
