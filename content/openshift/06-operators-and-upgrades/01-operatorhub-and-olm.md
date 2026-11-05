---
title: OperatorHub and the Operator Lifecycle Manager
description: CatalogSource, Subscription, InstallPlan, ClusterServiceVersion and OperatorGroup, approval strategies, and OLM v1.
minutes: 14
objectives:
  - Install an operator declaratively with a Subscription and OperatorGroup
  - Explain the OLM objects and the install flow
  - Choose Automatic vs Manual approval and channels
  - Know what OLM v1 (ClusterExtension) changes
---

## Explain it like I'm 10

OperatorHub is the app store for operators in OpenShift, and the Operator Lifecycle Manager (OLM) is the system that installs them and keeps them updated. This lesson names the objects involved and how upgrades are approved.

Think of a phone's app store. The catalog lists available apps (CatalogSource). You subscribe to an app and choose a channel, like "stable" or "beta" (Subscription). When an update appears, the store makes an install plan, which you can let happen automatically or approve by hand. The installed app's details sheet is the ClusterServiceVersion.

Tiny example: you subscribe to an operator on channel "stable" with manual approval. Version 2.3 appears; an InstallPlan is created but waits. You approve, OLM installs 2.3 and the CSV shows "Succeeded".

Words to know:
- **Cluster operator**: a built-in operator that runs the platform.
- **Add-on operator**: an optional operator you install.
- **CatalogSource**: a catalog of available operators.
- **Subscription**: your request to install and track an operator on a channel.
- **InstallPlan**: the concrete list of what will be installed.
- **ClusterServiceVersion (CSV)**: metadata describing one operator version.
- **OperatorGroup**: which namespaces an operator watches.
- **OLM v1**: a newer, simpler OLM design.

## Cluster operators vs add-on operators

* **Cluster operators** (module 01) are part of the release payload and managed by the CVO.
* **Add-on operators** (Pipelines, GitOps, Service Mesh, Logging, Lightspeed, databases) come from **OperatorHub**
  and are managed by the **Operator Lifecycle Manager (OLM)**.

Default catalogs in `openshift-marketplace`: `redhat-operators`, `certified-operators`, `community-operators`,
`redhat-marketplace`. Disconnected clusters mirror them with `oc-mirror`.

## The OLM objects (OLM v0, the default through 4.x)

| Object | Role |
|---|---|
| **CatalogSource** | Points at a catalog index image; lists packages, channels and bundles |
| **OperatorGroup** | Which namespaces the operator watches (`AllNamespaces`, `OwnNamespace`, `SingleNamespace`, `MultiNamespace`) |
| **Subscription** | "I want package X from channel Y of catalog Z", plus `installPlanApproval` |
| **InstallPlan** | The resolved set of CSVs/CRDs to install for an upgrade step |
| **ClusterServiceVersion (CSV)** | One operator version: its Deployment, RBAC, owned CRDs, `replaces`/`skipRange` |

```yaml
apiVersion: v1
kind: Namespace
metadata: { name: openshift-gitops-operator }
---
apiVersion: operators.coreos.com/v1
kind: OperatorGroup
metadata: { name: gitops, namespace: openshift-gitops-operator }
spec: {}                                  # empty = AllNamespaces
---
apiVersion: operators.coreos.com/v1alpha1
kind: Subscription
metadata: { name: openshift-gitops-operator, namespace: openshift-gitops-operator }
spec:
  channel: latest
  name: openshift-gitops-operator
  source: redhat-operators
  sourceNamespace: openshift-marketplace
  installPlanApproval: Manual             # or Automatic
```

```bash
oc get subscription,installplan,csv -n openshift-gitops-operator
oc patch installplan install-abcde -n openshift-gitops-operator --type merge -p '{"spec":{"approved":true}}'
```

Flow: Subscription -> OLM resolves the channel head from the CatalogSource -> creates an InstallPlan -> (approved) ->
installs CRDs, RBAC and the CSV -> the CSV's Deployment runs the operator -> `Succeeded`. Upgrades walk the
`replaces` chain one CSV at a time (or skip with `skipRange`).

**Manual approval** is common in production so operator upgrades happen in change windows. Caveat: one InstallPlan
can cover **all operators in the namespace**, so approving it upgrades them together.

## OLM v1

