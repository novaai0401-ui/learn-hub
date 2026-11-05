---
title: Cluster upgrades and version skew
description: The version skew policy for every component, the upgrade order, finding removed APIs before they bite, node pool strategies, add-on compatibility, and planning a multi-minor upgrade.
minutes: 15
objectives:
  - State the supported skew between kube-apiserver, controllers, kubelet, kube-proxy and kubectl
  - Upgrade a cluster in the right order, one minor at a time
  - Find deprecated and removed API usage before upgrading
  - Plan a multi-minor upgrade that minimises node pool replacements
---

## Explain it like I'm 10

Upgrading a Kubernetes cluster means moving its parts to a newer version, one step at a time. The parts are allowed to differ in version only within certain limits, called the version skew policy, and you must upgrade them in the right order.

Think of a school updating its rule book. The head office (control plane) gets the new rules first. Classrooms (nodes) can follow the old rules for a while, but not too far behind. And you cannot jump from rule book 1 to rule book 4 in one go; you go 2, then 3, then 4.

Tiny example: from 1.31 to 1.33. First check for removed APIs your manifests still use. Upgrade the control plane to 1.32, then to 1.33, one minor at a time. The nodes can stay at 1.31 meanwhile, because kubelets may be up to three minor versions older than the API server (but never newer), so they need only one upgrade at the end, straight to 1.33. Add-ons like the CNI and ingress controller must support the new version too.

Words to know:
- **Minor version**: the middle number, like 33 in 1.33.
- **Version skew policy**: allowed version differences between components.
- **Upgrade order**: control plane first, then nodes.
- **Removed API**: an old API version no longer served.
- **Node pool strategy**: in-place, surge or blue-green replacement of nodes.
- **Add-on compatibility**: plug-ins working with the new version.

## The skew policy

| Component | Allowed versions relative to kube-apiserver (X) |
|---|---|
| kube-apiserver (HA) | All instances within **one** minor of each other |
| kube-controller-manager, kube-scheduler, cloud-controller-manager | **Not newer** than any apiserver, at most **one** minor older |
| kubelet | **Not newer**, up to **three** minors older (two for kubelets older than 1.25) |
| kube-proxy | Same as kubelet against the apiserver, and within three minors of the kubelet on its node |
| kubectl | One minor older or newer |

Example from the policy: with kube-apiserver at 1.37, kubelets at 1.37, 1.36, 1.35 and 1.34 are supported. With HA
apiservers at 1.36 and 1.37 mid-upgrade, the range narrows to what the **oldest** apiserver allows.

Consequences: you can never skip a minor on the control plane (1.34 to 1.36 directly is unsupported), but node pools
can lag, so you can upgrade nodes less often than the control plane.

## Upgrade order

```text
0. read release notes + deprecated-API guide for EVERY minor you pass; check add-on compatibility (CNI, CSI,
   ingress/gateway, cert-manager, service mesh, operators, Argo CD, monitoring)
1. back up etcd (self-managed) and confirm GitOps is the source of truth
2. control plane: apiservers one at a time -> controller-manager, scheduler, cloud-controller-manager
3. add-ons that must match (CoreDNS, kube-proxy, CNI per its matrix)
4. node pools: surge-replace (new nodes, cordon + drain old ones, PDBs respected) or in-place, a pool at a time
5. smoke tests, then the next minor
```

