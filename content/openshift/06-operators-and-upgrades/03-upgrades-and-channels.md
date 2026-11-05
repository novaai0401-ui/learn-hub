---
title: Cluster upgrades and update channels
description: The CVO update flow, candidate/fast/stable/eus channels, the update graph, EUS-to-EUS upgrades, MachineConfigPool pausing and pre-upgrade checks.
minutes: 15
objectives:
  - Explain the update channels and the OpenShift Update Service graph
  - Describe what happens during an upgrade, in order
  - Plan an EUS-to-EUS upgrade with paused worker pools
  - List the pre-upgrade checks a senior engineer runs
---

## Explain it like I'm 10

Upgrading an OpenShift cluster is handled by the Cluster Version Operator, which follows a map of safe upgrade paths. You choose a channel that decides how new and how tested the versions you are offered are.

Think of a train map. Not every station connects directly; you must follow the lines Red Hat has tested. Channels are like timetables: "candidate" shows trains still being tested, "fast" shows new trains, "stable" shows trains that have run for a while, and "eus" shows special long-life routes that let you jump between long-supported stations.

Tiny example: on 4.18 in the eus-4.20 channel, you want 4.20. You pause the worker pool, upgrade the control plane through 4.19 to 4.20, then unpause workers so they reboot only once. Before starting, check that all cluster operators are healthy and no deprecated APIs are still in use.

Words to know:
- **CVO**: the operator that performs platform upgrades.
- **Channel**: a stream of offered versions: candidate, fast, stable, eus.
- **Update graph**: the map of tested upgrade paths.
- **EUS**: Extended Update Support, long-life even-numbered releases.
- **MachineConfigPool pausing**: holding node reboots until later.
- **Pre-upgrade checks**: health and compatibility checks done first.

## Channels

| Channel | Content |
|---|---|
| `candidate-4.y` | Release candidates and new z-streams first; not for production |
| `fast-4.y` | GA releases as soon as published; supported |
| `stable-4.y` | Same releases, delayed until telemetry from fast shows they are safe; recommended for production |
| `eus-4.y` | Extended Update Support, **even-numbered minors** only (4.14, 4.16, 4.18, 4.20...); supports EUS-to-EUS upgrades |

The **OpenShift Update Service (OSUS)** publishes a **graph** of which versions can update to which. Edges get
**blocked** or become **conditional** ("risks") when a bug is found; `oc adm upgrade` shows recommended and
conditional updates. The control plane always upgrades **one minor at a time** (4.18 -> 4.19); in EUS-to-EUS only the
paused **workers** skip the odd minor, going 4.18 -> 4.20 in one reboot.

```bash
oc adm upgrade channel stable-4.21
oc adm upgrade
oc adm upgrade --to=4.21.5
oc get clusterversion -w
```

Sample output:

```text
Cluster version is 4.20.12
Upstream: https://api.openshift.com/api/upgrades_info/graph
Channel: stable-4.21
Recommended updates:
  VERSION   IMAGE
  4.21.5    quay.io/openshift-release-dev/ocp-release@sha256:...
```

## What an upgrade does

```text
1 CVO downloads the release image, verifies its signature
2 Applies manifests in run-levels: etcd, kube-apiserver, controller-manager, scheduler, openshift-apiserver,
  then the rest of the cluster operators (networking, ingress, console, monitoring ...)
3 machine-config operator renders new MachineConfigs (new RHCOS image + kubelet)
4 MCO rolls the master pool, one node at a time (drain, reboot)
5 MCO rolls the worker pool(s) per maxUnavailable
6 ClusterVersion reports Completed when all ClusterOperators are at the new version
```

Workers can be **held back** by pausing their MachineConfigPool, so the control plane upgrades in one window and
workers in another. A paused pool must be unpaused before certificate rotation deadlines and before the next minor.

## EUS-to-EUS (for example 4.18 to 4.20)

1. Pause worker MachineConfigPools (`oc patch mcp worker --type merge -p '{"spec":{"paused":true}}'`).
2. Switch to `eus-4.20` and upgrade the control plane 4.18 -> 4.19 (workers stay on 4.18).
3. Acknowledge any API removals (`oc adm upgrade` tells you; admin-ack ConfigMap).
4. Upgrade the control plane 4.19 -> 4.20.
5. Unpause workers: they go 4.18 -> 4.20 with **one reboot**.

