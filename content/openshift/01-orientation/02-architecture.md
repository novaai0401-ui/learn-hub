---
title: Architecture - control plane, RHCOS, Machine API and the CVO
description: How an OpenShift 4 cluster is built and kept in shape by operators, from RHCOS nodes and MachineConfigs to the Cluster Version Operator.
minutes: 15
objectives:
  - Draw the OpenShift 4 control plane and node roles
  - Explain RHCOS, the Machine Config Operator and MachineConfigPools
  - Explain the Machine API (Machine, MachineSet, autoscaling)
  - Explain the Cluster Version Operator and ClusterOperators
---

## Explain it like I'm 10

An OpenShift 4 cluster is built and kept healthy by operators: small robot programs that each look after one part of the platform. Even the operating system on each machine and the cluster's own upgrades are handled this way.

Think of a big school run by a team of caretakers. One looks after heating, one after lights, one after the timetable. The head caretaker (the Cluster Version Operator) makes sure every caretaker is on the right version of their instructions. If you want a change, you update the instruction card, and the right caretaker makes it so.

Tiny example: you want a new setting on all worker machines. You create a MachineConfig. The Machine Config Operator updates workers one at a time: drain the machine, apply the change, reboot, then move to the next, so apps keep running.

Words to know:
- **Operator**: software that manages a component by watching and correcting it.
- **Cluster Version Operator (CVO)**: the operator that manages the platform version.
- **RHCOS**: Red Hat Enterprise Linux CoreOS, the locked-down operating system on nodes.
- **MachineConfig**: a description of OS settings for nodes.
- **Machine Config Operator (MCO)**: applies MachineConfigs to nodes.
- **MachineConfigPool**: a group of nodes updated together.
- **Machine API**: objects that create and delete machines.

## The big idea: everything is an operator

OpenShift 4 (since 4.1, 2019) runs the platform itself as **operators**. The kube-apiserver, etcd, the router, DNS,
the registry, monitoring, the web console and the OAuth server are each managed by a **cluster operator** that
reconciles them to a desired state. On top sits the **Cluster Version Operator (CVO)**, which owns the release payload.

```text
                     Cluster Version Operator (openshift-cluster-version)
                        | applies the release image manifests
     +------------------+-------------------+-------------------+------------------+
 kube-apiserver-op   etcd-op       ingress-op (router)   machine-config-op   ~30 more ClusterOperators
     |                  |                 |                   |
  control plane      etcd members     HAProxy routers     RHCOS node config

  Control plane nodes (3, "master"): etcd, kube-apiserver, kube-controller-manager, kube-scheduler,
                                     openshift-apiserver, openshift-oauth-apiserver, oauth-openshift
  Worker nodes:  kubelet + CRI-O on RHCOS, your pods, often router/registry/monitoring on "infra" nodes
```

* **openshift-apiserver** serves the OpenShift-only APIs (`route.openshift.io`, `build.openshift.io`,
  `image.openshift.io`, `project.openshift.io`, `template.openshift.io`, `apps.openshift.io`) as aggregated APIs.
* **Infra nodes** are ordinary workers labelled `node-role.kubernetes.io/infra` so router, registry, monitoring and
  logging run there. This is also a licensing point: infra nodes running only platform components do not need
  OpenShift subscriptions (check your contract).
* Topologies: 3 control plane + N workers (standard), **compact** 3-node (control plane also schedulable),
  **Single Node OpenShift (SNO)**, and **Hosted Control Planes** (control planes as pods on a management cluster; ROSA HCP).

```bash
oc get clusteroperators
oc get clusterversion
```

Sample output:

```text
NAME                     VERSION   AVAILABLE   PROGRESSING   DEGRADED   SINCE
authentication           4.21.3    True        False         False      3d
console                  4.21.3    True        False         False      3d
ingress                  4.21.3    True        False         False      3d
machine-config           4.21.3    True        False         False      3d
...
NAME      VERSION   AVAILABLE   PROGRESSING   SINCE   STATUS
version   4.21.3    True        False         3d      Cluster version is 4.21.3
```

A ClusterOperator with `DEGRADED=True` is the first thing to look at when the platform misbehaves.

## RHCOS and the Machine Config Operator

Control plane nodes **must** run RHCOS; workers run RHCOS (RHEL workers were supported in older 4.x releases and are
being phased out). RHCOS is **immutable**: an rpm-ostree image, configured at first boot by **Ignition**, updated
atomically as part of the cluster release. You do not `ssh` in and `yum install`.