Node pool strategies: **surge** (add a new node, drain an old one, `maxSurge`/`maxUnavailable` per pool), **blue/green
pools** (create a new pool at the new version, move workloads with taints or cordons, delete the old pool; easy
rollback), and **in-place** upgrades (kubeadm, OpenShift's Machine Config Operator) that drain and reboot. Things
that stall node upgrades: PDBs with zero allowed disruptions, bare Pods, local storage, and long
`terminationGracePeriodSeconds`.

**Rollback:** a control-plane minor upgrade cannot be rolled back in practice (etcd storage formats and stored API
versions move forward). That is why staging rehearsals and backups matter more than a "downgrade plan".

Managed clusters: EKS, GKE and AKS upgrade the control plane for you on a button or a release channel, and
force-upgrade clusters that leave standard support (EKS and others sell extended support at a price). OpenShift
upgrades the whole platform together through update channels; see the
[OpenShift upgrades lesson](/learn/openshift/06-operators-and-upgrades/03-upgrades-and-channels).

## Removed APIs: the classic upgrade breaker

A removed API version means `kubectl apply` of an old manifest fails, and Helm releases whose stored manifest uses it
cannot be upgraded until you fix them. Historic removals interviewers mention:

| Removed in | API |
|---|---|
| 1.16 | `extensions/v1beta1` Deployments, DaemonSets, ReplicaSets |
| 1.22 | `extensions/v1beta1` and `networking.k8s.io/v1beta1` Ingress, `apiextensions.k8s.io/v1beta1` CRDs |
| 1.25 | `policy/v1beta1` PodSecurityPolicy (the whole feature), `batch/v1beta1` CronJob, `policy/v1beta1` PDB |
| 1.26 | `autoscaling/v2beta2` HPA |
| 1.29 | `flowcontrol.apiserver.k8s.io/v1beta2` |
| 1.32 | `flowcontrol.apiserver.k8s.io/v1beta3` |

How to find usage before it breaks:

```bash
kubectl get --raw /metrics | grep apiserver_requested_deprecated_apis   # who still calls deprecated versions
pluto detect-files -d k8s/ && pluto detect-helm -o wide                 # scan manifests and Helm releases
kubectl convert -f old.yaml --output-version networking.k8s.io/v1       # kubectl-convert plugin
```

Also check the API server audit log for deprecated calls with the `k8s.io/deprecated` annotation, and re-render Helm
charts against the target version (`helm template --kube-version`).

## Simulation: skew checker

```js run
function skew(apiserver, c) {
  const d = apiserver - c.v;
  const rules = { "controller-manager": 1, scheduler: 1, kubelet: 3, "kube-proxy": 3 };
  if (c.kind === "kubectl") return Math.abs(d) <= 1 ? "ok" : `unsupported (kubectl differs by ${Math.abs(d)})`;
  if (d < 0) return "unsupported (newer than apiserver)";
  return d <= rules[c.kind] ? "ok" : `unsupported (${d} minors older, max ${rules[c.kind]})`;
}
const api = 37;
[{ kind: "scheduler", v: 36 }, { kind: "controller-manager", v: 35 }, { kind: "kubelet", v: 34 },
 { kind: "kubelet", v: 33 }, { kind: "kube-proxy", v: 38 }, { kind: "kubectl", v: 36 }]
  .forEach(c => console.log(`${c.kind} 1.${c.v}: ${skew(api, c)}`));
```

## Exercise: plan the upgrade

The control plane is at 1.`cp`, all nodes at 1.`nodes`, target 1.`target`. The control plane may only move one minor
at a time. Before each control-plane step to minor `v`, the nodes must satisfy `v - nodes <= 3`; if they would not,
first upgrade the nodes to the **current** control-plane minor (nodes can never be newer than it). At the end, upgrade
the nodes to the target. Return the steps as strings.

```js exercise id=upgrade-plan
function plan(cp, nodes, target) {
  const steps = [];
  // TODO: "control plane -> 1.v", "nodes -> 1.v"
  return steps;
}
console.log(plan(33, 33, 37).join("\n"));
console.log("---");
console.log(plan(35, 32, 37).join("\n"));
```

```text expect id=upgrade-plan
control plane -> 1.34
control plane -> 1.35
control plane -> 1.36
nodes -> 1.36
control plane -> 1.37
nodes -> 1.37
---
nodes -> 1.35
control plane -> 1.36
control plane -> 1.37
nodes -> 1.37
```

```js solution id=upgrade-plan
function plan(cp, nodes, target) {
  const steps = [];
  while (cp < target) {
    const v = cp + 1;
    if (v - nodes > 3) { nodes = cp; steps.push(`nodes -> 1.${nodes}`); }
    cp = v; steps.push(`control plane -> 1.${cp}`);
  }
  if (nodes < target) steps.push(`nodes -> 1.${target}`);
  return steps;
}
console.log(plan(33, 33, 37).join("\n"));
console.log("---");
console.log(plan(35, 32, 37).join("\n"));
```

Four control-plane minors with only two node-pool rollouts. The second case starts already at the edge of the skew
window (35 - 32 = 3), so nodes must move before anything else. **Simplification:** real plans also respect add-on
version ranges, which often force more frequent node or add-on upgrades.

## Interview check

**Q: What is the kubelet version skew rule?**
> kubelet must not be newer than kube-apiserver and may be up to three minor versions older (two for kubelets before 1.25). kube-proxy follows the same rule. Controller-manager and scheduler may be at most one minor older, and kubectl within one minor either way.

**Q: Describe how you upgrade a production cluster.**
> Read the release notes and API removals for each minor, scan for deprecated API usage with the metric, Pluto and re-rendered charts, check add-on compatibility, rehearse in staging. Back up etcd. Upgrade the control plane one minor at a time, then the add-ons, then node pools with surge or blue/green pools while PDBs keep apps available. Smoke-test after each step.

**Q: Can you skip a version when upgrading?**
> Not on the control plane: each minor must be applied in turn. Nodes can skip, as long as they stay within the skew window, so nodes can jump from 1.33 to 1.36 once the control plane is at 1.36.

**Q: A node pool upgrade has been stuck for an hour. What do you check?**
> Pods that cannot be evicted: PDBs with zero allowed disruptions (`kubectl get pdb -A`), bare Pods, local storage, Pods with long grace periods, or Pods that cannot be rescheduled because the new nodes lack capacity, labels or taint tolerations.

**Q: An upgrade broke a Helm release with "unable to recognize ... no matches for kind". Why?**
> The release's stored manifest uses an API version that the new cluster no longer serves. Update the chart to the current API versions and, if the release is stuck, rewrite the stored manifest (the `helm-mapkubeapis` plugin does this) before upgrading. Prevention: scan Helm releases before the cluster upgrade.
