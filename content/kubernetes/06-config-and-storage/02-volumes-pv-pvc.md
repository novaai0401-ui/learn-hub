---
title: Volumes, PersistentVolumes, PVCs and StorageClasses
description: Ephemeral volumes, the PV/PVC binding model, dynamic provisioning through StorageClass and CSI, access modes, reclaim policy, WaitForFirstConsumer and resizing.
minutes: 15
objectives:
  - Choose between emptyDir, configMap/secret, projected and persistent volumes
  - Explain PV/PVC binding and dynamic provisioning
  - Explain access modes (RWO, ROX, RWX, RWOP) and that they are about nodes, not Pods
  - Explain reclaim policies and volumeBindingMode WaitForFirstConsumer
---

## Explain it like I'm 10

Containers lose their files when they restart. Volumes give them storage. Some volumes are temporary and vanish with the Pod; persistent ones outlive it. You ask for persistent storage with a claim, and Kubernetes finds or creates a matching disk.

Think of borrowing a library locker. You fill in a request slip: "I need a medium locker that only I use" (PersistentVolumeClaim). The librarian either finds a free matching locker (a PersistentVolume) or orders a new one from the locker supplier (StorageClass with a CSI driver). When you are done, the rule on the locker says whether it is emptied or kept (reclaim policy).

Tiny example: a PVC asks for 10 Gi, ReadWriteOnce, class "fast". With WaitForFirstConsumer, the disk is not created until the Pod is scheduled, so the disk is made in the same zone as the node. Later you edit the PVC to 20 Gi and the volume expands.

Words to know:
- **Volume**: storage mounted into a Pod.
- **emptyDir**: temporary storage that lives as long as the Pod.
- **PersistentVolume (PV)**: a piece of real storage in the cluster.
- **PersistentVolumeClaim (PVC)**: a request for storage.
- **StorageClass**: describes how to create storage dynamically.
- **Access modes**: ReadWriteOnce, ReadOnlyMany, ReadWriteMany, ReadWriteOncePod.
- **Reclaim policy**: Delete or Retain when the claim is removed.
- **WaitForFirstConsumer**: delay creating storage until a Pod uses it.

## Volume kinds

| Volume | Lifetime | Use |
|---|---|---|
| `emptyDir` (optionally `medium: Memory`) | The Pod | Scratch space, sharing files between containers, Next.js cache |
| `configMap`, `secret`, `projected`, `downwardAPI` | The Pod | Config files, SA tokens, Pod metadata |
| `persistentVolumeClaim` | Independent of Pods | Databases, uploads |
| `hostPath` | The node | Node agents only. A security risk, blocked by the baseline Pod Security level |

## The PV/PVC model

```text
 app team:      PVC  "I need 20Gi, ReadWriteOnce, class fast-ssd"
                  |  bind (1:1)
 cluster:       PV   "a 20Gi EBS volume vol-0abc, RWO, reclaim Delete"
                  ^  created on demand by
 StorageClass:  fast-ssd -> provisioner ebs.csi.aws.com, parameters { type: gp3 }
```

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: fast-ssd
  annotations: { storageclass.kubernetes.io/is-default-class: "true" }
provisioner: ebs.csi.aws.com
parameters: { type: gp3 }
reclaimPolicy: Delete                   # Delete (default for dynamic) | Retain
volumeBindingMode: WaitForFirstConsumer # provision in the zone where the Pod lands
allowVolumeExpansion: true
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata: { name: uploads }
spec:
  accessModes: [ReadWriteOnce]
  storageClassName: fast-ssd
  resources: { requests: { storage: 20Gi } }