Node configuration is declared with **MachineConfig** objects. The **Machine Config Operator (MCO)** merges all
MachineConfigs for a **MachineConfigPool** (`master`, `worker`, custom pools like `infra`) into a rendered config,
then the **machine-config-daemon** on each node applies it: cordon, drain, write files, reboot, uncordon, one node at
a time (`maxUnavailable`, default 1).

```yaml
apiVersion: machineconfiguration.openshift.io/v1
kind: MachineConfig
metadata:
  name: 99-worker-chrony
  labels:
    machineconfiguration.openshift.io/role: worker
spec:
  config:
    ignition:
      version: 3.4.0
    storage:
      files:
        - path: /etc/chrony.conf
          mode: 420
          contents:
            source: data:,server%20ntp.example.com%20iburst
```

Pausing a pool (`spec.paused: true`) stops node reboots, which is how you control *when* worker updates happen.

## The Machine API

On installer-provisioned infrastructure (IPI) clouds, nodes are API objects too:

| Object | Role |
|---|---|
| **Machine** | One host. The machine controller calls the cloud API to create or delete the VM |
| **MachineSet** | Like a ReplicaSet for Machines: `replicas: 3` keeps three VMs, usually one MachineSet per zone |
| **MachineAutoscaler** + **ClusterAutoscaler** | Scale MachineSets when pods are unschedulable |
| **MachineHealthCheck** | Deletes unhealthy Machines so the MachineSet replaces them |
| **ControlPlaneMachineSet** | Manages the control plane Machines (4.12+) |

```bash
oc get machinesets -n openshift-machine-api
oc scale machineset mycluster-worker-us-east-1a --replicas=4 -n openshift-machine-api
```

User-provisioned infrastructure (UPI) or bare metal without the Machine API means you add nodes yourself.

## Simulation: the MCO rolling a pool

```js run
// Simplified MachineConfigPool update: one node at a time (maxUnavailable = 1).
function rollPool(nodes, target, maxUnavailable = 1) {
  const log = [];
  const pending = nodes.filter(n => n.config !== target).map(n => n.name);
  while (pending.length) {
    const batch = pending.splice(0, maxUnavailable);
    for (const name of batch) {
      log.push(`${name}: cordon, drain, write ${target}, reboot, uncordon`);
      nodes.find(n => n.name === name).config = target;
    }
  }
  const updated = nodes.filter(n => n.config === target).length;
  log.push(`pool: ${updated}/${nodes.length} updated`);
  return log;
}
const workers = [
  { name: "worker-0", config: "rendered-worker-aaa" },
  { name: "worker-1", config: "rendered-worker-aaa" },
  { name: "worker-2", config: "rendered-worker-bbb" },
];
rollPool(workers, "rendered-worker-bbb").forEach(l => console.log(l));
```

The real MCO also checks that drains succeed (PodDisruptionBudgets can block them) and marks the pool `Degraded`
if a node fails to apply its config.

## Exercise: how many reboot waves?

A pool has `n` nodes needing the new config and `maxUnavailable = m`. Each wave updates up to `m` nodes. Print the
number of waves for `n = 10, m = 3`.

```js exercise id=mco-waves
function waves(n, m) {
  // TODO
  return 0;
}
console.log(waves(10, 3));
```

```text expect id=mco-waves
4
```

```js solution id=mco-waves
function waves(n, m) {
  return Math.ceil(n / m);
}
console.log(waves(10, 3));
```

## Interview check

**Q: What does the Cluster Version Operator do?**

> It owns the cluster's release payload: it reads the desired version from the ClusterVersion object, pulls the
> release image, and applies its manifests in order so each cluster operator updates its component. It reports
> progress and conditions, and gets the available updates from the update service graph.

**Q: Why can't you just ssh to an RHCOS node and change a file?**

> RHCOS is immutable and managed by the MCO. Manual changes drift from the rendered MachineConfig and can be overwritten
> or make the node degraded. Declare changes in a MachineConfig for the pool; the MCO rolls them out with drain and reboot.

**Q: What is the difference between a Machine and a Node?**

> A Machine is the infrastructure host (a cloud VM) managed by the Machine API; a Node is the Kubernetes object the
> kubelet registers. A Machine becomes a Node once it boots and joins. Deleting a Machine deletes the VM.

**Q: A worker MachineConfigPool is Degraded. Where do you look?**

> `oc get mcp`, `oc describe mcp worker` for the failing node, then the machine-config-daemon pod logs on that node,
> and drains blocked by PodDisruptionBudgets. Often a bad MachineConfig or a drain that cannot evict a pod.

**Q: Why put router and monitoring on infra nodes?**

> Isolation (platform load does not compete with apps, and noisy apps do not take down ingress) and licensing, as
> infra nodes running only platform workloads typically do not consume subscriptions. Use node selectors and taints.
