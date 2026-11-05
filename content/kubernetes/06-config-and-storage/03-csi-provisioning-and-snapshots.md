---
title: CSI, dynamic provisioning, expansion and snapshots
description: The CSI driver architecture and sidecars, the full dynamic-provisioning and attach/mount flow, volume expansion, VolumeAttributesClass, VolumeSnapshots, clones and restores, and what is crash-consistent.
minutes: 16
objectives:
  - Draw a CSI driver's controller and node components and the sidecars around them
  - Trace a PVC from creation to a mounted filesystem, naming each object and call
  - Expand a volume and explain FileSystemResizePending
  - Snapshot, restore and clone volumes, and say what consistency you get
---

## Explain it like I'm 10

CSI is the standard way storage vendors plug their disks into Kubernetes. This lesson follows a disk's full journey, from request to being mounted in a container, and covers growing disks, changing their performance class, and taking snapshots and clones.

Think of ordering a desk for a new classroom. The order form goes to the supplier (provisioner), the desk is delivered to the right building (attach), carried into the room and set up (mount), and the pupil can finally use it. A snapshot is a photo of everything on the desk at one moment, from which you can set up an identical desk later.

Tiny example: a PVC triggers the external-provisioner to call the driver's CreateVolume. When the Pod lands on node-3, the attacher attaches the disk and the kubelet mounts it. A VolumeSnapshot of that PVC can be restored into a new PVC. The snapshot is crash-consistent: like pulling the plug, so an app may need to recover its files.

Words to know:
- **CSI driver**: the vendor's storage plug-in.
- **Controller / node plug-in**: creates and attaches disks / mounts them on the node.
- **Sidecars (external-provisioner, attacher, resizer, snapshotter)**: helpers that call the driver.
- **Attach / mount**: connect the disk to the node / make it visible in the container.
- **Volume expansion**: growing a disk.
- **VolumeAttributesClass**: changing performance settings like IOPS.
- **VolumeSnapshot / clone**: a point-in-time copy / a new volume copied from an existing one.
- **Crash-consistent**: as if power was cut, not application-consistent.

## CSI architecture

The [previous lesson](/learn/kubernetes/06-config-and-storage/02-volumes-pv-pvc) covered PV, PVC and StorageClass.
Behind every modern StorageClass is a **CSI driver**, installed as two parts:

```text
 controller plugin (Deployment, 1-2 replicas, leader-elected)        node plugin (DaemonSet, every node)
 +-------------------------------------------------------+          +----------------------------------+
 | external-provisioner  -> CreateVolume / DeleteVolume  |          | node-driver-registrar            |
 | external-attacher     -> ControllerPublish (attach)   |          |   registers the driver w/ kubelet|
 | external-resizer      -> ControllerExpandVolume       |          | the driver: NodeStage (format,   |
 | external-snapshotter  -> CreateSnapshot               |          |   mount to a global path),       |
 | the driver's controller service (talks to cloud API)  |          |   NodePublish (bind-mount into   |
 +-------------------------------------------------------+          |   the Pod), NodeExpandVolume     |
   watches PVCs, VolumeAttachments, VolumeSnapshots                 +----------------------------------+
```