```

* **Static provisioning:** an admin pre-creates PVs, and a PVC binds to a matching one (class, modes, size at least the
  request).
* **Dynamic provisioning:** no PV matches, so the StorageClass's CSI provisioner creates one.
* **WaitForFirstConsumer** delays provisioning until a Pod is scheduled. Otherwise (`Immediate`) a zonal disk can be
  created in zone A while the Pod can only run in zone B, and the Pod is stuck Pending with a volume node affinity
  conflict.
* **Expansion:** edit the PVC's request upward if `allowVolumeExpansion`. Shrinking is not supported.
* **Protection finalizers:** a PVC in use by a Pod is not deleted until the Pod goes (`kubernetes.io/pvc-protection`).

## Access modes

| Mode | Meaning |
|---|---|
| `ReadWriteOnce` (RWO) | Read-write by **one node** (several Pods on that node can share it) |
| `ReadOnlyMany` (ROX) | Read-only by many nodes |
| `ReadWriteMany` (RWX) | Read-write by many nodes: NFS, CephFS, EFS, Azure Files. **Not** block disks such as EBS |
| `ReadWriteOncePod` (RWOP) | One **Pod** cluster-wide (GA 1.29), CSI only |

The classic outage: a Deployment with an RWO volume and a RollingUpdate. The new Pod lands on another node and cannot
attach the disk until the old Pod releases it, so with `maxUnavailable: 0` the rollout deadlocks. Use `Recreate`, a
StatefulSet, or RWX storage.

## Reclaim policy

When the PVC is deleted: `Delete` removes the PV and the cloud disk (data gone). `Retain` keeps the PV as `Released`,
and an admin must clean it up or re-bind it manually. Use `Retain` for anything you cannot recreate.

## Simulation: binding

**Simplifications:** sizes in Gi, one candidate pass, and the smallest fitting PV wins (roughly what the real binder
prefers).

```js run
const pvs = [
  { name: "pv-a", size: 10, modes: ["ReadWriteOnce"], cls: "fast-ssd", claim: null },
  { name: "pv-b", size: 50, modes: ["ReadWriteOnce"], cls: "fast-ssd", claim: null },
  { name: "pv-c", size: 100, modes: ["ReadWriteMany"], cls: "nfs", claim: null },
];
function bind(pvc) {
  const fit = pvs.filter(pv => !pv.claim && pv.cls === pvc.cls && pv.size >= pvc.size && pvc.modes.every(m => pv.modes.includes(m)))
    .sort((a, b) => a.size - b.size)[0];
  if (fit) { fit.claim = pvc.name; return `${pvc.name} bound to ${fit.name} (${fit.size}Gi)`; }
  return pvc.dynamic ? `${pvc.name}: provision new ${pvc.size}Gi PV via StorageClass ${pvc.cls}` : `${pvc.name}: Pending (no match)`;
}
console.log(bind({ name: "data", size: 20, modes: ["ReadWriteOnce"], cls: "fast-ssd" }));
console.log(bind({ name: "shared", size: 20, modes: ["ReadWriteMany"], cls: "fast-ssd", dynamic: false }));
console.log(bind({ name: "logs", size: 5, modes: ["ReadWriteOnce"], cls: "fast-ssd" }));
console.log(bind({ name: "more", size: 5, modes: ["ReadWriteOnce"], cls: "fast-ssd", dynamic: true }));
```

## Exercise: can this Pod start here?

Given a PVC's access mode and the Pods already using it (with their nodes), decide if a new Pod on `node` can use it.
Return `"ok"` or a reason.

```js exercise id=access-mode
function canAttach(mode, users, newPod) {
  // users: [{ pod, node }]; newPod: { pod, node, readOnly }
  // TODO: implement RWO, ROX, RWX, RWOP semantics
  return "ok";
}
console.log(canAttach("ReadWriteOnce", [{ pod: "a", node: "n1" }], { pod: "b", node: "n1" }));
console.log(canAttach("ReadWriteOnce", [{ pod: "a", node: "n1" }], { pod: "b", node: "n2" }));
console.log(canAttach("ReadWriteOncePod", [{ pod: "a", node: "n1" }], { pod: "b", node: "n1" }));
console.log(canAttach("ReadWriteMany", [{ pod: "a", node: "n1" }], { pod: "b", node: "n2" }));
console.log(canAttach("ReadOnlyMany", [], { pod: "b", node: "n2", readOnly: false }));
```

```text expect id=access-mode
ok
attached to another node
already used by another pod
ok
volume is read-only
```

```js solution id=access-mode
function canAttach(mode, users, newPod) {
  if (mode === "ReadWriteOnce" && users.some(u => u.node !== newPod.node)) return "attached to another node";
  if (mode === "ReadWriteOncePod" && users.length) return "already used by another pod";
  if (mode === "ReadOnlyMany" && !newPod.readOnly) return "volume is read-only";
  return "ok";
}
console.log(canAttach("ReadWriteOnce", [{ pod: "a", node: "n1" }], { pod: "b", node: "n1" }));
console.log(canAttach("ReadWriteOnce", [{ pod: "a", node: "n1" }], { pod: "b", node: "n2" }));
console.log(canAttach("ReadWriteOncePod", [{ pod: "a", node: "n1" }], { pod: "b", node: "n1" }));
console.log(canAttach("ReadWriteMany", [{ pod: "a", node: "n1" }], { pod: "b", node: "n2" }));
console.log(canAttach("ReadOnlyMany", [], { pod: "b", node: "n2", readOnly: false }));
```

## Interview check

**Q: PV vs PVC vs StorageClass?**
> A PV is a piece of storage, a cluster resource. A PVC is a namespaced request for storage that binds 1:1 to a PV. A StorageClass describes how to provision PVs dynamically: which CSI provisioner, which parameters, which reclaim and binding modes.

**Q: Does ReadWriteOnce mean only one Pod?**
> No, it means one node. Multiple Pods on that node can mount it. `ReadWriteOncePod` (GA 1.29) is the one-Pod mode.

**Q: A Pod with a PVC is Pending with "volume node affinity conflict". Why?**
> The zonal disk was provisioned in a different zone from where the Pod can be scheduled. That is typical with `volumeBindingMode: Immediate`. Use `WaitForFirstConsumer`.

**Q: Why might a Deployment with a PVC fail to roll out?**
> With an RWO block volume, the new Pod on another node cannot attach until the old one releases it. With surge or no unavailability allowed, that deadlocks. Use Recreate, a StatefulSet or RWX storage, or better, keep state out of Deployments.

**Q: What happens to data when you delete a PVC?**
> It depends on the PV's reclaim policy. `Delete`, the usual default for dynamic provisioning, deletes the backing disk. `Retain` keeps the PV in `Released` for manual recovery.
