---
title: etcd backup and disaster recovery, hosted control planes, cluster autoscaling
description: Taking and restoring etcd backups, quorum maths, what Hosted Control Planes change, and how ClusterAutoscaler and MachineAutoscaler scale MachineSets.
minutes: 16
objectives:
  - Take an etcd backup and say what it contains and what it does not
  - Reason about etcd quorum and choose the right recovery procedure
  - Explain Hosted Control Planes (HostedCluster, NodePool) and their trade-offs
  - Configure ClusterAutoscaler and MachineAutoscaler and predict scale-up
---

## Explain it like I'm 10

etcd is the database where a cluster stores everything about itself. This lesson covers backing it up and restoring it, how voting among etcd members works, a newer design where control planes run as pods elsewhere (Hosted Control Planes), and how the cluster adds or removes machines automatically.

etcd and quorum: like a club committee of 3 that needs at least 2 votes to make a decision. Lose one member, still fine. Lose two, the club is frozen until you restore from the last meeting's minutes (the backup).

Hosted Control Planes: like many small shops sharing one central office building, instead of each shop needing its own office.

Autoscaling: like a bus company adding buses when stops get crowded.

Tiny example: you run the backup script daily. Two of three control plane nodes die, so etcd loses quorum. If the surviving member's data is good, you run a quorum restore from it; if the data is lost or corrupt, you restore the last snapshot on one node and rebuild the others. Pods are Pending for lack of space; the ClusterAutoscaler grows a MachineSet from 3 to 5 machines.

Words to know:
- **etcd**: the cluster's key-value database.
- **Snapshot**: a point-in-time backup of etcd.
- **Quorum**: a majority of etcd members.
- **Hosted Control Planes (HCP)**: control planes running as pods on a management cluster.
- **MachineSet**: a group of similar machines.
- **ClusterAutoscaler / MachineAutoscaler**: cluster-wide scaling rules / per-MachineSet limits.

## etcd backup

etcd holds every API object. OpenShift ships a script on each control-plane node:

```bash
oc debug --as-root node/master-0
chroot /host
/usr/local/bin/cluster-backup.sh /home/core/assets/backup
# -> snapshot_<timestamp>.db                 etcd snapshot
# -> static_kuberesources_<timestamp>.tar.gz static pod manifests and the encryption keys for etcd
```

Rules a senior candidate states:

* Back up from **one** healthy control-plane node; the snapshot is cluster-wide.
* The tarball contains the **etcd encryption keys**, so store backups encrypted and off-cluster.
* Take one **before every upgrade**: there is no supported downgrade, restore is the rollback.
* The backup is the API state only. It does **not** contain PV data (use OADP/Velero or storage snapshots) or images
  in the internal registry.
* A restore takes the cluster back to that moment: objects created later vanish, and pods may re-run. Restore is the
  last resort, not a way to undo one bad `oc delete` (use GitOps for that).

## Quorum and which recovery

etcd needs a **majority** of members (`floor(n/2) + 1`). Three members tolerate one failure; five tolerate two. That
is why the standard OpenShift topology is 3 control-plane nodes; newer releases also support larger control planes on
some platforms, but odd sizes remain the efficient choice.

| Situation | Procedure |
|---|---|
| One member unhealthy, quorum intact | Replace the unhealthy etcd member (remove the member, delete the node/machine, let the control-plane machine set or you add a new one) |
| Quorum lost, but one member still has good data | Quorum restore: `quorum-restore.sh` on the chosen recovery node (documented in the 4.18 backup and restore chapter) starts a new single-member etcd from its local data, no backup needed; online members rejoin. Data not replicated to that node is lost |
| Data lost or corrupt, or rolling back a failed upgrade | Restore to a previous cluster state with `cluster-restore.sh <backup dir>` on one recovery host, then re-add the others |

```js run
const quorum = n => Math.floor(n / 2) + 1;
const tolerates = n => n - quorum(n);
for (const n of [1, 2, 3, 4, 5]) console.log(`${n} members: quorum ${quorum(n)}, tolerates ${tolerates(n)} failure(s)`);

function recovery({ members, healthy, dataGood }) {
  if (healthy >= quorum(members)) return healthy === members ? "healthy" : "replace unhealthy member";
  if (healthy >= 1 && dataGood) return "quorum restore from surviving member";
  return "restore from backup (cluster-restore.sh)";
}
console.log(recovery({ members: 3, healthy: 2, dataGood: true }));
console.log(recovery({ members: 3, healthy: 1, dataGood: true }));
console.log(recovery({ members: 3, healthy: 0, dataGood: false }));
```

Note 4 members tolerate only 1 failure, the same as 3, while adding one more voter to replicate to: even sizes add cost
without resilience.

## Exercise: recovery choice

Using `quorum` and `recovery` from above, print the result for a 5-member cluster with 3 healthy members, then for a
5-member cluster with 2 healthy members whose data is good, one per line.

```js exercise id=etcd-recovery
const quorum = n => Math.floor(n / 2) + 1;
function recovery({ members, healthy, dataGood }) {
  // TODO
  return "";
}
console.log(recovery({ members: 5, healthy: 3, dataGood: true }));
console.log(recovery({ members: 5, healthy: 2, dataGood: true }));
```