OpenShift 4.18 made **OLM v1** generally available alongside v0, with a single cluster-scoped `ClusterExtension` API
(`olm.operatorframework.io/v1`) and `ClusterCatalog`. It drops OperatorGroups (operators are cluster-scoped), requires
you to give it a service account with install permissions, and supports version ranges. In 4.18 it installs only
registry+v1 bundles that support the **AllNamespaces** install mode, ship **no webhooks**, and declare no dependencies
(`olm.gvk.required`, `olm.package.required`, `olm.constraint`); it also lacks the OperatorConditions API, and 4.18
procedures are CLI-only (OperatorHub does not show v1 extensions). Expect interview questions to still focus on v0 objects.

## Simulation: resolve an upgrade path

```js run
// Catalog channel graph: each CSV replaces the previous; skipRange lets the head skip older ones.
const channel = [
  { csv: "op.v1.10.0", replaces: null },
  { csv: "op.v1.11.0", replaces: "op.v1.10.0" },
  { csv: "op.v1.11.1", replaces: "op.v1.11.0" },
  { csv: "op.v1.12.0", replaces: "op.v1.11.1", skipRange: ">=1.10.0 <1.11.1" },
];
const ver = s => s.match(/v(\d+)\.(\d+)\.(\d+)/).slice(1).map(Number);
const cmp = (a, b) => { const x = ver(a), y = ver(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
function inSkip(range, csv) {
  const [lo, hi] = range.match(/>=(\S+) <(\S+)/).slice(1);
  return cmp(csv, "v" + lo) >= 0 && cmp(csv, "v" + hi) < 0;
}
function path(installed) {
  const steps = [];
  let cur = installed;
  while (true) {
    const head = channel[channel.length - 1];
    if (cur === head.csv) break;
    if (head.skipRange && inSkip(head.skipRange, cur)) { steps.push(`${cur} -> ${head.csv} (skipRange)`); cur = head.csv; continue; }
    const next = channel.find(c => c.replaces === cur);
    if (!next) { steps.push(`${cur}: no upgrade edge`); break; }
    steps.push(`${cur} -> ${next.csv}`); cur = next.csv;
  }
  return steps;
}
console.log(path("op.v1.10.0"));
console.log(path("op.v1.11.1"));
console.log(path("op.v1.12.0"));
```

## Exercise: InstallPlans to approve

With Manual approval and no skipRange, each `replaces` step needs one InstallPlan approval. Remove the skipRange and
print how many approvals take `op.v1.10.0` to the head.

```js exercise id=olm-approvals
const channel = [
  { csv: "op.v1.10.0", replaces: null },
  { csv: "op.v1.11.0", replaces: "op.v1.10.0" },
  { csv: "op.v1.11.1", replaces: "op.v1.11.0" },
  { csv: "op.v1.12.0", replaces: "op.v1.11.1" },
];
// TODO: walk the replaces chain from op.v1.10.0 and count steps
console.log(0);
```

```text expect id=olm-approvals
3
```

```js solution id=olm-approvals
const channel = [
  { csv: "op.v1.10.0", replaces: null },
  { csv: "op.v1.11.0", replaces: "op.v1.10.0" },
  { csv: "op.v1.11.1", replaces: "op.v1.11.0" },
  { csv: "op.v1.12.0", replaces: "op.v1.11.1" },
];
let cur = "op.v1.10.0", n = 0, next;
while ((next = channel.find(c => c.replaces === cur))) { cur = next.csv; n++; }
console.log(n);
```

## Interview check

**Q: Walk through installing an operator from OperatorHub declaratively.**

> Create the namespace, an OperatorGroup defining the watched namespaces, and a Subscription naming the package,
> channel, catalog source and approval mode. OLM resolves the bundle, creates an InstallPlan, installs CRDs, RBAC and
> the CSV, and the CSV's Deployment runs the operator.

**Q: What is a CSV?**

> The ClusterServiceVersion describes one version of an operator: its deployment, permissions, owned and required
> CRDs, and its upgrade edges (`replaces`, `skips`, `skipRange`). Its phase `Succeeded` means installed.

**Q: Automatic vs Manual installPlanApproval?**

> Automatic upgrades as soon as the channel moves. Manual requires approving each InstallPlan, used in production for
> change control; note that one InstallPlan may upgrade every operator in that namespace together.

**Q: An operator install is stuck. What do you check?**

> Subscription conditions (resolution failures, missing catalog), InstallPlan waiting for approval, CSV phase and
> events, conflicting OperatorGroups (more than one in a namespace fails), catalog pod health in openshift-marketplace.

**Q: What does OLM v1 change?**

> GA in 4.18: a cluster-scoped `ClusterExtension` API with `ClusterCatalog`, no OperatorGroups, an explicit installer
> service account, and semver ranges. OLM v0 remains the default path for most operators.