Workers may be at most **two minor versions** behind the control plane, which is exactly what EUS-to-EUS uses (newer
docs call it a *Control Plane Only* update): a 4.20 control plane with 4.18 workers must update the workers before
going to 4.22.

## Pre-upgrade checklist

* All ClusterOperators `Available=True, Degraded=False`; all MCPs updated; nodes Ready.
* **Deprecated API usage**: `oc get apirequestcounts` shows clients still calling APIs removed in the target
  Kubernetes version. Fix them before acking.
* Operator compatibility: each OLM operator's `maxOpenShiftVersion` and supported versions; upgrade operators first.
* **PodDisruptionBudgets** that allow 0 disruptions block drains (a single-replica app with `minAvailable: 1`).
* etcd backup (`cluster-backup.sh` on a control-plane node).
* Change window, rollback plan (there is no downgrade; recovery is restore from etcd backup), and canary
  MachineConfigPools to update a few workers first.

## Simulation: upgrade path finder

```js run
// Graph edges (simplified). Find the shortest path using only recommended edges.
const edges = [
  ["4.19.20", "4.20.8"], ["4.19.20", "4.20.10"], ["4.20.8", "4.20.10"],
  ["4.20.10", "4.21.3"], ["4.20.10", "4.21.5"], ["4.21.3", "4.21.5"],
  ["4.19.20", "4.21.5"], // invalid: skips a minor, the CVO would refuse
];
const blocked = new Set(["4.20.10->4.21.3"]);
const minor = v => Number(v.split(".")[1]);
function shortest(from, to) {
  const ok = edges.filter(([a, b]) => !blocked.has(`${a}->${b}`) && minor(b) - minor(a) <= 1);
  const q = [[from]], seen = new Set([from]);
  while (q.length) {
    const p = q.shift(), last = p[p.length - 1];
    if (last === to) return p.join(" -> ");
    for (const [a, b] of ok) if (a === last && !seen.has(b)) { seen.add(b); q.push([...p, b]); }
  }
  return "no path";
}
console.log(shortest("4.19.20", "4.21.5"));
console.log(shortest("4.20.8", "4.21.3"));
```

## Exercise: is this an EUS channel?

Write `isEus(version)` that returns true if the minor is even (EUS releases are even-numbered). Print results for
`4.18`, `4.19`, `4.20` comma-separated.

```js exercise id=eus
function isEus(v) {
  // TODO
  return false;
}
console.log(["4.18", "4.19", "4.20"].map(isEus).join(","));
```

```text expect id=eus
true,false,true
```

```js solution id=eus
function isEus(v) {
  return Number(v.split(".")[1]) % 2 === 0;
}
console.log(["4.18", "4.19", "4.20"].map(isEus).join(","));
```

## Interview check

**Q: Explain the OpenShift update channels.**

> candidate for early testing, fast for GA releases immediately, stable for the same releases after telemetry shows
> they are safe, and eus on even minors for extended support and EUS-to-EUS upgrades. The update graph decides valid
> edges; blocked or conditional edges reflect known bugs.

**Q: What actually happens during an upgrade?**

> The CVO applies the new release payload operator by operator in run-level order, control plane first; then the MCO
> rolls RHCOS and kubelet to masters and then workers with drain and reboot.

**Q: How do you limit worker disruption during an upgrade?**

> Pause worker MachineConfigPools during the control plane upgrade, use custom canary pools, tune maxUnavailable, make
> sure PDBs allow at least one eviction, and unpause in a separate window.

**Q: Can you roll back an OpenShift upgrade?**

> No supported downgrade. The recovery path is restoring an etcd backup taken before the upgrade, which is why you take
> one and test upgrades on non-prod first.

**Q: What can block an upgrade from starting or finishing?**

> Degraded ClusterOperators, an unacknowledged API removal, an incompatible OLM operator, a blocked graph edge, paused
> pools before a minor bump, and PDBs or stuck pods blocking node drains.