```text expect id=etcd-recovery
replace unhealthy member
quorum restore from surviving member
```

```js solution id=etcd-recovery
const quorum = n => Math.floor(n / 2) + 1;
function recovery({ members, healthy, dataGood }) {
  if (healthy >= quorum(members)) return healthy === members ? "healthy" : "replace unhealthy member";
  if (healthy >= 1 && dataGood) return "quorum restore from surviving member";
  return "restore from backup (cluster-restore.sh)";
}
console.log(recovery({ members: 5, healthy: 3, dataGood: true }));
console.log(recovery({ members: 5, healthy: 2, dataGood: true }));
```

## Hosted Control Planes

With **Hosted Control Planes** (HCP, upstream HyperShift, delivered through the multicluster engine for Kubernetes
operator), a cluster's control plane (etcd, kube-apiserver, controllers) runs as **pods in a namespace on a
management cluster**, and the hosted cluster has only worker nodes.

| | Standalone | Hosted control plane |
|---|---|---|
| Control plane | 3 dedicated nodes per cluster | Pods on a shared management cluster |
| API objects you manage | `ClusterVersion`, MachineSets | `HostedCluster` (version, networking, IdP) and `NodePool` (workers, replicas, autoscaling) |
| Cost and time to create | Higher, slower | Lower per cluster, minutes to create |
| Upgrades | Control plane and workers together | Control plane and each NodePool upgraded **independently** |
| Blast radius | Self-contained | The management cluster becomes critical: back it up and run it HA |

Where you see it: **ROSA with HCP** (the control plane runs in a Red Hat account), and self-managed on bare metal,
OpenShift Virtualization (KubeVirt) and other platforms. Design answer: HCP for many small or tenant clusters, a
standalone cluster for the management cluster itself.

## Cluster autoscaling

```yaml
apiVersion: autoscaling.openshift.io/v1
kind: ClusterAutoscaler
metadata:
  name: default                     # singleton
spec:
  resourceLimits:
    maxNodesTotal: 24
  scaleDown:
    enabled: true
    delayAfterAdd: 10m
    unneededTime: 5m
---
apiVersion: autoscaling.openshift.io/v1beta1
kind: MachineAutoscaler
metadata:
  name: worker-us-east-1a
  namespace: openshift-machine-api
spec:
  minReplicas: 1
  maxReplicas: 6
  scaleTargetRef:
    apiVersion: machine.openshift.io/v1beta1
    kind: MachineSet
    name: c1-worker-us-east-1a
```

The autoscaler adds Machines when pods are **Pending because they do not fit** (by requests, not by actual usage) and
removes nodes that stay underused when their pods can move elsewhere. It does not react to CPU load; that is the
HorizontalPodAutoscaler's job (pods), which in turn triggers node scale-up when new pods do not fit. Pods with
restrictive PodDisruptionBudgets or local storage can block scale-down.

```js run
// Nodes to add for Pending pods, by memory requests, capped by MachineAutoscaler max.
function scaleUp({ pendingMi, nodeAllocMi, current, max }) {
  const need = Math.ceil(pendingMi / nodeAllocMi);
  const add = Math.min(need, max - current);
  return `add ${add} node(s)${add < need ? `, ${need - add} short: pods stay Pending` : ""}`;
}
console.log(scaleUp({ pendingMi: 20000, nodeAllocMi: 14000, current: 3, max: 6 }));
console.log(scaleUp({ pendingMi: 70000, nodeAllocMi: 14000, current: 3, max: 6 }));
```

## Interview check

**Q: How do you back up an OpenShift cluster?**

> Run `cluster-backup.sh` on one control-plane node (via `oc debug node`) to get an etcd snapshot plus the static pod
> resources and encryption keys; copy it off-cluster encrypted. It covers API state only, so PV data needs OADP or
> storage snapshots, and application config should live in Git anyway.

**Q: Two of three control-plane nodes are gone. What happens and what do you do?**

> etcd lost quorum, so the API is read-only or down. If the surviving member's data is good, do a quorum restore from it;
> otherwise restore from the last backup with `cluster-restore.sh` on one recovery host, then add new control-plane
> members.

**Q: Why not four control-plane nodes?**

> Quorum for four is three, so it tolerates one failure, the same as three, while adding a voter. Odd sizes give the
> best fault tolerance per member.

**Q: What are Hosted Control Planes and the trade-off?**

> Control planes run as pods on a management cluster, described by `HostedCluster` and `NodePool`. Clusters are cheaper
> and faster to create and upgrade independently of workers, but the management cluster becomes a critical
> dependency that must itself be HA and backed up.

**Q: The ClusterAutoscaler is configured but nodes never scale up under high CPU. Why?**

> It scales on Pending pods that do not fit by requests, not on load. You need an HPA to add pods under load; when those
> pods cannot be scheduled the autoscaler adds Machines, up to the MachineAutoscaler `maxReplicas` and `maxNodesTotal`.