The sidecars are generic Kubernetes code that watch API objects and call the driver over a local gRPC socket. The
driver is vendor code. `kubectl get csidrivers` and `kubectl get csinodes` show what is installed and how many volumes
each node can attach (`allocatable.count`, used by the scheduler's NodeVolumeLimits filter).

## The full flow

```text
1. PVC created (storageClassName: fast-ssd, volumeBindingMode: WaitForFirstConsumer) -> Pending, "waiting for first consumer"
2. Pod using it is scheduled; scheduler picks node-12 and annotates the PVC volume.kubernetes.io/selected-node=node-12
3. external-provisioner: CreateVolume (zone of node-12, parameters from the StorageClass) -> creates the PV, PVC Bound
4. attach-detach controller creates a VolumeAttachment(node-12, pv); external-attacher calls ControllerPublish -> disk attached
5. kubelet on node-12: NodeStage (format if empty, mount at a global path), NodePublish (bind-mount into the Pod dir)
6. containers start with the volume mounted
```

Failures map to steps: `ProvisioningFailed` (3: quota, bad parameters), `FailedAttachVolume` / `Multi-Attach error`
(4: an RWO disk still attached to another node), `FailedMount` (5: filesystem, permissions, `fsGroup` chown taking
too long on huge volumes; use `fsGroupChangePolicy: OnRootMismatch`).

## Expansion

```yaml
kind: StorageClass
allowVolumeExpansion: true
---
# then just raise the request on the PVC
spec: { resources: { requests: { storage: 50Gi } } }   # was 20Gi
```

* The external-resizer calls `ControllerExpandVolume` (the cloud disk grows), then kubelet calls `NodeExpandVolume` to
  grow the filesystem. Drivers that support **online** expansion do this while mounted. Otherwise the PVC shows the
  condition **`FileSystemResizePending`** until the Pod restarts and the volume is mounted again.
* **Shrinking is never supported.** If an expansion fails (for example a cloud quota), recent releases let you lower
  the request back to a value that is still larger than the original size to recover.
* Cloud disks often limit how often you may modify them (for example once per several hours on some providers), so
  expand generously.

**VolumeAttributesClass** (GA in 1.34) lets you change mutable disk properties such as IOPS and throughput tier on a
live PVC (`spec.volumeAttributesClassName`) without copying data, if the driver supports `ModifyVolume`.

## Snapshots, restores and clones

Snapshots are CRDs plus the **snapshot-controller** (installed with the cluster or the driver, not built into
kube-controller-manager). They went GA in 1.20.

```yaml
apiVersion: snapshot.storage.k8s.io/v1
kind: VolumeSnapshotClass
metadata: { name: ebs-snap }
driver: ebs.csi.aws.com
deletionPolicy: Retain             # Delete removes the cloud snapshot with the object
---
apiVersion: snapshot.storage.k8s.io/v1
kind: VolumeSnapshot
metadata: { name: pg-before-upgrade, namespace: db }
spec:
  volumeSnapshotClassName: ebs-snap
  source: { persistentVolumeClaimName: data-pg-0 }
---
# restore: a NEW PVC whose dataSource is the snapshot
apiVersion: v1
kind: PersistentVolumeClaim
metadata: { name: data-pg-restore, namespace: db }
spec:
  storageClassName: fast-ssd
  dataSource: { apiGroup: snapshot.storage.k8s.io, kind: VolumeSnapshot, name: pg-before-upgrade }
  accessModes: [ReadWriteOnce]
  resources: { requests: { storage: 20Gi } }   # >= the snapshot's restoreSize
```

* `VolumeSnapshot` (namespaced, the request) binds to a `VolumeSnapshotContent` (cluster-scoped, the real snapshot),
  mirroring PVC and PV. Wait for `status.readyToUse: true`.
* **Clone:** `dataSource: { kind: PersistentVolumeClaim, name: data-pg-0 }` copies a PVC directly. Same namespace, same
  driver, and size at least the source's.
* **Consistency:** a CSI snapshot is **crash-consistent**, like pulling the power cord. Databases recover from that
  with their WAL, but for application consistency you freeze or flush first (`pg_backup_start`, `fsfreeze`, Velero
  pre-hooks). **Volume group snapshots** (GA in 1.36) snapshot several PVCs at the same instant, for apps whose data
  spans volumes.
* A snapshot on the same storage system is not a backup against losing that system or account. Copy snapshots to
  another region or account, or use a backup tool that exports them.

## Simulation: provisioning flow

```js run
function provision(pvc, sc, scheduledNode, nodes) {
  const log = [];
  if (sc.volumeBindingMode === "WaitForFirstConsumer" && !scheduledNode) return ["PVC Pending: waiting for first consumer"];
  const zone = scheduledNode ? nodes[scheduledNode].zone : sc.defaultZone;
  log.push(`CreateVolume ${pvc.size}Gi in ${zone} -> PV bound`);
  if (scheduledNode && nodes[scheduledNode].zone !== zone) return [...log, "Pod Pending: volume node affinity conflict"];
  if (scheduledNode) log.push(`VolumeAttachment ${scheduledNode} -> attached`, "NodeStage + NodePublish -> mounted");
  return log;
}
const nodes = { "node-a1": { zone: "eu-west-1a" }, "node-b1": { zone: "eu-west-1b" } };
console.log(provision({ size: 20 }, { volumeBindingMode: "WaitForFirstConsumer" }, null, nodes));
console.log(provision({ size: 20 }, { volumeBindingMode: "WaitForFirstConsumer" }, "node-b1", nodes));
```

## Exercise: validate a restore or clone

Write `checkRestore(pvc, sources)` that returns `"ok"` or the first problem, in this order:
1. source not found in the same namespace: `"dataSource <name> not found in <ns>"`
2. a snapshot that is not ready: `"snapshot <name> not readyToUse"`
3. a different CSI driver than the PVC's StorageClass: `"driver mismatch: <src> vs <dst>"`
4. requested size smaller than the snapshot's `restoreSize` or the cloned PVC's size: `"size <n>Gi < source <m>Gi"`

```js exercise id=snapshot-restore
const sources = [
  { kind: "VolumeSnapshot", name: "pg-snap", ns: "db", ready: true, driver: "ebs.csi.aws.com", size: 20 },
  { kind: "VolumeSnapshot", name: "pg-snap-now", ns: "db", ready: false, driver: "ebs.csi.aws.com", size: 20 },
  { kind: "PersistentVolumeClaim", name: "data-pg-0", ns: "db", driver: "ebs.csi.aws.com", size: 50 },
  { kind: "PersistentVolumeClaim", name: "shared", ns: "db", driver: "efs.csi.aws.com", size: 10 },
];
function checkRestore(pvc, sources) {
  // TODO
  return "ok";
}
const base = { ns: "db", driver: "ebs.csi.aws.com", size: 20 };
console.log(checkRestore({ ...base, ds: "pg-snap" }, sources));
console.log(checkRestore({ ...base, ns: "staging", ds: "pg-snap" }, sources));
console.log(checkRestore({ ...base, ds: "pg-snap-now" }, sources));
console.log(checkRestore({ ...base, ds: "shared" }, sources));
console.log(checkRestore({ ...base, ds: "data-pg-0" }, sources));
console.log(checkRestore({ ...base, size: 50, ds: "data-pg-0" }, sources));
```

```text expect id=snapshot-restore
ok
dataSource pg-snap not found in staging
snapshot pg-snap-now not readyToUse
driver mismatch: efs.csi.aws.com vs ebs.csi.aws.com
size 20Gi < source 50Gi
ok
```

```js solution id=snapshot-restore
const sources = [
  { kind: "VolumeSnapshot", name: "pg-snap", ns: "db", ready: true, driver: "ebs.csi.aws.com", size: 20 },
  { kind: "VolumeSnapshot", name: "pg-snap-now", ns: "db", ready: false, driver: "ebs.csi.aws.com", size: 20 },
  { kind: "PersistentVolumeClaim", name: "data-pg-0", ns: "db", driver: "ebs.csi.aws.com", size: 50 },
  { kind: "PersistentVolumeClaim", name: "shared", ns: "db", driver: "efs.csi.aws.com", size: 10 },
];
function checkRestore(pvc, sources) {
  const src = sources.find(s => s.name === pvc.ds && s.ns === pvc.ns);
  if (!src) return `dataSource ${pvc.ds} not found in ${pvc.ns}`;
  if (src.kind === "VolumeSnapshot" && !src.ready) return `snapshot ${src.name} not readyToUse`;
  if (src.driver !== pvc.driver) return `driver mismatch: ${src.driver} vs ${pvc.driver}`;
  if (pvc.size < src.size) return `size ${pvc.size}Gi < source ${src.size}Gi`;
  return "ok";
}
const base = { ns: "db", driver: "ebs.csi.aws.com", size: 20 };
console.log(checkRestore({ ...base, ds: "pg-snap" }, sources));
console.log(checkRestore({ ...base, ns: "staging", ds: "pg-snap" }, sources));
console.log(checkRestore({ ...base, ds: "pg-snap-now" }, sources));
console.log(checkRestore({ ...base, ds: "shared" }, sources));
console.log(checkRestore({ ...base, ds: "data-pg-0" }, sources));
console.log(checkRestore({ ...base, size: 50, ds: "data-pg-0" }, sources));
```

Cross-namespace sources exist only through the alpha `CrossNamespaceVolumeDataSource` feature (`dataSourceRef` plus a
ReferenceGrant), which is why the namespace check comes first. In real clusters a PVC with an invalid source mostly
stays **Pending** with an event rather than being rejected.

## Interview check

**Q: What runs where in a CSI driver?**
> A controller plugin, usually a Deployment, with generic sidecars (provisioner, attacher, resizer, snapshotter) that watch Kubernetes objects and call the driver's controller service to create, attach, resize and snapshot volumes through the storage API. A node plugin DaemonSet with the node-driver-registrar, where the driver formats and mounts volumes on each node when kubelet asks.

**Q: Walk through what happens between creating a PVC and the container seeing the volume.**
> With WaitForFirstConsumer the PVC waits until a Pod is scheduled. The scheduler records the selected node, the provisioner creates the disk in that node's zone and a PV binds to the PVC. The attach-detach controller creates a VolumeAttachment and the attacher attaches the disk. kubelet calls NodeStage to format and mount it and NodePublish to bind-mount it into the Pod, then the containers start.

**Q: You increased a PVC's size but `df` still shows the old size. Why?**
> The controller-side expansion finished but the filesystem resize has not. The PVC has `FileSystemResizePending`, either because the driver only supports offline expansion, so the Pod must restart, or because the node expansion failed, which shows in events. Shrinking is never possible.

**Q: Is a VolumeSnapshot a backup?**
> It is a crash-consistent point-in-time copy, usually stored by the same provider and often in the same region and account. It protects against bad upgrades and deleted data, not against losing the account or region. Make it application-consistent with hooks, and copy it elsewhere, for example with Velero.

**Q: How do you restore a database volume from a snapshot?**
> Create a new PVC with `dataSource` pointing at the VolumeSnapshot, in the same namespace, with a StorageClass of the same driver and a size at least the restore size. Then point the workload at it, for StatefulSets by naming the PVC like the template expects (`data-pg-0`) before the Pod is created, or restore into a new StatefulSet.
